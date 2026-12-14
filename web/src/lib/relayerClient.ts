import { NetworkKey } from "./config";

export interface RelayerStatus {
  online: boolean;
  network: NetworkKey;
  chainId: string;
  relayerAddress: string;
  relayerBalanceUgnot: number;
  dailyBudgetUgnot: number;
  dailySpentUgnot: number;
  remainingDailyBudgetUgnot: number;
  maxGasPerTx: number;
  note?: string;
}

export interface RelayResult {
  ok: boolean;
  txHash?: string;
  height?: number;
  gasUsed?: number;
  gasWanted?: number;
  resultData?: string;
  error?: string;
}

export async function fetchRelayerStatus(network: NetworkKey): Promise<RelayerStatus> {
  try {
    const res = await fetch(`/api/status?network=${network}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as RelayerStatus;
  } catch {
    return {
      online: false,
      network,
      chainId: network === "mainnet" ? "gnoland-1" : "onyx-1",
      relayerAddress: "",
      relayerBalanceUgnot: 0,
      dailyBudgetUgnot: 10_000_000,
      dailySpentUgnot: 0,
      remainingDailyBudgetUgnot: 0,
      maxGasPerTx: 750_000_000,
      note: "Local dev mode: deploy to Vercel with RELAYER_MNEMONIC or use Adena / gnokey escape hatch.",
    };
  }
}

async function postRelay(endpoint: string, body: Record<string, unknown>): Promise<RelayResult> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as RelayResult;
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: data.error || `Relayer returned HTTP ${res.status}`,
    };
  }
  return data;
}

export function relayCreateAccount(payload: {
  network: NetworkKey;
  accountId: string;
  credIdHex: string;
  pubXHex: string;
  pubYHex: string;
  rpIdHashHex: string;
  origin: string;
  label: string;
  requireUV: boolean;
  perTxCapUgnot: number;
  windowCapUgnot: number;
  claimGrant: boolean;
}): Promise<RelayResult> {
  return postRelay("/api/relay/create", payload);
}

export function relayExecute(payload: {
  network: NetworkKey;
  func:
    | "ExecuteSendWithPasskey"
    | "ExecuteAction"
    | "AddPasskey"
    | "RevokePasskey"
    | "UpdatePolicy"
    | "SetGuardianHash"
    | "CancelRecovery";
  args: string[];
}): Promise<RelayResult> {
  return postRelay("/api/relay/execute", payload);
}

export function relayRecover(payload: {
  network: NetworkKey;
  func: "InitiateDKIMRecovery" | "FinalizeRecovery";
  args: string[];
}): Promise<RelayResult> {
  return postRelay("/api/relay/recover", payload);
}
