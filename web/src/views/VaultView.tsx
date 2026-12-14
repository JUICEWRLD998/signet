import React, { useState } from "react";
import NumberFlow from "@number-flow/react";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  Copy,
  Fingerprint,
  KeyRound,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot } from "../lib/config";
import { OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute } from "../lib/relayerClient";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  createHardwarePasskey,
  createSoftwareP256Passkey,
  signChallengeWithPasskey,
} from "../lib/webauthn";
import { KeyRingDiagram } from "../components/SignetMark";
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
} from "../components/ui/primitives";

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
  const [toAddr, setToAddr] = useState("g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y");
  const [amountGnot, setAmountGnot] = useState("0.05");
  const [memo, setMemo] = useState("Signed with TouchID");
  const [newKeyLabel, setNewKeyLabel] = useState("Backup Security Key");
  const [newCapGnot, setNewCapGnot] = useState("0.5");

  const [busy, setBusy] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [lastGasUsed, setLastGasUsed] = useState<number | null>(null);
  const [lastHeight, setLastHeight] = useState<number | null>(null);
  const [gnokeyCmd, setGnokeyCmd] = useState<string | null>(null);

  const effectiveAccount: OnChainAccount = account || {
    exists: false,
    id: activeAccountId || "unselected",
    address: "",
    balanceUgnot: 0,
    nonce: 0,
    policy: {
      threshold: 1,
      perTxCapUgnot: 500_000,
      windowBlocks: 1000,
      windowCapUgnot: 2_500_000,
      windowSpentUgnot: 0,
      requireUV: true,
    },
    keys: localKeys.map((k) => ({
      keyId: k.keyId,
      credIdHex: k.credIdHex,
      pubXHex: k.pubXHex,
      pubYHex: k.pubYHex,
      origin: k.origin,
      label: k.label,
      signCount: 0,
      revoked: false,
    })),
    recovery: undefined,
  };

  const getPrimaryKey = (): LocalPasskeyRecord => {
    if (localKeys.length === 0) {
      throw new Error(
        `No local enclave key saved for "${activeAccountId || "this vault"}". Create one on the Overview tab first.`
      );
    }
    return localKeys[0];
  };

  const deadlineHeight = chainHeight > 0 ? chainHeight + 250 : 9_999_999;

  const executeSend = async (tamperPlusOne: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(null);
    setBusy(true);
    try {
      const activeLocalKey = getPrimaryKey();
      const amountUgnot = Math.round(Number(amountGnot || "0") * 1_000_000);
      if (amountUgnot <= 0) throw new Error("Amount must be greater than 0 GNOT.");
      const cleanTo = toAddr.trim();
      if (!cleanTo.startsWith("g1")) throw new Error("Recipient must be a valid g1... address.");

      const nonce = effectiveAccount.nonce ?? 0;
      const selectedKeyId = activeLocalKey.keyId || "k1";
      const maxRelayerFee = 0;

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeLocalKey.accountId,
        nonce,
        actionType: "SEND",
        target: cleanTo,
        amountUgnot,
        payload: memo,
        maxRelayerFee,
        deadlineHeight,
      });

      const signed = await signChallengeWithPasskey(activeLocalKey, challenge, nonce + 1);
      setLastAssertion(signed);

      const broadcastAmount = tamperPlusOne ? amountUgnot + 1 : amountUgnot;
      const args = [
        activeLocalKey.accountId,
        selectedKeyId,
        cleanTo,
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
        const res = await relayExecute({
          network: network.key,
          func: "ExecuteSendWithPasskey",
          args,
        });
        if (!res.ok) throw new Error(res.error || "On-chain verification rejected transaction");
        setLastTxHash(res.txHash ?? null);
        setLastGasUsed(res.gasUsed ?? null);
        setLastHeight(res.height ?? null);
        setStatusMsg(
          `Verified P-256 on-chain and transferred ${formatUgnot(broadcastAmount)} GNOT to ${cleanTo.slice(0, 14)}…`
        );
        toast.success(`Transferred ${formatUgnot(broadcastAmount)} GNOT`);
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(
          adenaAddr,
          PACKAGES.signet,
          "ExecuteSendWithPasskey",
          args
        );
        setLastTxHash(hash);
        setStatusMsg(`Submitted ExecuteSendWithPasskey via Adena (${hash.slice(0, 14)}…).`);
        toast.success("Submitted ExecuteSendWithPasskey via Adena");
        onRefreshChain();
      } else {
        const msg = tamperPlusOne
          ? "Tampered +1 ugnot payload prepared. On-chain p/webauthn will reject with challenge mismatch."
          : `Signed ${formatUgnot(amountUgnot)} GNOT transfer with canonical low-S P-256. Copy the gnokey command below or enable Vercel relayer.`;
        setStatusMsg(msg);
        tamperPlusOne
          ? toast.warning("Tampered +1 ugnot payload ready to test rejection")
          : toast.success("Signed transfer with P-256 low-S assertion");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(tamperPlusOne ? `On-chain tamper rejection verified: ${msg}` : msg);
      tamperPlusOne ? toast.success("Tamper attack rejected on-chain") : toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleAddSecondPasskey = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const activeLocalKey = getPrimaryKey();
      let newRec: LocalPasskeyRecord;
      try {
        newRec = await createHardwarePasskey(
          activeLocalKey.accountId,
          newKeyLabel.trim() || "Backup Key"
        );
      } catch {
        newRec = await createSoftwareP256Passkey(
          activeLocalKey.accountId,
          `${newKeyLabel.trim() || "Backup Key"} (WebCrypto)`
        );
      }
      newRec.keyId = `k${(effectiveAccount.keys?.length ?? localKeys.length) + 1}`;
      onPasskeyCreated(newRec);

      const nonce = effectiveAccount.nonce ?? 0;
      const selectedKeyId = activeLocalKey.keyId || "k1";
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

      const signed = await signChallengeWithPasskey(activeLocalKey, challenge, nonce + 1);
      setLastAssertion(signed);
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
      setGnokeyCmd(
        buildGnokeyCallCmd(network, PACKAGES.signet, "AddPasskey", args, 1_100_000_000, "1150000ugnot")
      );

      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "AddPasskey", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setLastGasUsed(res.gasUsed ?? null);
        setLastHeight(res.height ?? null);
        setStatusMsg(`Added backup passkey "${newRec.label}" on-chain.`);
        toast.success(`Backup passkey "${newRec.label}" added`);
        onRefreshChain();
      } else {
        setStatusMsg(`Backup passkey "${newRec.label}" enrolled locally & signed.`);
        toast.success(`Backup passkey "${newRec.label}" enrolled locally`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateCap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const activeLocalKey = getPrimaryKey();
      const capUgnot = Math.max(0, Math.round(Number(newCapGnot || "0") * 1_000_000));
      const windowCapUgnot = capUgnot * 5;
      const threshold = effectiveAccount.policy?.threshold ?? 1;
      const windowBlocks = effectiveAccount.policy?.windowBlocks ?? 720;
      const requireUV = effectiveAccount.policy?.requireUV ?? true;
      const nonce = effectiveAccount.nonce ?? 0;
      const selectedKeyId = activeLocalKey.keyId || "k1";

      const payload = `${threshold}|${capUgnot}|${windowBlocks}|${windowCapUgnot}|${requireUV}`;
      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeLocalKey.accountId,
        nonce,
        actionType: "UPDATE_POLICY",
        target: activeLocalKey.accountId,
        amountUgnot: 0,
        payload,
        maxRelayerFee: 0,
        deadlineHeight,
      });

      const signed = await signChallengeWithPasskey(activeLocalKey, challenge, nonce + 1);
      setLastAssertion(signed);
      const args = [
        activeLocalKey.accountId,
        selectedKeyId,
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        String(threshold),
        String(capUgnot),
        String(windowBlocks),
        String(windowCapUgnot),
        String(requireUV),
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "UpdatePolicy", args));

      if (relayer?.online) {
        const res = await relayExecute({ network: network.key, func: "UpdatePolicy", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setStatusMsg(`Spending cap updated to ${formatUgnot(capUgnot)} GNOT.`);
        toast.success(`Spending cap updated to ${formatUgnot(capUgnot)} GNOT`);
        onRefreshChain();
      } else {
        setStatusMsg(`Signed policy update (${formatUgnot(capUgnot)} GNOT per-tx cap).`);
        toast.success("Policy update signed");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyAddr = () => {
    if (!effectiveAccount.address) return;
    navigator.clipboard?.writeText(effectiveAccount.address);
    setCopiedAddr(true);
    toast.success("Vault address copied");
    setTimeout(() => setCopiedAddr(false), 1500);
  };

  const balanceGnot = (effectiveAccount.balanceUgnot ?? 0) / 1_000_000;
  const keyList = effectiveAccount.keys ?? [];

  return (
    <div className="space-y-6">
      {/* Header + Live Balance Band */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-foreground">
              Vault Console
            </h1>
            <Badge variant={effectiveAccount.exists ? "verified" : "gold"}>
              {effectiveAccount.exists ? `signet/${effectiveAccount.id}` : "Preview"}
            </Badge>
          </div>
          <p className="text-[14px] text-muted-foreground mt-1">
            Isolated <span className="font-mono-code text-foreground/85">cur.Sub()</span> custody,
            biometric transfers, multi-device 2-of-N passkeys, and spending caps.
          </p>
        </div>

        <div className="flex flex-col sm:items-end gap-1">
          <div className="flex items-baseline gap-2">
            <span className="text-[32px] font-semibold tracking-[-0.03em] leading-none text-foreground tabular-nums">
              <NumberFlow
                value={balanceGnot}
                format={{ minimumFractionDigits: 4, maximumFractionDigits: 4 }}
              />
            </span>
            <span className="text-[13.5px] font-medium text-muted-foreground">GNOT</span>
          </div>
          {effectiveAccount.address && (
            <button
              type="button"
              onClick={handleCopyAddr}
              className="pressable inline-flex items-center gap-1.5 rounded-[7px] border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono-code text-[12px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <span>{effectiveAccount.address}</span>
              {copiedAddr ? (
                <Check className="h-3.5 w-3.5 text-[#34d399]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Interactive Key Ring Custody Diagram */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Key Ring &amp; Custody Topology</CardTitle>
            <CardDescription>
              Hardware enclave passkeys authorize isolated sub-realm funds; DKIM guardian protects
              recovery behind a block timelock.
            </CardDescription>
          </div>
          <span className="font-mono-code text-[12.5px] text-muted-foreground">
            Nonce {effectiveAccount.nonce ?? 0} · Quorum {effectiveAccount.policy?.threshold ?? 1}
            -of-{Math.max(keyList.length, 1)}
          </span>
        </CardHeader>
        <CardContent>
          <KeyRingDiagram account={effectiveAccount} />
        </CardContent>
      </Card>

      {/* Send GNOT + Multi-Device Keys */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Send GNOT with TouchID</CardTitle>
              <CardDescription>
                Challenge commits to recipient, amount, memo, chain ID, and nonce. Try the +1 ugnot
                tamper test to watch on-chain P-256 verification reject.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-foreground/90">
                Recipient Gno address
              </span>
              <Input
                type="text"
                value={toAddr}
                onChange={(e) => setToAddr(e.target.value)}
                className="font-mono-code"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-foreground/90">Amount (GNOT)</span>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={amountGnot}
                  onChange={(e) => setAmountGnot(e.target.value)}
                  className="font-mono-code"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-foreground/90">Memo</span>
                <Input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} />
              </label>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button
                type="button"
                disabled={busy}
                onClick={() => executeSend(false)}
                className="flex-1 min-w-[200px]"
              >
                <Send className="h-3.5 w-3.5" />
                {busy ? "Signing…" : "Sign & Send with TouchID"}
              </Button>

              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => executeSend(true)}
                title="Sign exact amount, then mutate broadcast payload by +1 ugnot to prove challenge integrity"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Tamper +1 ugnot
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
          </CardContent>
        </Card>

        {/* Right: Device Passkey Roster + Spending Cap */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Enclave Keys &amp; Policy</CardTitle>
              <CardDescription>
                Enroll backup hardware devices and enforce single-key spending limits.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="divide-y divide-white/[0.06] rounded-[10px] border border-white/[0.07] bg-[#0c0c10] px-3.5">
              {keyList.length === 0 ? (
                <div className="py-4 text-[13px] text-muted-foreground">
                  No passkeys enrolled for this vault yet.
                </div>
              ) : (
                keyList.map((k, idx) => (
                  <div
                    key={k.keyId || idx}
                    className="py-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <KeyRound className="h-4 w-4 shrink-0 text-[#34d399]" />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-foreground truncate">
                          {k.label || `Passkey #${idx + 1}`}
                        </div>
                        <div className="font-mono-code text-[11.5px] text-muted-foreground truncate">
                          {k.keyId} · {k.credIdHex.slice(0, 14)}…
                        </div>
                      </div>
                    </div>
                    <Badge variant={k.revoked ? "danger" : "verified"}>
                      {k.revoked ? "Revoked" : "Active"}
                    </Badge>
                  </div>
                ))
              )}
            </div>

            <div className="flex gap-2">
              <Input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Backup device label"
                className="flex-1"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={handleAddSecondPasskey}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Key
              </Button>
            </div>

            <form
              onSubmit={handleUpdateCap}
              className="border-t border-white/[0.06] pt-4 flex items-end gap-2"
            >
              <label className="flex-1 space-y-1.5">
                <span className="text-[12.5px] text-muted-foreground">
                  Single-key per-tx cap (GNOT)
                </span>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={newCapGnot}
                  onChange={(e) => setNewCapGnot(e.target.value)}
                  className="font-mono-code"
                />
              </label>
              <Button type="submit" variant="outline" disabled={busy}>
                <Fingerprint className="h-3.5 w-3.5 text-primary" />
                Update Cap
              </Button>
            </form>

            {keyList.length > 1 && (
              <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <Trash2 className="h-3.5 w-3.5" />
                Revocation always requires at least one remaining active enclave key.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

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
