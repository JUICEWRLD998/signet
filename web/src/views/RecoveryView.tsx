import React, { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  FileUp,
  Fingerprint,
  MailCheck,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import { NetworkConfig, PACKAGES } from "../lib/config";
import { OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute, relayRecover } from "../lib/relayerClient";
import {
  PRE_SEEDED_ANCHORS,
  ParsedDKIMPreview,
  SAMPLE_DKIM_EML,
  computeGuardianCommitment,
  parseDKIMPreview,
} from "../lib/dkim";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  createHardwarePasskey,
  createSoftwareP256Passkey,
  signChallengeWithPasskey,
} from "../lib/webauthn";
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
  Textarea,
} from "../components/ui/primitives";

interface RecoveryViewProps {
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

export const RecoveryView: React.FC<RecoveryViewProps> = ({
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
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianSalt, setGuardianSalt] = useState(
    () => `signet-${Math.random().toString(36).slice(2, 10)}`
  );
  const [timelockBlocks, setTimelockBlocks] = useState("50");

  const [rawEML, setRawEML] = useState("");
  const [parsedEml, setParsedEml] = useState<ParsedDKIMPreview | null>(null);
  const [replacementLabel, setReplacementLabel] = useState("Recovered FaceID");

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [gnokeyCmd, setGnokeyCmd] = useState<string | null>(null);

  const pendingRec = Boolean(account?.recovery?.pending);
  const unlockHeight = account?.recovery?.unlockHeight ?? 0;
  const blocksRemaining =
    pendingRec && chainHeight > 0 ? Math.max(0, unlockHeight - chainHeight) : null;
  const deadlineHeight = chainHeight > 0 ? chainHeight + 250 : 9_999_999;

  const handleSetGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      if (!activeAccountId || localKeys.length === 0) {
        throw new Error("Create or select a Passkey vault on the Overview tab first.");
      }
      if (!guardianEmail.includes("@")) {
        throw new Error("Enter a valid recovery email address.");
      }
      const activeKey = localKeys[0];
      const hashHex = await computeGuardianCommitment(guardianEmail, guardianSalt);
      const nonce = account?.nonce ?? 0;
      const payload = `${hashHex}|${guardianSalt}|${timelockBlocks}`;

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeKey.accountId,
        nonce,
        actionType: "SET_GUARDIAN",
        target: activeKey.accountId,
        amountUgnot: 0,
        payload,
        maxRelayerFee: 0,
        deadlineHeight,
      });
      const signed = await signChallengeWithPasskey(activeKey, challenge, nonce + 1);
      setLastAssertion(signed);

      const args = [
        activeKey.accountId,
        activeKey.keyId || "k1",
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        hashHex,
        guardianSalt,
        timelockBlocks,
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "SetGuardianHash", args));

      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "SetGuardianHash", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setStatusMsg(
          `Salted email commitment (${hashHex.slice(0, 14)}…) armed on-chain. Raw email is never stored.`
        );
        toast.success("Salted email guardian armed on-chain");
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "SetGuardianHash", args);
        setLastTxHash(hash);
        setStatusMsg("Submitted SetGuardianHash via Adena.");
        toast.success("Submitted SetGuardianHash via Adena");
        onRefreshChain();
      } else {
        setStatusMsg(
          `Salted commitment ${hashHex.slice(0, 16)}… signed with TouchID. Save your salt (${guardianSalt}) safely.`
        );
        toast.success("Guardian commitment signed locally");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleEmlFile = async (file: File) => {
    const text = await file.text();
    setRawEML(text);
    setParsedEml(parseDKIMPreview(text));
    toast.message(`Parsed ${file.name}`);
  };

  const handleInitiateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const targetAccountId = activeAccountId || "alice";
      if (!rawEML.trim()) throw new Error("Drop or paste a raw DKIM-signed .eml message first.");

      let newRec: LocalPasskeyRecord;
      try {
        newRec = await createHardwarePasskey(targetAccountId, replacementLabel || "Recovered Passkey");
      } catch {
        newRec = await createSoftwareP256Passkey(
          targetAccountId,
          `${replacementLabel || "Recovered Passkey"} (WebCrypto)`
        );
      }
      onPasskeyCreated(newRec);

      const args = [
        targetAccountId,
        rawEML,
        newRec.credIdHex,
        newRec.pubXHex,
        newRec.pubYHex,
        newRec.rpIdHashHex,
        newRec.origin,
        newRec.label,
      ];
      setGnokeyCmd(
        buildGnokeyCallCmd(
          network,
          PACKAGES.signet,
          "InitiateDKIMRecovery",
          args,
          120_000_000,
          "150000ugnot"
        )
      );

      if (relayer?.online) {
        const res = await relayRecover({
          network: network.key,
          func: "InitiateDKIMRecovery",
          args,
        });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setStatusMsg("DKIM RSA-2048 verified on-chain. Timelock countdown started.");
        toast.success("DKIM RSA-2048 verified on-chain");
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(
          adenaAddr,
          PACKAGES.signet,
          "InitiateDKIMRecovery",
          args,
          "",
          120_000_000,
          150_000
        );
        setLastTxHash(hash);
        setStatusMsg("Submitted InitiateDKIMRecovery via Adena.");
        toast.success("Submitted DKIM recovery via Adena");
        onRefreshChain();
      } else {
        setStatusMsg(
          `Replacement passkey "${newRec.label}" generated and InitiateDKIMRecovery payload ready.`
        );
        toast.success("DKIM recovery payload prepared");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleVeto = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      if (!activeAccountId || localKeys.length === 0) {
        throw new Error("An existing active enclave key is required to veto recovery.");
      }
      const activeKey = localKeys[0];
      const nonce = account?.nonce ?? 0;

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeKey.accountId,
        nonce,
        actionType: "CANCEL_RECOVERY",
        target: activeKey.accountId,
        amountUgnot: 0,
        payload: `VETO:${activeKey.accountId}`,
        maxRelayerFee: 0,
        deadlineHeight,
      });
      const signed = await signChallengeWithPasskey(activeKey, challenge, nonce + 1);
      setLastAssertion(signed);

      const args = [
        activeKey.accountId,
        activeKey.keyId || "k1",
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "CancelRecovery", args));

      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "CancelRecovery", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setStatusMsg("Pending DKIM recovery cancelled immediately by existing Passkey.");
        toast.success("Recovery vetoed with Passkey");
        onRefreshChain();
      } else {
        setStatusMsg("CancelRecovery signed with TouchID.");
        toast.success("CancelRecovery signed");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleFinalize = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const args = [activeAccountId];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "FinalizeRecovery", args));
      if (relayer?.online) {
        const res = await relayRecover({ network: network.key, func: "FinalizeRecovery", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setStatusMsg("Timelock elapsed. Replacement Passkey is now live on-chain.");
        toast.success("Recovery finalized on-chain");
        onRefreshChain();
      } else {
        setStatusMsg("FinalizeRecovery gnokey command ready below.");
        toast.message("FinalizeRecovery command prepared");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/[0.07] pb-5">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-foreground">
          DKIM Email Recovery
        </h1>
        <p className="text-[14px] text-muted-foreground mt-1 max-w-[68ch]">
          Lost your device? Drop a DKIM-signed{" "}
          <span className="font-mono-code text-foreground/85">.eml</span> from Proton, Fastmail,
          Outlook, or Gmail. Gno{" "}
          <span className="font-mono-code text-foreground/85">v1.8.1</span> verifies the RSA-2048
          signature natively via{" "}
          <span className="font-mono-code text-foreground/85">crypto/modexp</span> (~1.02M gas)
          behind a block timelock with instant Passkey veto.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Step 1 — Arm Salted Email Guardian */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Arm Salted Guardian</CardTitle>
              <CardDescription>
                Only <span className="font-mono-code">SHA256(email|salt)</span> is stored on-chain.
              </CardDescription>
            </div>
            <Badge variant={account?.recovery?.configured ? "verified" : "neutral"}>
              {account?.recovery?.configured ? "Armed" : "Unset"}
            </Badge>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSetGuardian} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-foreground/90">
                  Recovery email address
                </span>
                <Input
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  placeholder="you@proton.me"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">Privacy salt</span>
                  <Input
                    type="text"
                    value={guardianSalt}
                    onChange={(e) => setGuardianSalt(e.target.value)}
                    className="font-mono-code text-[12px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">
                    Timelock (blocks)
                  </span>
                  <Input
                    type="number"
                    min={1}
                    value={timelockBlocks}
                    onChange={(e) => setTimelockBlocks(e.target.value)}
                    className="font-mono-code"
                  />
                </label>
              </div>

              <Button type="submit" disabled={busy} className="w-full">
                <Fingerprint className="h-4 w-4" />
                {busy ? "Signing…" : "Arm Guardian with TouchID"}
              </Button>

              <div className="border-t border-white/[0.06] pt-3.5 text-[12.5px] text-muted-foreground space-y-2">
                <div className="font-medium text-foreground/90">Pre-seeded live DNS DKIM anchors</div>
                <div className="grid grid-cols-1 gap-1.5 font-mono-code text-[11.5px]">
                  {PRE_SEEDED_ANCHORS.map((a) => (
                    <div
                      key={`${a.domain}:${a.selector}`}
                      className="flex items-center justify-between text-muted-foreground"
                    >
                      <span className="text-foreground/85">{a.domain}</span>
                      <span>
                        {a.selector} · {a.bits}b
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right: Step 2 — Drop .eml & Recover or Veto */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Verify .eml &amp; Rotate Enclave Key</CardTitle>
              <CardDescription>
                Upload a raw <span className="font-mono-code">.eml</span> whose Subject contains{" "}
                <span className="font-mono-code text-foreground/85">
                  SIGNET-RECOVER {activeAccountId || "<id>"} &lt;newKeyHash&gt;
                </span>
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setRawEML(SAMPLE_DKIM_EML);
                setParsedEml(parseDKIMPreview(SAMPLE_DKIM_EML));
                toast.message("Loaded sample RFC 6376 .eml");
              }}
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Load sample .eml
            </Button>
          </CardHeader>

          <CardContent className="space-y-4">
            {pendingRec && (
              <div className="rounded-[10px] border border-[#f59e0b]/35 bg-[#f59e0b]/[0.08] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#fcd34d]">
                    <Clock className="h-4 w-4" />
                    Recovery Timelock Active (unlocks at block #{unlockHeight})
                  </div>
                  {blocksRemaining !== null && (
                    <Badge variant="warning">{blocksRemaining} blocks left</Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="destructive" onClick={handleVeto}>
                    <ShieldOff className="h-3.5 w-3.5" />
                    Veto with Existing Passkey
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="verified"
                    disabled={blocksRemaining !== null && blocksRemaining > 0}
                    onClick={handleFinalize}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Finalize Recovery
                  </Button>
                </div>
              </div>
            )}

            <form onSubmit={handleInitiateRecovery} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-foreground/90">
                    Replacement device label
                  </span>
                  <Input
                    type="text"
                    value={replacementLabel}
                    onChange={(e) => setReplacementLabel(e.target.value)}
                  />
                </label>

                <label className="pressable inline-flex h-[40px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-dashed border-white/18 bg-white/[0.02] px-4 text-[13px] font-medium text-foreground hover-surface">
                  <FileUp className="h-4 w-4 text-primary" />
                  Load .eml file
                  <input
                    type="file"
                    accept=".eml,message/rfc822,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleEmlFile(f);
                    }}
                  />
                </label>
              </div>

              <Textarea
                rows={5}
                value={rawEML}
                onChange={(e) => {
                  setRawEML(e.target.value);
                  setParsedEml(e.target.value.trim() ? parseDKIMPreview(e.target.value) : null);
                }}
                placeholder="Paste raw RFC 5322 .eml with DKIM-Signature header here…"
                className="font-mono-code text-[12px]"
              />

              {parsedEml && (
                <div className="enclave-inset rounded-[10px] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                  <div>
                    <div className="text-muted-foreground">From</div>
                    <div className="font-mono-code text-foreground truncate mt-0.5">
                      {parsedEml.fromEmail || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">DKIM Domain</div>
                    <div className="font-mono-code text-[#34d399] truncate mt-0.5">
                      {parsedEml.domain || "missing"}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Selector</div>
                    <div className="font-mono-code text-foreground truncate mt-0.5">
                      {parsedEml.selector || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Algorithm</div>
                    <div className="font-mono-code text-foreground truncate mt-0.5">
                      {parsedEml.algorithm || "—"}
                    </div>
                  </div>
                </div>
              )}

              <Button type="submit" disabled={busy || !rawEML.trim()} className="w-full">
                <MailCheck className="h-4 w-4" />
                {busy
                  ? "Preparing DKIM Proof…"
                  : "Verify DKIM On-Chain & Enroll Replacement Key"}
              </Button>
            </form>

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
          </CardContent>
        </Card>
      </div>

      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={activeAccountId}
      />
    </div>
  );
};
