import React, { useState } from "react";
import { Check, Copy, Fingerprint, KeyRound, Plus, Send, ShieldAlert, Trash2 } from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot } from "../lib/config";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  createHardwarePasskey,
  createSoftwareP256Passkey,
  signChallengeWithPasskey,
} from "../lib/webauthn";
import { OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute } from "../lib/relayerClient";
import { KeyRingDiagram } from "../components/SignetMark";
import { AssertionInspector } from "../components/AssertionInspector";

interface VaultViewProps {
  network: NetworkConfig;
  chainHeight: number;
  relayer: RelayerStatus | null;
  activeAccountId: string;
  account: OnChainAccount | null;
  localKeys: LocalPasskeyRecord[];
  adenaAddr: string | null;
  onPasskeyCreated: (rec: LocalPasskeyRecord) => void;
  onRefreshChain: () => void;
}

export const VaultView: React.FC<VaultViewProps> = ({
  network,
  chainHeight,
  relayer,
  activeAccountId,
  account,
  localKeys,
  adenaAddr,
  onPasskeyCreated,
  onRefreshChain,
}) => {
  const [selectedKeyId, setSelectedKeyId] = useState("k1");
  const [toAddr, setToAddr] = useState("g1us8428u2a5satrlxzagqqa5m6vmuze025anjlj");
  const [amountGnot, setAmountGnot] = useState("0.05");
  const [memo, setMemo] = useState("Sent via TouchID on Signet");
  const [tamperDemo, setTamperDemo] = useState(false);

  const [newDeviceLabel, setNewDeviceLabel] = useState("Backup MacBook TouchID");
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | undefined>();
  const [lastGasUsed, setLastGasUsed] = useState<number | undefined>();
  const [gnokeyCmd, setGnokeyCmd] = useState<string | undefined>();

  const activeLocalKey =
    localKeys.find((k) => k.keyId === selectedKeyId) || localKeys[0] || null;

  const effectiveAccount: OnChainAccount = account?.exists
    ? account
    : {
        exists: false,
        id: activeAccountId || "uninitialized",
        address: "—",
        balanceUgnot: 0,
        nonce: 0,
        policy: {
          threshold: 1,
          perTxCapUgnot: 500_000,
          windowBlocks: 720,
          windowCapUgnot: 2_000_000,
          windowSpentUgnot: 0,
          requireUV: true,
        },
        keys: localKeys.map((k, i) => ({
          keyId: k.keyId || `k${i + 1}`,
          credIdHex: k.credIdHex,
          pubXHex: k.pubXHex,
          pubYHex: k.pubYHex,
          origin: k.origin,
          label: k.label,
          signCount: 0,
          revoked: false,
        })),
      };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(undefined);
    if (!activeLocalKey) {
      setErrorMsg("No Passkey loaded on this device yet. Create one in TouchID Sandbox first.");
      return;
    }

    setBusy(true);
    try {
      const nonce = account?.nonce ?? 0;
      const amountUgnot = Math.round(Number(amountGnot) * 1_000_000);
      if (!Number.isFinite(amountUgnot) || amountUgnot <= 0) {
        throw new Error("Enter a positive GNOT amount.");
      }
      const deadlineHeight = (chainHeight || 2_000_000) + 500;
      const maxRelayerFee = 0;

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeLocalKey.accountId,
        nonce,
        actionType: "SEND",
        target: toAddr.trim(),
        amountUgnot,
        payload: memo,
        maxRelayerFee,
        deadlineHeight,
      });

      setStatusMsg("Waiting for hardware Passkey signature…");
      const signed = await signChallengeWithPasskey(
        activeLocalKey,
        challenge,
        (account?.keys?.find((k) => k.keyId === selectedKeyId)?.signCount ?? 0) + 1
      );
      setLastAssertion(signed);

      // Optional adversarial test: simulate a malicious relayer bumping amount by +1 ugnot AFTER user signed!
      const broadcastAmount = tamperDemo ? amountUgnot + 1 : amountUgnot;

      const args = [
        activeLocalKey.accountId,
        selectedKeyId,
        toAddr.trim(),
        String(broadcastAmount),
        memo,
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        String(maxRelayerFee),
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "ExecuteSendWithPasskey", args));

      if (relayer?.online) {
        setStatusMsg(
          tamperDemo
            ? "Adversarial demo: submitting +1 ugnot tampered payload to verify on-chain rejection…"
            : "Broadcasting Passkey-signed ExecuteSendWithPasskey via untrusted relayer…"
        );
        const res = await relayExecute({
          network: network.key,
          func: "ExecuteSendWithPasskey",
          args,
        });
        if (!res.ok) throw new Error(res.error || "On-chain verification rejected transaction");
        setLastTxHash(res.txHash);
        setLastGasUsed(res.gasUsed);
        setStatusMsg("Native ugnot transfer verified on-chain by GnoVM P-256!");
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "ExecuteSendWithPasskey", args);
        setLastTxHash(hash);
        setStatusMsg("Submitted ExecuteSendWithPasskey via Adena!");
        onRefreshChain();
      } else {
        setStatusMsg(
          tamperDemo
            ? "Tampered +1 ugnot payload prepared. On-chain p/webauthn will reject with challenge mismatch; copy gnokey CLI below to verify directly."
            : "Valid canonical low-S WebAuthn P-256 assertion signed! Copy the gnokey command below or enable Vercel relayer to broadcast."
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  const handleAddBackupPasskey = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!activeLocalKey) {
      setErrorMsg("Create your primary Passkey in Sandbox first.");
      return;
    }
    setBusy(true);
    try {
      setStatusMsg("Step 1/2: Registering new secondary Passkey…");
      const newRec =
        activeLocalKey.mode === "hardware"
          ? await createHardwarePasskey(activeLocalKey.accountId, newDeviceLabel)
          : await createSoftwareP256Passkey(activeLocalKey.accountId, newDeviceLabel);
      const nextNum = (effectiveAccount.keys?.length || 1) + 1;
      newRec.keyId = `k${nextNum}`;

      const nonce = account?.nonce ?? 0;
      const deadlineHeight = (chainHeight || 2_000_000) + 500;
      const payload = [
        newRec.credIdHex,
        newRec.pubXHex,
        newRec.pubYHex,
        newRec.rpIdHashHex,
        newRec.origin,
        newRec.label,
      ].join("|");

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeLocalKey.accountId,
        nonce,
        actionType: "ADD_KEY",
        target: activeLocalKey.accountId,
        amountUgnot: 0,
        payload,
        maxRelayerFee: 0,
        deadlineHeight,
      });

      setStatusMsg("Step 2/2: Authorize AddPasskey with your existing Passkey…");
      const signed = await signChallengeWithPasskey(activeLocalKey, challenge, 2);
      setLastAssertion(signed);
      onPasskeyCreated(newRec);

      const args = [
        activeLocalKey.accountId,
        selectedKeyId,
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        newRec.credIdHex,
        newRec.pubXHex,
        newRec.pubYHex,
        newRec.rpIdHashHex,
        newRec.origin,
        newRec.label,
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "AddPasskey", args, 1_100_000_000, "1150000ugnot"));

      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "AddPasskey", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash);
        setStatusMsg(`Backup Passkey "${newRec.label}" added to on-chain key ring!`);
        onRefreshChain();
      } else {
        setStatusMsg(`Signed AddPasskey for "${newRec.label}". Broadcast via relayer or gnokey CLI below.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatusMsg(null);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeKey = async (targetKeyId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!activeLocalKey) return;
    setBusy(true);
    try {
      const nonce = account?.nonce ?? 0;
      const deadlineHeight = (chainHeight || 2_000_000) + 500;
      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeLocalKey.accountId,
        nonce,
        actionType: "REVOKE_KEY",
        target: targetKeyId,
        amountUgnot: 0,
        payload: targetKeyId,
        maxRelayerFee: 0,
        deadlineHeight,
      });
      const signed = await signChallengeWithPasskey(activeLocalKey, challenge, 3);
      setLastAssertion(signed);
      const args = [
        activeLocalKey.accountId,
        selectedKeyId,
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        targetKeyId,
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "RevokePasskey", args));
      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "RevokePasskey", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash);
        setStatusMsg(`Key ${targetKeyId} permanently revoked on-chain.`);
        onRefreshChain();
      } else {
        setStatusMsg(`Signed RevokePasskey("${targetKeyId}"). Use relayer or gnokey CLI below.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const copyAddr = () => {
    if (!effectiveAccount.address || effectiveAccount.address === "—") return;
    navigator.clipboard?.writeText(effectiveAccount.address);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1500);
  };

  return (
    <div className="space-y-4">
      {/* Balance Header Card (tasteskill v2 wallet pattern: 1px border, bold money figure, right-aligned metadata) */}
      <div className="rounded-[8px] border border-[#dfe4ea] bg-white p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[12px] text-[#5c6470]">
            Smart Account Vault · <span className="font-mono-code text-[#0a0a0a]">{effectiveAccount.id}</span>
          </div>
          <div className="text-[32px] font-bold tabular-nums tracking-[-0.02em] leading-none text-[#0a0a0a]">
            {formatUgnot(effectiveAccount.balanceUgnot ?? 0)}
            <span className="text-[15px] font-normal text-[#5c6470] ml-1.5">GNOT</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="font-mono-code text-[12px] text-[#1d5fbf]">
              {effectiveAccount.address}
            </span>
            {effectiveAccount.address && effectiveAccount.address !== "—" && (
              <button
                type="button"
                onClick={copyAddr}
                className="pressable inline-flex items-center gap-1 rounded-[4px] bg-[#f2f4f7] px-2 py-0.5 text-[11px] font-medium text-[#0a0a0a] hover-surface"
              >
                {copiedAddr ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedAddr ? "Copied" : "Copy g1"}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-[#edf0f4] pt-3 md:pt-0 md:pl-5 text-[12px]">
          <div>
            <div className="text-[#5c6470]">Nonce</div>
            <div className="font-mono-code text-[16px] font-medium tabular-nums text-[#0a0a0a]">
              {effectiveAccount.nonce ?? 0}
            </div>
          </div>
          <div>
            <div className="text-[#5c6470]">Threshold</div>
            <div className="font-mono-code text-[16px] font-medium tabular-nums text-[#0a0a0a]">
              {effectiveAccount.policy?.threshold ?? 1}-of-
              {(effectiveAccount.keys || []).filter((k) => !k.revoked).length}
            </div>
          </div>
          <div>
            <div className="text-[#5c6470]">Window spent</div>
            <div className="font-mono-code text-[16px] font-medium tabular-nums text-[#0a0a0a]">
              {formatUgnot(effectiveAccount.policy?.windowSpentUgnot ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Signature Product Element: Interactive Hardware Key-Ring Enclave Diagram */}
      <KeyRingDiagram
        account={effectiveAccount}
        selectedKeyId={selectedKeyId}
        onSelectKey={setSelectedKeyId}
      />

      {/* Two-Column Action Area: Native ugnot Send + Key Ring Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleSend}
          className="lg:col-span-7 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#edf0f4] pb-3">
            <div>
              <h2 className="text-[16px] font-medium text-[#0a0a0a]">
                Send native GNOT with Passkey
              </h2>
              <p className="text-[12px] text-[#5c6470]">
                Spends directly from <span className="font-mono-code">cur.Sub({effectiveAccount.id})</span>{" "}
                via <span className="font-mono-code">BankerTypeRealmSend</span>.
              </p>
            </div>
            <span className="font-mono-code text-[11px] px-2 py-0.5 rounded-[4px] bg-[#f2f4f7] text-[#353c46]">
              Signing key: {selectedKeyId}
            </span>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-[#0a0a0a]">Recipient g1… address</span>
            <input
              type="text"
              value={toAddr}
              onChange={(e) => setToAddr(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[13px] focus:outline-none focus:border-[#141414]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Amount (GNOT)</span>
              <input
                type="text"
                inputMode="decimal"
                value={amountGnot}
                onChange={(e) => setAmountGnot(e.target.value)}
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[13px] focus:outline-none focus:border-[#141414]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Signed memo</span>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 text-[13px] focus:outline-none focus:border-[#141414]"
              />
            </label>
          </div>

          {/* Adversarial Relayer Tamper Test Switch (Phase 5 Live Proof) */}
          <label className="flex items-start gap-2.5 rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={tamperDemo}
              onChange={(e) => setTamperDemo(e.target.checked)}
              className="mt-0.5 accent-[#141414]"
            />
            <span className="text-[12px] text-[#5c6470]">
              <strong className="font-medium text-[#0a0a0a]">
                Adversarial relayer tamper test:
              </strong>{" "}
              add <code className="font-mono-code">+1 ugnot</code> after Passkey signing to prove
              an untrusted relayer cannot modify a single unit without on-chain P-256 rejection.
            </span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="pressable w-full h-[40px] rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-white hover-primary disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {busy ? "Signing & relaying…" : "Sign & Send with Passkey"}
          </button>

          {statusMsg && (
            <div className="rounded-[6px] bg-[#e9f1fc] px-3 py-2 text-[13px] text-[#1d5fbf]">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-[6px] border border-[#f5c2c4] bg-[#ffedea] px-3 py-2 text-[13px] text-[#831c1e] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </form>

        {/* Right: Multi-Device Key Ring Table */}
        <div className="lg:col-span-5 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#edf0f4] pb-3">
            <h2 className="text-[16px] font-medium text-[#0a0a0a]">Passkey devices</h2>
            <KeyRound className="w-4 h-4 text-[#5c6470]" />
          </div>

          <div className="divide-y divide-[#edf0f4]">
            {(effectiveAccount.keys || []).map((k) => (
              <div key={k.keyId} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-[12px] font-medium text-[#0a0a0a]">
                      {k.keyId}
                    </span>
                    <span className="text-[13px] text-[#0a0a0a] truncate">{k.label}</span>
                  </div>
                  <div className="font-mono-code text-[11px] text-[#5c6470]">
                    0x{k.pubXHex.slice(0, 14)}… · sc:{k.signCount}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {k.revoked ? (
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#ffedea] text-[#831c1e] font-mono-code text-[11px]">
                      Revoked
                    </span>
                  ) : (
                    <>
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#e9f1fc] text-[#1d5fbf] font-mono-code text-[11px]">
                        Active
                      </span>
                      {(effectiveAccount.keys || []).filter((x) => !x.revoked).length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRevokeKey(k.keyId)}
                          title={`Revoke ${k.keyId}`}
                          className="pressable p-1.5 rounded-[4px] text-[#5c6470] hover:text-[#c4242a] hover-surface"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#edf0f4] space-y-2">
            <label className="block text-[12px] font-medium text-[#0a0a0a]">
              Add secondary Passkey (M-of-N hardware backup)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDeviceLabel}
                onChange={(e) => setNewDeviceLabel(e.target.value)}
                className="flex-1 h-[36px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 text-[13px]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleAddBackupPasskey}
                className="pressable h-[36px] rounded-[6px] bg-[#e8ecf1] px-3 text-[13px] font-medium text-[#0a0a0a] hover-surface inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {!activeLocalKey && (
            <div className="rounded-[6px] bg-[#f8f9fb] border border-[#dfe4ea] p-3 text-[12px] text-[#5c6470] flex items-center gap-2">
              <Fingerprint className="w-4 h-4 text-[#1d5fbf] shrink-0" />
              Create or select a Passkey in Sandbox to sign from this browser.
            </div>
          )}
        </div>
      </div>

      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gasUsed={lastGasUsed}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={activeAccountId}
        pkgPath={PACKAGES.signet}
      />
    </div>
  );
};
