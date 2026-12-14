import type { IncomingMessage, ServerResponse } from "node:http";
import { broadcastSignetCall, checkRateLimit, normalizeNetwork } from "../_lib/relayer.js";

const ALLOWED_RECOVERY = new Set(["InitiateDKIMRecovery", "FinalizeRecovery"]);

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
    res.end(JSON.stringify({ ok: false, error: "Rate limit exceeded" }));
    return;
  }

  try {
    const body = await readBody(req);
    const network = normalizeNetwork(body.network);
    const func = String(body.func || "");
    if (!ALLOWED_RECOVERY.has(func)) {
      throw new Error(`Unsupported recovery function: ${func}`);
    }
    const rawArgs = Array.isArray(body.args) ? body.args.map((a) => String(a)) : [];

    // InitiateDKIMRecovery runs RSA-2048 crypto/modexp (~35M gas); FinalizeRecovery precomputes P-256 comb (~442M gas)
    const gasWanted = func === "FinalizeRecovery" ? 650_000_000 : 120_000_000;
    const gasFeeUgnot = func === "FinalizeRecovery" ? 700_000 : 150_000;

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
