import React, { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  MessageSquarePlus,
  ShieldAlert,
} from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot, gnowebUrl } from "../lib/config";
import { BoardState, OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute } from "../lib/relayerClient";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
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
  Textarea,
} from "../components/ui/primitives";

interface BoardViewProps {
  network: NetworkConfig;
  chainHeight: number;
  relayer: RelayerStatus | null;
  board: BoardState | null;
  activeAccountId: string;
  account: OnChainAccount | null;
  localKeys: LocalPasskeyRecord[];
  adenaAddr: string | null;
  onRefreshChain: () => void;
}

export const BoardView: React.FC<BoardViewProps> = ({
  network,
  chainHeight,
  relayer,
  board,
  activeAccountId,
  account,
  localKeys,
  adenaAddr,
  onRefreshChain,
}) => {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [lastGasUsed, setLastGasUsed] = useState<number | null>(null);
  const [lastHeight, setLastHeight] = useState<number | null>(null);
  const [gnokeyCmd, setGnokeyCmd] = useState<string | null>(null);

  const notes = board?.notes ?? [];
  const deadlineHeight = chainHeight > 0 ? chainHeight + 250 : 9_999_999;

  const runBoardAction = async (action: "POST" | "TIP", payload: string, amountUgnot: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(null);
    setBusy(true);
    try {
      if (!activeAccountId || localKeys.length === 0) {
        throw new Error("Create or select a Passkey vault on the Overview tab first.");
      }
      const activeKey = localKeys[0];
      const nonce = account?.nonce ?? 0;

      const challenge = await buildSignetChallenge({
        chainId: network.chainId,
        accountId: activeKey.accountId,
        nonce,
        actionType: `ACTION:${action}`,
        target: "signetboard",
        amountUgnot,
        payload,
        maxRelayerFee: 0,
        deadlineHeight,
      });

      const signed = await signChallengeWithPasskey(activeKey, challenge, nonce + 1);
      setLastAssertion(signed);

      const args = [
        activeKey.accountId,
        activeKey.keyId || "k1",
        "signetboard",
        action,
        payload,
        String(amountUgnot),
        signed.authDataHex,
        signed.clientDataJSON,
        signed.sigHex,
        "0",
        "0",
        String(deadlineHeight),
      ];
      setGnokeyCmd(buildGnokeyCallCmd(network, PACKAGES.signet, "ExecuteAction", args));

      if (relayer?.online) {
        const res = await relayExecute({
          network: network.key,
          func: "ExecuteAction",
          args,
        });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash ?? null);
        setLastGasUsed(res.gasUsed ?? null);
        setLastHeight(res.height ?? null);
        setStatusMsg(
          action === "POST"
            ? "Message published to r/signetboard via cross(cur.Sub(id))."
            : `Tipped ${formatUgnot(amountUgnot)} GNOT on post #${payload}.`
        );
        toast.success(action === "POST" ? "Posted to SignetBoard" : `Tipped post #${payload}`);
        if (action === "POST") setBody("");
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "ExecuteAction", args);
        setLastTxHash(hash);
        setStatusMsg(`Submitted ${action} via Adena (${hash.slice(0, 14)}…).`);
        toast.success(`Submitted ${action} via Adena`);
        onRefreshChain();
      } else {
        setStatusMsg(
          `Signed cross-realm ${action} for r/signetboard with canonical low-S P-256. Copy gnokey command below or configure Vercel relayer.`
        );
        toast.success(`Signed ${action} with TouchID`);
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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-foreground">
            SignetBoard Guild Wall
          </h1>
          <p className="text-[14px] text-muted-foreground mt-1">
            Cross-realm showcase powered by{" "}
            <span className="font-mono-code text-foreground/85">cross(cur.Sub(id))</span>. Every
            post and GNOT tip authenticates under your vault&apos;s isolated sub-realm identity.
          </p>
        </div>

        <a
          href={gnowebUrl(network, PACKAGES.signetboard)}
          target="_blank"
          rel="noreferrer"
          className="pressable inline-flex items-center gap-1.5 rounded-[8px] border border-white/10 bg-[#141419] px-3.5 h-[36px] text-[13px] font-medium text-foreground hover-surface"
        >
          View on gnoweb <ExternalLink className="h-3.5 w-3.5 text-primary" />
        </a>
      </div>

      {/* Composer */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Post to SignetBoard with TouchID</CardTitle>
            <CardDescription>
              Authoring as{" "}
              <span className="font-mono-code text-primary">
                {activeAccountId || "no vault selected"}
              </span>{" "}
              on <span className="font-mono-code text-foreground/80">r/signetboard</span>.
            </CardDescription>
          </div>
          <Badge variant={board?.registered ? "verified" : "gold"}>
            {board?.registered ? "Registered Target" : "Cross-Realm Action"}
          </Badge>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (body.trim()) runBoardAction("POST", body.trim(), 0);
            }}
            className="space-y-3.5"
          >
            <Textarea
              rows={3}
              maxLength={280}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a message signed directly from your hardware Secure Enclave…"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono-code text-[12px] text-muted-foreground">
                {body.length} / 280 chars
              </span>
              <Button type="submit" disabled={busy || !body.trim()}>
                <MessageSquarePlus className="h-4 w-4" />
                {busy ? "Signing…" : "Sign & Post with TouchID"}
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

      {/* Live On-Chain Feed */}
      <Card>
        <CardHeader>
          <CardTitle>On-Chain Posts ({notes.length})</CardTitle>
          <span className="font-mono-code text-[12px] text-muted-foreground">
            {network.chainId} · live ABCI query
          </span>
        </CardHeader>

        {notes.length === 0 ? (
          <CardContent className="py-10 text-center space-y-2">
            <div className="text-[14.5px] font-medium text-foreground">
              No guild posts on {network.label} yet
            </div>
            <p className="text-[13px] text-muted-foreground max-w-[46ch] mx-auto">
              Be the first to post a hardware-signed message to{" "}
              <span className="font-mono-code text-foreground/85">r/signetboard</span> using your
              Passkey vault above.
            </p>
          </CardContent>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {notes.map((p) => (
              <div
                key={p.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-mono-code font-medium text-primary">#{p.id}</span>
                    <span className="font-mono-code text-foreground/85">
                      {p.accountId || `${p.author.slice(0, 14)}…`}
                    </span>
                    <span className="text-muted-foreground font-mono-code">block {p.height}</span>
                    {p.tipsUgnot > 0 && (
                      <Badge variant="verified">+{formatUgnot(p.tipsUgnot)} GNOT tipped</Badge>
                    )}
                  </div>
                  <p className="text-[14.5px] text-foreground break-words leading-relaxed">
                    {p.body}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => runBoardAction("TIP", `${p.id}|100000`, 100_000)}
                  className="shrink-0"
                >
                  <Coins className="h-3.5 w-3.5 text-primary" />
                  Tip 0.1 GNOT
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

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
