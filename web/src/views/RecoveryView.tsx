import React, { useMemo, useState } from "react";
import { CheckCircle2, FileText, MailCheck, ShieldAlert, ShieldOff, Upload } from "lucide-react";
import { NetworkConfig, PACKAGES } from "../lib/config";
import {
  PRE_SEEDED_ANCHORS,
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
import { OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute, relayRecover } from "../lib/relayerClient";
import { AssertionInspector } from "../components/AssertionInspector";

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
  const [guardianEmail, setGuardianEmail] = useState("alice@gmail.com");
  const [guardianSalt, setGuardianSalt] = useState("signet-salt-2026");
  const [timelockBlocks, setTimelockBlocks] = useState("50");
  const [rawEML, setRawEML] = useState("");
  const [targetAccountId, setTargetAccountId] = useState(activeAccountId || "alice");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | undefined>();
  const [gnokeyCmd, setGnokeyCmd] = useState<string | undefined>();

  const parsedDkim = useMemo(() => parseDKIMPreview(rawEML), [rawEML]);
  const activeKey = localKeys[0] || null;

  const handleSetGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!activeKey) {
      setErrorMsg("Create a Passkey vault in Sandbox first to authorize your email guardian.");
      return;
    }
    setBusy(true);
    try {
      const hashHex = await computeGuardianCommitment(guardianEmail, guardianSalt);
      const nonce = account?.nonce ?? 0;
      const deadlineHeight = (chainHeight || 2_000_000) + 500;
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
        setLastTxHash(res.txHash);
        setStatusMsg(`Salted email commitment (${hashHex.slice(0, 14)}...) armed on-chain. Raw email is never stored.`);
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "SetGuardianHash", args);
        setLastTxHash(hash);
        setStatusMsg("Submitted SetGuardianHash via Adena!");
        onRefreshChain();
      } else {
        setStatusMsg(
          `Signed SetGuardianHash with commitment ${hashHex.slice(0, 16)}… (email stays private off-chain).`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleInitiateRecovery = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!rawEML.trim()) {
      setErrorMsg("Drop a raw .eml file or load the sample DKIM email first.");
      return;
    }
    setBusy(true);
    try {
      setStatusMsg("Creating fresh replacement Passkey for recovery…");
      const newRec = activeKey?.mode === "hardware"
        ? await createHardwarePasskey(targetAccountId, "Recovered Passkey")
        : await createSoftwareP256Passkey(targetAccountId, "Recovered Passkey");
      newRec.keyId = "k-rec";
      onPasskeyCreated(newRec);

      const args = [
        targetAccountId,
        rawEML,
        newRec.credIdHex,
        newRec.pubXHex,
        newRec.pubYHex,
        newRec.rpIdHashHex,
        newRec.origin,
        "Recovered Passkey",
      ];
      setGnokeyCmd(
        buildGnokeyCallCmd(network, PACKAGES.signet, "InitiateDKIMRecovery", args, 120_000_000, "150000ugnot")
      );

      if (relayer?.online) {
        setStatusMsg("Verifying RFC 6376 RSA-2048 DKIM signature on-chain via crypto/modexp…");
        const res = await relayRecover({
          network: network.key,
          func: "InitiateDKIMRecovery",
          args,
        });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash);
        setStatusMsg("On-chain RSA-2048 DKIM proof accepted! Recovery timelock started.");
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
        setStatusMsg("Submitted InitiateDKIMRecovery via Adena!");
        onRefreshChain();
      } else {
        setStatusMsg(
          "Parsed RFC 6376 DKIM email & generated replacement P-256 key. Use relayer or gnokey CLI below to submit."
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVetoRecovery = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!activeKey) {
      setErrorMsg("Need an active original Passkey on this device to veto recovery.");
      return;
    }
    setBusy(true);
    try {
      const nonce = account?.nonce ?? 0;
      const deadlineHeight = (chainHeight || 2_000_000) + 500;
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
        setLastTxHash(res.txHash);
        setStatusMsg("Pending DKIM recovery immediately vetoed by original hardware Passkey!");
        onRefreshChain();
      } else {
        setStatusMsg("Signed CancelRecovery Passkey veto assertion. Copy gnokey CLI below.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const onFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRawEML(String(reader.result || ""));
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[24px] font-medium tracking-[-0.02em] text-[#0a0a0a]">
          DKIM Email Recovery Studio
        </h1>
        <p className="text-[14px] text-[#5c6470] mt-0.5">
          Lost your phone? Drop a DKIM-signed <span className="font-mono-code">.eml</span> from
          Gmail, Proton, Fastmail, or Outlook. Gno <span className="font-mono-code">v1.8.1</span>{" "}
          verifies the RSA-2048 signature on-chain via{" "}
          <span className="font-mono-code">crypto/modexp</span> (~1.02M RSA gas) with timelock &amp;
          instant Passkey veto.
        </p>
      </div>

      {/* Two-Column Settings Pattern (tasteskill v2 settings layout) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Step 1: Arm Salted Email Guardian */}
        <form
          onSubmit={handleSetGuardian}
          className="lg:col-span-5 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4"
        >
          <div className="border-b border-[#edf0f4] pb-3">
            <h2 className="text-[16px] font-medium text-[#0a0a0a]">
              1. Arm privacy-preserving guardian
            </h2>
            <p className="text-[12px] text-[#5c6470]">
              Only <code className="font-mono-code">sha256(email | salt)</code> goes on-chain. Your
              address stays hidden until recovery.
            </p>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-[#0a0a0a]">Guardian email address</span>
            <input
              type="email"
              value={guardianEmail}
              onChange={(e) => setGuardianEmail(e.target.value)}
              className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 text-[13px]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Salt</span>
              <input
                type="text"
                value={guardianSalt}
                onChange={(e) => setGuardianSalt(e.target.value)}
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[12px]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[#0a0a0a]">Timelock (blocks)</span>
              <input
                type="text"
                inputMode="numeric"
                value={timelockBlocks}
                onChange={(e) => setTimelockBlocks(e.target.value)}
                className="w-full h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 font-mono-code text-[12px]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="pressable w-full h-[38px] rounded-[6px] bg-[#141414] text-white text-[13px] font-medium hover-primary disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <MailCheck className="w-4 h-4" />
            Authorize Guardian with Passkey
          </button>

          {account?.recovery?.pending && (
            <div className="rounded-[6px] border border-[#d97706] bg-[#fffbeb] p-3 space-y-2">
              <div className="text-[12px] font-medium text-[#92400e]">
                Recovery pending via {account.recovery.domain}/{account.recovery.selector} (unlocks
                block {account.recovery.unlockHeight})
              </div>
              <button
                type="button"
                onClick={handleVetoRecovery}
                disabled={busy}
                className="pressable w-full h-[34px] rounded-[6px] bg-[#c4242a] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Instant Passkey Veto (CancelRecovery)
              </button>
            </div>
          )}

          {/* Pre-seeded Live DNS DKIM Anchors */}
          <div className="pt-3 border-t border-[#edf0f4] space-y-2">
            <div className="text-[12px] font-medium text-[#0a0a0a]">
              Pre-seeded on-chain RSA-2048 DNS anchors
            </div>
            <div className="divide-y divide-[#edf0f4] text-[12px]">
              {PRE_SEEDED_ANCHORS.map((a) => (
                <div key={`${a.domain}/${a.selector}`} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono-code text-[#0a0a0a]">
                    {a.domain} <span className="text-[#5c6470]">({a.selector})</span>
                  </span>
                  <span className="font-mono-code text-[11px] text-[#1d5fbf]">
                    {a.alg} · {a.bits}b
                  </span>
                </div>
              ))}
            </div>
          </div>
        </form>

        {/* Step 2: Drop .eml & Inspect RFC 6376 Tags */}
        <div className="lg:col-span-7 rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf0f4] pb-3">
            <div>
              <h2 className="text-[16px] font-medium text-[#0a0a0a]">
                2. Verify raw <span className="font-mono-code">.eml</span> via{" "}
                <span className="font-mono-code">p/dkim</span>
              </h2>
              <p className="text-[12px] text-[#5c6470]">
                Inspect every RFC 6376 tag before submitting to on-chain{" "}
                <span className="font-mono-code">InitiateDKIMRecovery</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRawEML(SAMPLE_DKIM_EML)}
                className="pressable h-[32px] rounded-[6px] bg-[#e8ecf1] px-2.5 text-[12px] font-medium text-[#0a0a0a] hover-surface inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                Load verified sample .eml
              </button>
              <label className="pressable h-[32px] rounded-[6px] border border-[#cdd4dd] bg-white px-2.5 text-[12px] font-medium text-[#0a0a0a] hover-surface inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload .eml
                <input
                  type="file"
                  accept=".eml,message/rfc822,text/plain"
                  className="hidden"
                  onChange={(e) => onFileUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-[12px] font-medium text-[#0a0a0a]">Account ID to recover</span>
              <input
                type="text"
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                className="w-full h-[36px] rounded-[6px] border border-[#cdd4dd] px-3 font-mono-code text-[12px]"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[12px] font-medium text-[#0a0a0a]">Required signed Subject format</span>
              <div className="h-[36px] rounded-[6px] border border-[#edf0f4] bg-[#f8f9fb] px-3 flex items-center font-mono-code text-[11px] text-[#5c6470] truncate">
                SIGNET-RECOVER {targetAccountId || "<id>"} &lt;newPubX[:16]&gt;
              </div>
            </div>
          </div>

          <textarea
            rows={5}
            value={rawEML}
            onChange={(e) => setRawEML(e.target.value)}
            placeholder="Paste raw RFC 5322 email source (Gmail -> Show original -> Copy to clipboard) or click 'Load verified sample .eml'…"
            className="w-full rounded-[6px] border border-[#cdd4dd] bg-[#f8f9fb] p-3 font-mono-code text-[11.5px] leading-relaxed text-[#0a0a0a] focus:outline-none focus:border-[#141414]"
          />

          {/* Live Parsed RFC 6376 DKIM Tag Inspector */}
          {parsedDkim && (
            <div className="rounded-[6px] border border-[#dfe4ea] bg-[#f8f9fb] p-3.5 space-y-2 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#0a0a0a]">Parsed RFC 6376 DKIM-Signature</span>
                <span className="px-2 py-0.5 rounded-[4px] bg-[#e9f1fc] text-[#1d5fbf] font-mono-code text-[11px]">
                  {parsedDkim.algorithm} · {parsedDkim.canonicalization}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 font-mono-code text-[11.5px]">
                <div>
                  <span className="text-[#5c6470]">d=</span> {parsedDkim.domain}
                </div>
                <div>
                  <span className="text-[#5c6470]">s=</span> {parsedDkim.selector}
                </div>
                <div className="sm:col-span-2 truncate">
                  <span className="text-[#5c6470]">From:</span> {parsedDkim.fromEmail}
                </div>
                <div className="sm:col-span-2 truncate">
                  <span className="text-[#5c6470]">Subject:</span> {parsedDkim.subject}
                </div>
                <div className="sm:col-span-2 truncate">
                  <span className="text-[#5c6470]">bh=</span> {parsedDkim.bodyHash}
                </div>
                <div className="sm:col-span-2 truncate">
                  <span className="text-[#5c6470]">h=</span> {parsedDkim.signedHeaders.join(":")}
                </div>
              </div>
              {parsedDkim.warnings.map((w) => (
                <div key={w} className="text-[#92400e] text-[11.5px]">
                  Warning: {w}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !rawEML.trim()}
              onClick={handleInitiateRecovery}
              className="pressable flex-1 h-[38px] rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-white hover-primary disabled:opacity-40"
            >
              {busy ? "Verifying DKIM on-chain…" : "Initiate RSA-2048 DKIM Recovery"}
            </button>
            <button
              type="button"
              disabled={busy || !activeKey}
              onClick={handleVetoRecovery}
              className="pressable h-[38px] rounded-[6px] border border-[#cdd4dd] bg-white px-4 text-[13px] font-medium text-[#0a0a0a] hover-surface disabled:opacity-40"
            >
              Demo Passkey Veto
            </button>
          </div>

          {statusMsg && (
            <div className="rounded-[6px] bg-[#e9f1fc] px-3 py-2 text-[13px] text-[#1d5fbf] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-[6px] border border-[#f5c2c4] bg-[#ffedea] px-3 py-2 text-[13px] text-[#831c1e] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>

      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={targetAccountId}
        pkgPath={PACKAGES.signet}
      />
    </div>
  );
};
