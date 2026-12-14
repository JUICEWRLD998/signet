import React, { useState } from "react";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Fingerprint,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot, gnowebUrl } from "../lib/config";
import {
  OnChainAccount,
  ProtocolStats,
  buildGnokeyCallCmd,
  executeWithAdena,
} from "../lib/gnoRpc";
import { RelayerStatus, relayCreateAccount } from "../lib/relayerClient";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  createHardwarePasskey,
  createSoftwareP256Passkey,
  signChallengeWithPasskey,
} from "../lib/webauthn";
import { listSavedAccountIds } from "../lib/storage";
import { EnclavePhase, SignetVaultCard } from "../components/SignetMark";
import { AssertionInspector } from "../components/AssertionInspector";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SegmentedControl,
} from "../components/ui/primitives";

interface SandboxViewProps {
  network: NetworkConfig;
  stats: ProtocolStats | null;
  relayer: RelayerStatus | null;
  chainHeight: number;
  activeAccountId: string;
  account: OnChainAccount | null;
  localKeys: LocalPasskeyRecord[];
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
  chainHeight,
  activeAccountId,
  account,
  localKeys,
  adenaAddr,
  onSelectAccount,
  onPasskeyCreated,
  onRefreshChain,
  onNavigateVault,
}) => {
  const [newId, setNewId] = useState(
    () => `vault-${Math.random().toString(36).slice(2, 6)}`
  );
  const [label, setLabel] = useState("TouchID / Secure Enclave");
  const [perTxCapGnot, setPerTxCapGnot] = useState("0.5");
  const [enclaveMode, setEnclaveMode] = useState<"hardware" | "webcrypto">("hardware");
  const [lookupInput, setLookupInput] = useState(activeAccountId);

  const [busy, setBusy] = useState(false);
  const [enclavePhase, setEnclavePhase] = useState<EnclavePhase>("idle");
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [lastGasUsed, setLastGasUsed] = useState<number | null>(null);
  const [lastHeight, setLastHeight] = useState<number | null>(null);
  const [gnokeyCmd, setGnokeyCmd] = useState<string | null>(null);

  const savedAccountIds = listSavedAccountIds(network.key);

  const handleCopyAddress = () => {
    if (!account?.address) return;
    navigator.clipboard?.writeText(account.address);
    setCopiedAddr(true);
    toast.success("Vault address copied");
    setTimeout(() => setCopiedAddr(false), 1500);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(null);
    setLastGasUsed(null);
    setLastHeight(null);

    const cleanId = newId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (cleanId.length < 3 || cleanId.length > 32) {
      setErrorMsg("Account ID must be 3–32 characters (a-z, 0-9, -, _).");
      return;
    }

    const capUgnot = Math.max(0, Math.round(Number(perTxCapGnot || "0") * 1_000_000));
    const windowCapUgnot = capUgnot * 5;
    setBusy(true);
    setEnclavePhase("signing");

    try {
      let key: LocalPasskeyRecord;
      if (enclaveMode === "hardware") {
        try {
          key = await createHardwarePasskey(cleanId, label.trim() || "Passkey");
        } catch (hwErr) {
          const msg = hwErr instanceof Error ? hwErr.message : String(hwErr);
          if (msg.toLowerCase().includes("notallowed") || msg.toLowerCase().includes("cancel")) {
            throw new Error(
              "Passkey prompt was cancelled. Try again or switch to WebCrypto P-256 mode."
            );
          }
          key = await createSoftwareP256Passkey(cleanId, `${label.trim() || "Passkey"} (WebCrypto)`);
        }
      } else {
        key = await createSoftwareP256Passkey(cleanId, `${label.trim() || "Passkey"} (WebCrypto)`);
      }

      onPasskeyCreated(key);
      setLookupInput(cleanId);

      // Immediate proof-of-possession P-256 assertion for the live inspector
      const demoChallenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: cleanId,
        nonce: 0,
        actionType: "VERIFY_ENCLAVE",
        target: cleanId,
        amountUgnot: 0,
        payload: `register:${key.credIdHex.slice(0, 16)}`,
        maxRelayerFee: 0,
        deadlineHeight: chainHeight > 0 ? chainHeight + 200 : 9_999_999,
      });
      const assertion = await signChallengeWithPasskey(key, demoChallenge, 1);
      setLastAssertion(assertion);
      setEnclavePhase("verified");

      const args = [
        cleanId,
        key.credIdHex,
        key.pubXHex,
        key.pubYHex,
        key.rpIdHashHex,
        key.origin,
        key.label,
        "true",
        String(capUgnot),
        String(windowCapUgnot),
        "true",
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "CreateAccount", args));

      if (relayer?.online) {
        const res = await relayCreateAccount({
          network: network.key,
          accountId: cleanId,
          credIdHex: key.credIdHex,
          pubXHex: key.pubXHex,
          pubYHex: key.pubYHex,
          rpIdHashHex: key.rpIdHashHex,
          origin: key.origin,
          label: key.label,
          requireUV: true,
          perTxCapUgnot: capUgnot,
          windowCapUgnot,
          claimGrant: true,
        });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setLastGasUsed(res.gasUsed ?? null);
        setLastHeight(res.height ?? null);
        setStatusMsg(
          `Vault "${cleanId}" created gaslessly on ${network.label}. Isolated cur.Sub() address is live.`
        );
        toast.success(`Vault "${cleanId}" created on ${network.label}`);
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "CreateAccount", args);
        setLastTxHash(hash);
        setStatusMsg(`Vault "${cleanId}" submitted via Adena (${hash.slice(0, 14)}…).`);
        toast.success(`Vault "${cleanId}" broadcast via Adena`);
        onRefreshChain();
      } else {
        setStatusMsg(
          `Passkey "${cleanId}" registered in enclave with a canonical low-S P-256 signature. Deploy with RELAYER_MNEMONIC for gasless broadcast or use the gnokey command below.`
        );
        toast.success(`Enclave key & low-S P-256 proof ready for "${cleanId}"`);
      }
    } catch (err) {
      setEnclavePhase("rejected");
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* Asymmetric Hero Stage: Product Conviction (Left) + Signature Hardware Vault Card (Right) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-3">
            <h1 className="text-[24px] sm:text-[32px] font-semibold tracking-[-0.025em] leading-[1.12] text-foreground">
              Sign Gno with TouchID.
              <br />
              <span className="text-muted-foreground">Recover with Gmail.</span>
            </h1>
            <p className="text-[15px] leading-[1.6] text-muted-foreground max-w-[58ch]">
              Seedless smart accounts verified natively in pure Gno{" "}
              <span className="font-mono-code text-foreground/90">v1.8.1</span>. Every vault owns
              an isolated <span className="font-mono-code text-foreground/90">cur.Sub()</span>{" "}
              address, enforces NIST P-256 hardware enclaves, and recovers via on-chain DKIM
              RSA-2048 proofs.
            </p>
          </div>

          {/* Crisp Inline Protocol Telemetry Bar (2x2 on phone, inline on desktop) */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-x-6 gap-y-3 border-y border-[#1e1e26] py-3.5 text-[13px]">
            <div>
              <span className="text-muted-foreground">Vaults</span>
              <div className="font-mono-code text-[16px] font-semibold text-foreground tabular-nums mt-0.5">
                {stats ? <NumberFlow value={stats.accounts} /> : "—"}
              </div>
            </div>
            <div className="hidden sm:block h-7 w-[1px] bg-[#1e1e26]" />
            <div>
              <span className="text-muted-foreground">Verified P-256</span>
              <div className="font-mono-code text-[16px] font-semibold text-[#34d399] tabular-nums mt-0.5">
                {stats ? <NumberFlow value={stats.verifiedTxs} /> : "—"}
              </div>
            </div>
            <div className="hidden sm:block h-7 w-[1px] bg-[#1e1e26]" />
            <div>
              <span className="text-muted-foreground">Sponsor Pool</span>
              <div className="font-mono-code text-[16px] font-semibold text-foreground tabular-nums mt-0.5">
                {stats ? `${formatUgnot(stats.sponsorPoolUgnot)} GNOT` : "—"}
              </div>
            </div>
            <div className="hidden sm:block h-7 w-[1px] bg-[#1e1e26]" />
            <div>
              <span className="text-muted-foreground">Comb4 Verifier</span>
              <div className="font-mono-code text-[16px] font-semibold text-primary tabular-nums mt-0.5">
                441M gas
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                onRefreshChain();
                toast.message(`Synced ${network.label}`);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
              Sync {network.label}
            </Button>
            {account?.exists && (
              <Button type="button" size="sm" onClick={onNavigateVault}>
                Open Vault Console
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
            <Badge variant={relayer?.online ? "verified" : "neutral"}>
              {relayer?.online
                ? `Gasless Relayer · ${formatUgnot(relayer.remainingDailyBudgetUgnot)} GNOT left`
                : "Relayer Offline · Adena / gnokey Escape Hatch"}
            </Badge>
          </div>
        </div>

        {/* Right: Signature Interactive Machined Vault Card */}
        <div className="lg:col-span-5">
          <SignetVaultCard
            accountId={activeAccountId || newId}
            account={account}
            localKeyCount={localKeys.length}
            chainLabel={network.label}
            chainHeight={chainHeight}
            phase={enclavePhase}
            onCopyAddress={handleCopyAddress}
            copied={copiedAddr}
          />
        </div>
      </section>

      {/* Main Two-Column Workbench: 10-Second Enclave Creator + Account Inspector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Create a Passkey Smart Account</CardTitle>
              <CardDescription>
                Mint a NIST P-256 key inside your device enclave and derive an isolated Gno vault.
              </CardDescription>
            </div>
            <SegmentedControl
              layoutGroupId="enclave-mode"
              value={enclaveMode}
              onChange={setEnclaveMode}
              options={[
                { value: "hardware", label: "TouchID / FaceID" },
                { value: "webcrypto", label: "WebCrypto P-256" },
              ]}
            />
          </CardHeader>

          <CardContent>
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">
                    Vault ID (sub-realm)
                  </span>
                  <Input
                    type="text"
                    value={newId}
                    onChange={(e) => setNewId(e.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                    placeholder="alice-vault"
                    className="font-mono-code"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">Device label</span>
                  <Input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="MacBook TouchID"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">
                    Single-key per-tx cap (GNOT)
                  </span>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={perTxCapGnot}
                    onChange={(e) => setPerTxCapGnot(e.target.value)}
                    className="font-mono-code"
                  />
                </label>

                <Button type="submit" disabled={busy} className="w-full">
                  <Fingerprint className="h-4 w-4" />
                  {busy
                    ? "Waiting for enclave…"
                    : enclaveMode === "hardware"
                      ? "Create Vault with TouchID"
                      : "Create Vault (WebCrypto)"}
                </Button>
              </div>

              {statusMsg && (
                <div className="rounded-[10px] border border-[#34d399]/25 bg-[#34d399]/[0.08] px-3.5 py-2.5 text-[13px] text-[#a7f3d0] flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#34d399]" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-[10px] border border-[#f87171]/30 bg-[#f87171]/[0.08] px-3.5 py-2.5 text-[13px] text-[#fecaca] flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#f87171]" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Right: Inspect Any On-Chain Account + Device Passkeys */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader>
              <div>
                <CardTitle>Inspect Existing Vault</CardTitle>
                <CardDescription>
                  Query live <span className="font-mono-code text-foreground/85">r/signet</span>{" "}
                  state from {network.rpcUrl.replace("https://", "")}.
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (lookupInput.trim()) {
                    const clean = lookupInput.trim().toLowerCase();
                    onSelectAccount(clean);
                    toast.message(`Inspecting vault "${clean}"`);
                  }
                }}
                className="flex gap-2"
              >
                <Input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder="Account ID (e.g. alice)"
                  className="font-mono-code flex-1"
                />
                <Button type="submit" variant="secondary">
                  <Search className="h-3.5 w-3.5" />
                  Load
                </Button>
              </form>

              {savedAccountIds.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[12.5px] text-muted-foreground">Saved on this device</div>
                  <div className="flex flex-wrap gap-1.5">
                    {savedAccountIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setLookupInput(id);
                          onSelectAccount(id);
                        }}
                        className={`pressable rounded-[7px] border px-2.5 py-1 font-mono-code text-[12px] cursor-pointer ${
                          activeAccountId === id
                            ? "border-primary/45 bg-primary/14 text-primary font-medium"
                            : "border-white/10 bg-white/[0.03] text-foreground/85 hover-surface"
                        }`}
                      >
                        {id}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-white/[0.06] pt-3.5 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Live realm</span>
                  <a
                    href={gnowebUrl(network, PACKAGES.signet)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono-code text-primary hover:underline"
                  >
                    r/g1dz8e…n02y/signet
                  </a>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">DKIM providers seeded</span>
                  <span className="font-mono-code text-foreground/90">Proton · Fastmail · Outlook</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Device enclave keys</span>
                  <span className="font-mono-code text-foreground/90">{localKeys.length}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Vault chain status</span>
                  <span className="font-mono-code text-foreground/90">
                    {account?.exists
                      ? `Live · nonce ${account.nonce ?? 0}`
                      : activeAccountId
                        ? "Local only"
                        : "Idle"}
                  </span>
                </div>
              </div>
            </CardContent>
          </div>
        </Card>
      </section>

      {/* Live WebAuthn P-256 Assertion Inspector */}
      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gasUsed={lastGasUsed}
        height={lastHeight}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={activeAccountId}
      />
    </div>
  );
};
