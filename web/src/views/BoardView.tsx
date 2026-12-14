import React, { useState } from "react";
import { Coins, ExternalLink, Fingerprint, RefreshCw, ShieldAlert } from "lucide-react";
import { NetworkConfig, PACKAGES, formatUgnot, gnowebUrl } from "../lib/config";
import {
  LocalPasskeyRecord,
  SignedAssertionBundle,
  buildSignetChallenge,
  signChallengeWithPasskey,
} from "../lib/webauthn";
import { BoardState, OnChainAccount, buildGnokeyCallCmd, executeWithAdena } from "../lib/gnoRpc";
import { RelayerStatus, relayExecute } from "../lib/relayerClient";
import { AssertionInspector } from "../components/AssertionInspector";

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
  const [noteBody, setNoteBody] = useState("");
  const [tipUgnot] = useState(100_000); // 0.1 GNOT 1-tap micro-tip
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastAssertion, setLastAssertion] = useState<SignedAssertionBundle | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | undefined>();
  const [gnokeyCmd, setGnokeyCmd] = useState<string | undefined>();

  const activeKey = localKeys[0] || null;

  const executeBoardAction = async (action: "POST" | "TIP", payload: string, amountUgnot: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLastTxHash(undefined);
    if (!activeKey) {
      setErrorMsg("Create a Passkey vault in TouchID Sandbox first to post or tip.");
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
        actionType: `ACTION:${action}`,
        target: "signetboard",
        amountUgnot,
        payload,
        maxRelayerFee: 0,
        deadlineHeight,
      });

      setStatusMsg(
        action === "POST"
          ? "TouchID prompt: signing hardware-attested post for r/signetboard…"
          : `TouchID prompt: signing 0.1 GNOT native tip for note #${payload.split("|")[0]}…`
      );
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
        const res = await relayExecute({ network: network.key, func: "ExecuteAction", args });
        if (!res.ok) throw new Error(res.error);
        setLastTxHash(res.txHash);
        setStatusMsg(
          action === "POST"
            ? "Hardware-attested post live on r/signetboard!"
            : "0.1 GNOT tip settled directly to the author's cur.Sub() address!"
        );
        if (action === "POST") setNoteBody("");
        onRefreshChain();
      } else if (adenaAddr) {
        const hash = await executeWithAdena(adenaAddr, PACKAGES.signet, "ExecuteAction", args);
        setLastTxHash(hash);
        setStatusMsg(`Submitted cross-realm ${action} via Adena!`);
        onRefreshChain();
      } else {
        setStatusMsg(
          `Signed valid cross-realm ExecuteAction("${action}"). Copy the gnokey CLI below or activate the Vercel relayer to broadcast.`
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-medium tracking-[-0.02em] text-[#0a0a0a]">
            SignetBoard: Cross-Realm Guild Wall
          </h1>
          <p className="text-[14px] text-[#5c6470] mt-0.5">
            A separate Gno.land realm importing <span className="font-mono-code">r/signet</span>.
            Every post &amp; 1-tap TouchID tip arrives from an isolated{" "}
            <span className="font-mono-code">cross(cur.Sub(id))</span> identity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshChain}
            className="pressable inline-flex items-center gap-1.5 rounded-[6px] border border-[#cdd4dd] bg-white px-3 h-[36px] text-[13px] font-medium text-[#0a0a0a] hover-surface"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#5c6470]" />
            Refresh wall
          </button>
          <a
            href={gnowebUrl(network, PACKAGES.signetboard)}
            target="_blank"
            rel="noreferrer"
            className="pressable inline-flex items-center gap-1.5 rounded-[6px] border border-[#cdd4dd] bg-white px-3 h-[36px] text-[13px] font-medium text-[#0a0a0a] hover-surface"
          >
            Open in gnoweb
            <ExternalLink className="w-3.5 h-3.5 text-[#5c6470]" />
          </a>
        </div>
      </div>

      {/* Composer Card */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (noteBody.trim()) executeBoardAction("POST", noteBody.trim(), 0);
        }}
        className="rounded-[8px] border border-[#dfe4ea] bg-white p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <label htmlFor="board-note" className="text-[14px] font-medium text-[#0a0a0a]">
            Post a hardware-attested note
          </label>
          <span className="font-mono-code text-[12px] text-[#5c6470]">
            {noteBody.length}/280 · ActionTarget: {board?.registered ? "Connected" : "Awaiting init"}
          </span>
        </div>

        <textarea
          id="board-note"
          rows={2}
          maxLength={280}
          value={noteBody}
          onChange={(e) => setNoteBody(e.target.value)}
          placeholder="Signed directly from TouchID / FaceID with zero browser wallet extension…"
          className="w-full rounded-[6px] border border-[#cdd4dd] bg-white p-3 text-[14px] text-[#0a0a0a] focus:outline-none focus:border-[#141414] resize-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] text-[#5c6470]">
            Author identity:{" "}
            <code className="font-mono-code text-[#0a0a0a]">
              {activeAccountId ? `r/signet#${activeAccountId}` : "Create vault in Sandbox"}
            </code>
          </span>
          <button
            type="submit"
            disabled={busy || !noteBody.trim()}
            className="pressable h-[36px] rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-white hover-primary disabled:opacity-40 inline-flex items-center gap-2"
          >
            <Fingerprint className="w-4 h-4" />
            {busy ? "Signing…" : "Sign & Post with TouchID"}
          </button>
        </div>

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

      {/* Live On-Chain Feed */}
      <div className="rounded-[8px] border border-[#dfe4ea] bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-[#edf0f4] flex items-center justify-between text-[13px]">
          <span className="font-medium text-[#0a0a0a]">
            On-chain Guild Wall ({board ? board.totalNotes : 0} notes)
          </span>
          <span className="font-mono-code tabular-nums text-[12px] text-[#5c6470]">
            Total TouchID tips: {board ? formatUgnot(board.totalTipsUgnot) : "0.0000"} GNOT
          </span>
        </div>

        {!board || board.notes.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#5c6470]">
            No notes posted on {network.label} yet. Tap{" "}
            <strong className="font-medium text-[#0a0a0a]">Sign &amp; Post with TouchID</strong>{" "}
            above to write the first hardware-attested entry.
          </div>
        ) : (
          <div className="divide-y divide-[#edf0f4]">
            {board.notes.map((n) => (
              <div key={n.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover-row">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-mono-code font-medium text-[#0a0a0a]">#{n.id}</span>
                    {n.hardwareAttested ? (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#e9f1fc] text-[#1d5fbf] font-mono-code text-[11px] font-medium">
                        P-256 Passkey · {n.accountId}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#e8ecf1] text-[#353c46] font-mono-code text-[11px]">
                        EOA Direct
                      </span>
                    )}
                    <span className="font-mono-code text-[#5c6470] truncate">
                      {n.author}
                    </span>
                    <span className="font-mono-code text-[#5c6470]">· blk {n.height}</span>
                  </div>
                  <p className="text-[14px] text-[#0a0a0a] break-words">{n.body}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono-code text-[13px] font-medium tabular-nums text-[#0a0a0a]">
                      {formatUgnot(n.tipsUgnot)} GNOT
                    </div>
                    <div className="text-[11px] text-[#5c6470]">{n.tipCount} tips</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeBoardAction("TIP", `${n.id}|${tipUgnot}`, tipUgnot)}
                    className="pressable h-[34px] rounded-[6px] border border-[#cdd4dd] bg-white px-3 text-[12px] font-medium text-[#0a0a0a] hover-surface inline-flex items-center gap-1.5"
                  >
                    <Coins className="w-3.5 h-3.5 text-[#1d5fbf]" />
                    Tip 0.1 GNOT
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AssertionInspector
        assertion={lastAssertion}
        txHash={lastTxHash}
        gnokeyCommand={gnokeyCmd}
        network={network}
        accountId={activeAccountId}
        pkgPath={PACKAGES.signet}
      />
    </div>
  );
};
