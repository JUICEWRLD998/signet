import type { IncomingMessage, ServerResponse } from "node:http";
import { broadcastSignetCall, checkRateLimit, normalizeNetwork } from "../_lib/relayer.js";

const ALLOWED_FUNCS = new Set([
  "ExecuteSendWithPasskey",
  "ExecuteMultiSig",
  "ExecuteAction",
  "AddPasskey",
  "RevokePasskey",
  "UpdatePolicy",
  "UpdatePolicyMultiSig",
  "SetGuardianHash",
  "CancelRecovery",
]);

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
  if (!checkRateLimit(getClientIp(req), 12)) {
    res.statusCode = 429;
    res.end(JSON.stringify({ ok: false, error: "Rate limit exceeded" }));
    return;
  }

  try {
    const body = await readBody(req);
    const network = normalizeNetwork(body.network);
    const func = String(body.func || "");
    if (!ALLOWED_FUNCS.has(func)) {
      throw new Error(`Unsupported Signet function: ${func}`);
    }
    const rawArgs = Array.isArray(body.args) ? body.args.map((a) => String(a)) : [];

    // Multi-sig verifies 2+ P-256 assertions; AddPasskey verifies 1 + precomputes 1 comb
    const gasWanted =
      func === "ExecuteMultiSig" || func === "UpdatePolicyMultiSig" || func === "AddPasskey"
        ? 1_100_000_000
        : 650_000_000;
    const gasFeeUgnot =
      func === "ExecuteMultiSig" || func === "UpdatePolicyMultiSig" || func === "AddPasskey"
        ? 1_150_000
        : 700_000;

    const out = await broadcastSignetCall({
      network,
      func,
      args: rawArgs,
      gasWanted,
      gasFeeUgnot,
      memo: `Signet ${func}`,
    });
    res.statusCode = 200;
    res.end(JSON.stringify(out));
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  }
}
