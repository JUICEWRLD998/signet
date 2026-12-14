import type { IncomingMessage, ServerResponse } from "node:http";
import { getRelayerContext, normalizeNetwork } from "./_lib/relayer.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  try {
    const url = new URL(req.url || "/api/status", "http://localhost");
    const network = normalizeNetwork(url.searchParams.get("network"));
    const ctx = await getRelayerContext(network);
    if (!ctx.configured) {
      res.statusCode = 200;
      res.end(
        JSON.stringify({
          online: false,
          network: ctx.network,
          chainId: ctx.chainId,
          relayerAddress: "",
          relayerBalanceUgnot: 0,
          dailyBudgetUgnot: ctx.dailyBudgetUgnot,
          dailySpentUgnot: ctx.dailySpentUgnot,
          remainingDailyBudgetUgnot: ctx.remainingDailyBudgetUgnot,
          maxGasPerTx: ctx.maxGasPerTx,
          note: "Set RELAYER_MNEMONIC in Vercel environment to activate gasless relaying.",
        })
      );
      return;
    }

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        online: true,
        network: ctx.network,
        chainId: ctx.chainId,
        relayerAddress: ctx.address,
        relayerBalanceUgnot: ctx.balanceUgnot,
        dailyBudgetUgnot: ctx.dailyBudgetUgnot,
        dailySpentUgnot: ctx.dailySpentUgnot,
        remainingDailyBudgetUgnot: ctx.remainingDailyBudgetUgnot,
        maxGasPerTx: ctx.maxGasPerTx,
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ online: false, error: err instanceof Error ? err.message : String(err) }));
  }
}
