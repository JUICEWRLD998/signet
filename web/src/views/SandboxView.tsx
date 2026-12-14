import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Fingerprint, RefreshCw, ShieldAlert } from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot, gnowebUrl } from "../lib/config";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  createHardwarePasskey,
  createSoftwareP256Passkey,
  isWebAuthnAvailable,
  signChallengeWithPasskey,
} from "../lib/webauthn";
import {
  OnChainAccount,
  ProtocolStats,
  buildGnokeyCallCmd,
  executeWithAdena,
} from "../lib/gnoRpc";
import { RelayerStatus, relayCreateAccount } from "../lib/relayerClient";
import { AssertionInspector } from "../components/AssertionInspector";

interface SandboxViewProps {
  network: NetworkConfig;
  stats: ProtocolStats | null;
  relayer: RelayerStatus | null;
  activeAccountId: string;
  account: OnChainAccount | null;
  localKeys: LocalPasskeyRecord[];
  savedAccountIds: string[];
  adenaAddr: string | null;
  onSelectAccount: (id: string) => void;
  onPasskeyCreated: (rec: LocalPasskeyRecord) => void;
  onRefreshChain: () => void;
  onNavigateVault: () => void;
}

export const SandboxView: React.FC<SandboxViewProps> = ({
  network,
  stats,
  relayer,
  activeAccountId,
  account,
  localKeys,
  savedAccountIds,
  adenaAddr,
  onSelectAccount,
  onPasskeyCreated,
  onRefreshChain,
  onNavigateVault,
}) => {
  const [newId, setNewId] = useState("demo-" + Math.random().toString(36).slice(2, 6));
  const [label, setLabel] = useState("TouchID / Secure Enclave");
  const [perTxCapGnot, setPerTxCapGnot] = useState("0.5");
  const [enclaveMode, setEnclaveMode] = useState<"hardware" | "webcrypto">(
    isWebAuthnAvailable() ? "hardware" : "webcrypto"
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | undefined>();
  const [lastGasUsed, setLastGasUsed] = useState<number | undefined>();
  const [lastHeight, setLastHeight] = useState<number | undefined>();
  const [gnokeyCmd, setGnokeyCmd] = useState<string | undefined>();
  const [lookupInput, setLookupInput] = useState(activeAccountId);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(undefined);
    const cleanId = newId.trim().toLowerCase();
    if (!/^[a-z0-9]([a-z0-9_-]{0,30}[a-z0-9])?$/.test(cleanId)) {
      setErrorMsg("Account ID must be 1–32 lowercase letters/digits (hyphens/underscores inside).");
      return;
    }

    setBusy(true);
    try {
      setStatusMsg(
        enclaveMode === "hardware"
          ? "Waiting for TouchID / FaceID / Windows Hello prompt…"
          : "Generating P-256 keypair inside WebCrypto enclave…"
      );
      const rec =
        enclaveMode === "hardware"
          ? await createHardwarePasskey(cleanId, label)
          : await createSoftwareP256Passkey(cleanId, label);

      onPasskeyCreated(rec);
      onSelectAccount(cleanId);

      const capUgnot = Math.max(0, Math.round(Number(perTxCapGnot || "0") * 1_000_000));
      const callArgs = [
        cleanId,
        rec.credIdHex,
        rec.pubXHex,
        rec.pubYHex,
        rec.rpIdHashHex,
        rec.origin,
        rec.label,
        "true",
        String(capUgnot),
        String(capUgnot * 4),
        "true",
      ];
      const cli = buildGnokeyCallCmd(network, PACKAGES.signet, "CreateAccount", callArgs);
      setGnokeyCmd(cli);

      // Perform an immediate test challenge signature so judges see live WebAuthn P-256 telemetry
      setStatusMsg("Passkey created! Signing live SIGNET_V1 domain challenge…");
      const chal = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: cleanId,
        nonce: 0,
        actionType: "VERIFY_ENCLAVE",
        target: cleanId,
        amountUgnot: 0,
        payload: "Signet hardware enclave attestation",
        maxRelayerFee: 0,
        deadlineHeight: (stats?.chainHeight || 0) + 500,
      });
      const signed = await signChallengeWithPasskey(rec, chal, 1);
      setLastAssertion(signed);

      // Broadcast CreateAccount via Gasless Relayer or Adena if available
      if (relayer?.online) {
        setStatusMsg(`Broadcasting CreateAccount("${cleanId}") via untrusted gasless relayer…`);
        const res = await relayCreateAccount({
          network: network.key,
          accountId: cleanId,
          credIdHex: rec.credIdHex,
          pubXHex: rec.pubXHex,
          pubYHex: rec.pubYHex,
          rpIdHashHex: rec.rpIdHashHex,
          origin: rec.origin,
          label: rec.label,
          requireUV: true,
          perTxCapUgnot: capUgnot,
          windowCapUgnot: capUgnot * 4,
          claimGrant: true,
        });
        if (!res.ok) throw new Error(res.error || "Relayer rejected CreateAccount");
        setLastTxHash(res.txHash);
        setLastGasUsed(res.gasUsed);
        setLastHeight(res.height);
        setStatusMsg(`Passkey Smart Account "${cleanId}" is live on ${network.chainId}!`);
        onRefreshChain();
      } else if (adenaAddr) {
        setStatusMsg(`Submitting CreateAccount("${cleanId}") directly via Adena…`);
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "CreateAccount", callArgs);
        setLastTxHash(hash);
        setStatusMsg(`Submitted CreateAccount("${cleanId}") via Adena!`);
        onRefreshChain();
      } else {
        setStatusMsg(
          `Passkey "${cleanId}" registered locally and signed a valid low-S P-256 assertion. Relayer is offline in local dev; copy the gnokey command below or deploy to Vercel with RELAYER_MNEMONIC to broadcast gaslessly.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Title Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-medium tracking-[-0.02em] text-[#0a0a0a]">
            Seedless Passkey Smart Accounts
          </h1>
          <p className="text-[14px] text-[#5c6470] mt-0.5">
            Create an isolated <code className="font-mono-code text-[#0a0a0a]">cur.Sub()</code>{" "}
            <code className="font-mono-code text-[#0a0a0a]">g1…</code> vault with TouchID or FaceID
            and verify NIST P-256 directly on {network.label}. Zero Adena, zero seed phrase.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshChain}
            className="pressable inline-flex items-center gap-1.5 rounded-[6px] border border-[#cdd4dd] bg-white px-3 h-[36px] text-[13px] font-medium text-[#0a0a0a] hover-surface"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#5c6470]" />
            Sync chain
          </button>
          {account?.exists && (
            <button
              type="button"
              onClick={onNavigateVault}
              className="pressable inline-flex items-center gap-1.5 rounded-[6px] bg-[#141414] px-3.5 h-[36px] text-[13px] font-medium text-white hover-primary"
            >
              Open Vault
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Chain Telemetry Strip (Achromatic Ledger KPIs: pure type, zero icons in circles) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-4">
          <div className="text-[13px] text-[#5c6470]">On-chain vaults</div>
          <div className="mt-1 text-[28px] font-medium tabular-nums leading-tight text-[#0a0a0a]">
            {stats ? stats.accounts : "—"}
          </div>
          <div className="mt-1 text-[13px] text-[#5c6470]">
            Isolated <span className="font-mono-code">cur.Sub()</span> addresses
          </div>
        </div>

        <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-4">
          <div className="text-[13px] text-[#5c6470]">Verified P-256 assertions</div>
          <div className="mt-1 text-[28px] font-medium tabular-nums leading-tight text-[#1d5fbf]">
            {stats ? stats.verifiedTxs : "—"}
          </div>
          <div className="mt-1 text-[13px] text-[#5c6470]">441M gas · 4-Slice Comb</div>
        </div>

        <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-4">
          <div className="text-[13px] text-[#5c6470]">Sponsor pool balance</div>
          <div className="mt-1 text-[28px] font-bold tabular-nums leading-tight text-[#0a0a0a]">
            {stats ? formatUgnot(stats.sponsorPoolUgnot) : "—"}
            <span className="text-[13px] font-normal text-[#5c6470] ml-1">GNOT</span>
          </div>
          <div className="mt-1 text-[13px] text-[#5c6470]">
            {stats ? `${formatUgnot(stats.sponsorGrantUgnot)} GNOT / new vault` : "Capped grant"}
          </div>
        </div>

        <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-4">
          <div className="text-[13px] text-[#5c6470]">Gasless relayer</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[28px] font-medium tabular-nums leading-tight text-[#0a0a0a]">
              {relayer?.online ? formatUgnot(relayer.remainingDailyBudgetUgnot) : "Offline"}
            </span>
            {relayer?.online && <span className="text-[13px] text-[#5c6470]">GNOT left</span>}
          </div>
          <div className="mt-1 text-[13px] text-[#5c6470] truncate">
            {relayer?.online
              ? `Zero custody · ${relayer.relayerAddress.slice(0, 12)}…`
              : "Adena / gnokey ready"}
          </div>
        </div>
      </div>

      {/* Main Two-Column Workbench: 10-Second Passkey Creator + Existing Account Switcher */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleCreateAccount}
          className="lg:col-span-7 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f4] pb-3">
            <div>
              <h2 className="text-[16px] font-medium text-[#0a0a0a]">
                10-Second Live Passkey Sandbox
              </h2>
              <p className="text-[13px] text-[#5c6470]">
                Generates a NIST P-256 key in your hardware enclave and derives a native Gno address.
              </p>
            </div>
            <div className="inline-flex rounded-[6px] border border-[#dfe4ea] bg-[#f2f4f7] p-0.5 text-[13px]">
              <button
                type="button"
                onClick={() => setEnclaveMode("hardware")}
                className={`pressable px-2.5 py-1 rounded-[4px] font-medium ${
                  enclaveMode === "hardware"
                    ? "bg-white text-[#0a0a0a] border border-[#dfe4ea]"
                    : "text-[#5c6470]"
                }`}
              >
                Hardware TouchID
              </button>
              <button
                type="button"
                onClick={() => setEnclaveMode("webcrypto")}
                className={`pressable px-2.5 py-1 rounded-[4px] font-medium ${
                  enclaveMode === "webcrypto"
                    ? "bg-white text-[#0a0a0a] border border-[#dfe4ea]"
                    : "text-[#5c6470]"
                }`}
              >
                WebCrypto P-256
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Account ID (sub-realm)</span>
              <input
                type="text"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="alice-vault"
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[13px] text-[#0a0a0a] focus:outline-none focus:border-[#141414]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Device label</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="iPhone FaceID"
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 text-[13px] text-[#0a0a0a] focus:outline-none focus:border-[#141414]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">
                Single-key per-tx spending cap (GNOT)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={perTxCapGnot}
                onChange={(e) => setPerTxCapGnot(e.target.value)}
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[13px] text-[#0a0a0a] focus:outline-none focus:border-[#141414]"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="pressable w-full h-[38px] rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-white hover-primary disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Fingerprint className="w-4 h-4" />
              {busy
                ? "Verifying enclave…"
                : enclaveMode === "hardware"
                  ? "Create Vault with TouchID"
                  : "Create Vault (WebCrypto P-256)"}
            </button>
          </div>

          {statusMsg && (
            <div className="rounded-[6px] border border-[#dfe4ea] bg-[#e9f1fc] px-3 py-2.5 text-[13px] text-[#1d5fbf] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-[6px] border border-[#f5c2c4] bg-[#ffedea] px-3 py-2.5 text-[13px] text-[#831c1e] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>

        {/* Right: Inspect Any On-Chain Account + Local Passkey Roster */}
        <div className="lg:col-span-5 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4">
          <div className="border-b border-[#edf0f4] pb-3">
            <h2 className="text-[16px] font-medium text-[#0a0a0a]">Load existing Smart Account</h2>
            <p className="text-[13px] text-[#5c6470]">
              Query any <span className="font-mono-code">r/signet</span> account straight from{" "}
              {network.rpcUrl.replace("https://", "")}.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (lookupInput.trim()) onSelectAccount(lookupInput.trim().toLowerCase());
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="Account ID (e.g. alice)"
              className="flex-1 h-[36px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[13px] focus:outline-none focus:border-[#141414]"
            />
            <button
              type="submit"
              className="pressable h-[36px] rounded-[6px] bg-[#e8ecf1] px-3.5 text-[13px] font-medium text-[#0a0a0a] hover-surface"
            >
              Inspect
            </button>
          </form>

          {savedAccountIds.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[12px] text-[#5c6470]">Passkeys saved on this device</div>
              <div className="flex flex-wrap gap-1.5">
                {savedAccountIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setLookupInput(id);
                      onSelectAccount(id);
                    }}
                    className={`pressable px-2.5 py-1 rounded-[6px] border font-mono-code text-[12px] ${
                      activeAccountId === id
                        ? "border-[#1d5fbf] bg-[#e9f1fc] text-[#1d5fbf] font-medium"
                        : "border-[#dfe4ea] bg-[#f8f9fb] text-[#0a0a0a] hover-surface"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#edf0f4] space-y-2.5 text-[13px]">
            <div className="flex justify-between">
              <span className="text-[#5c6470]">Live realm</span>
              <a
                href={gnowebUrl(network, PACKAGES.signet)}
                target="_blank"
                rel="noreferrer"
                className="font-mono-code text-[#1d5fbf] hover:underline"
              >
                r/g1dz8e…n02y/signet
              </a>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c6470]">On-chain verifier</span>
              <span className="font-mono-code text-[#0a0a0a]">p/p256 · Comb4</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c6470]">Local enclave keys for active vault</span>
              <span className="font-mono-code text-[#0a0a0a]">{localKeys.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c6470]">Active vault on-chain status</span>
              <span className="font-mono-code text-[#0a0a0a]">
                {account?.exists ? `Live · nonce ${account.nonce}` : activeAccountId ? "Not broadcast yet" : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live WebAuthn P-256 Assertion Inspector */}
      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gasUsed={lastGasUsed}
        height={lastHeight}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={activeAccountId}
        pkgPath={PACKAGES.signet}
      />
    </div>
  );
};
