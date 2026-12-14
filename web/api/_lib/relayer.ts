import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { BroadcastTxCommitResult, TransactionEndpoint } from "@gnolang/tm2-js-client";

export type NetworkKey = "onyx" | "mainnet";

const DEPLOYER_ADDR = "g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y";
export const SIGNET_PKG = `gno.land/r/${DEPLOYER_ADDR}/signet`;

const RPC_BY_NET: Record<NetworkKey, { chainId: string; rpcUrl: string }> = {
  onyx: {
    chainId: "onyx-1",
    rpcUrl: process.env.ONYX_RPC_URL || "https://rpc.onyx.testnets.gno.land:443",
  },
  mainnet: {
    chainId: "gnoland-1",
    rpcUrl: process.env.MAINNET_RPC_URL || "https://rpc.gno.land:443",
  },
};

const DAILY_BUDGET_UGNOT = Number(process.env.RELAYER_DAILY_BUDGET_UGNOT || "10000000");
const MAX_GAS_PER_TX = Number(process.env.RELAYER_MAX_GAS || "750000000");

// Per-instance rate limiting & daily budget ledger (pairs cleanly with Vercel Edge/KV in prod)
let budgetDay = new Date().toISOString().slice(0, 10);
let dailySpentUgnot = 0;
const ipHits = new Map<string, number[]>();

function resetBudgetIfNewDay() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== budgetDay) {
    budgetDay = today;
    dailySpentUgnot = 0;
  }
}

export function checkRateLimit(ip: string, maxPerMin = 12): boolean {
  const now = Date.now();
  const prev = (ipHits.get(ip) || []).filter((t) => now - t < 60_000);
  if (prev.length >= maxPerMin) {
    ipHits.set(ip, prev);
    return false;
  }
  prev.push(now);
  ipHits.set(ip, prev);
  return true;
}

export function normalizeNetwork(v: unknown): NetworkKey {
  return v === "mainnet" ? "mainnet" : "onyx";
}

export async function getRelayerContext(network: NetworkKey) {
  resetBudgetIfNewDay();
  const mnemonic = (process.env.RELAYER_MNEMONIC || "").trim();
  const cfg = RPC_BY_NET[network];
  const provider = await GnoJSONRPCProvider.create(cfg.rpcUrl);

  if (!mnemonic) {
    return {
      configured: false as const,
      network,
      chainId: cfg.chainId,
      provider,
      dailyBudgetUgnot: DAILY_BUDGET_UGNOT,
      dailySpentUgnot,
      remainingDailyBudgetUgnot: Math.max(0, DAILY_BUDGET_UGNOT - dailySpentUgnot),
      maxGasPerTx: MAX_GAS_PER_TX,
    };
  }

  const wallet = await GnoWallet.fromMnemonic(mnemonic);
  wallet.connect(provider);
  const address = await wallet.getAddress();
  const balance = await provider.getBalance(address, "ugnot").catch(() => 0);

  return {
    configured: true as const,
    network,
    chainId: cfg.chainId,
    provider,
    wallet,
    address,
    balanceUgnot: balance,
    dailyBudgetUgnot: DAILY_BUDGET_UGNOT,
    dailySpentUgnot,
    remainingDailyBudgetUgnot: Math.max(0, DAILY_BUDGET_UGNOT - dailySpentUgnot),
    maxGasPerTx: MAX_GAS_PER_TX,
  };
}

export async function broadcastSignetCall(params: {
  network: NetworkKey;
  func: string;
  args: string[];
  gasWanted: number;
  gasFeeUgnot: number;
  memo?: string;
}) {
  const ctx = await getRelayerContext(params.network);
  if (!ctx.configured) {
    throw new Error(
      "Relayer key not configured on this host (set RELAYER_MNEMONIC in Vercel env vars, or use the Adena / gnokey direct escape hatch)."
    );
  }
  if (params.gasWanted > MAX_GAS_PER_TX) {
    throw new Error(`Requested gas ${params.gasWanted} exceeds relayer cap ${MAX_GAS_PER_TX}`);
  }
  if (dailySpentUgnot + params.gasFeeUgnot > DAILY_BUDGET_UGNOT) {
    throw new Error("Relayer daily gas budget reached. Use Adena or gnokey direct escape hatch.");
  }

  const maxDeposit = new Map<string, number>([["ugnot", 2_000_000]]);
  const res = (await ctx.wallet.callMethod(
    SIGNET_PKG,
    params.func,
    params.args,
    TransactionEndpoint.BROADCAST_TX_COMMIT,
    undefined,
    maxDeposit,
    {
      gas_wanted: BigInt(params.gasWanted),
      gas_fee: `${params.gasFeeUgnot}ugnot`,
    }
  )) as BroadcastTxCommitResult;

  const checkErr = res.check_tx?.ResponseBase?.Error;
  const deliverErr = res.deliver_tx?.ResponseBase?.Error;
  if (checkErr || deliverErr) {
    const log = res.deliver_tx?.ResponseBase?.Log || res.check_tx?.ResponseBase?.Log || "Transaction reverted on-chain";
    throw new Error(log);
  }

  dailySpentUgnot += params.gasFeeUgnot;

  return {
    ok: true,
    txHash: res.hash,
    height: Number(res.height || 0),
    gasUsed: Number(res.deliver_tx?.GasUsed || 0),
    gasWanted: Number(res.deliver_tx?.GasWanted || params.gasWanted),
    resultData: res.deliver_tx?.ResponseBase?.Data || "",
  };
}
