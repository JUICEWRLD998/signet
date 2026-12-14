import type { IncomingMessage, ServerResponse } from "node:http";
import { broadcastSignetCall, checkRateLimit, normalizeNetwork } from "../_lib/relayer.js";

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string") return fwd.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Content-Type", "application/json");
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
    return;
  }
  if (!checkRateLimit(getClientIp(req), 6)) {
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, error: "Rate limit exceeded (max 6 account creations/min)" }));
    return;
  }

  try {
    const body = await readBody(req);
    const network = normalizeNetwork(body.network);
    const args = [
      String(body.accountId || ""),
      String(body.credIdHex || ""),
      String(body.pubXHex || ""),
      String(body.pubYHex || ""),
      String(body.rpIdHashHex || ""),
      String(body.origin || ""),
      String(body.label || "Primary Passkey"),
      String(Boolean(body.requireUV)),
      String(Number(body.perTxCapUgnot || 0)),
      String(Number(body.windowCapUgnot || 0)),
      String(Boolean(body.claimGrant)),
    ];

    const out = await broadcastSignetCall({
      network,
      func: "CreateAccount",
      args,
      gasWanted: 650_000_000,
      gasFeeUgnot: 700_000,
      memo: `Signet CreateAccount (${body.accountId})`,
    });
    res.statusCode = 200;
    res.end(JSON.stringify(out));
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  }
}
