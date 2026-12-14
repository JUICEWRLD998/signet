import { NetworkConfig, PACKAGES } from "./config";

export interface ProtocolStats {
  version: string;
  paused: boolean;
  accounts: number;
  verifiedTxs: number;
  dkimAnchors: number;
  dkimRecoveries: number;
  dkimVetos: number;
  sponsorPoolUgnot: number;
  sponsorGrantUgnot: number;
  chainHeight: number;
}

export interface OnChainPasskey {
  keyId: string;
  credIdHex: string;
  pubXHex: string;
  pubYHex: string;
  origin: string;
  label: string;
  signCount: number;
  revoked: boolean;
}

export interface OnChainAccount {
  exists: boolean;
  id?: string;
  address?: string;
  balanceUgnot?: number;
  nonce?: number;
  txCount?: number;
  createdHeight?: number;
  grantClaimed?: boolean;
  policy?: {
    threshold: number;
    perTxCapUgnot: number;
    windowBlocks: number;
    windowCapUgnot: number;
    windowSpentUgnot: number;
    requireUV: boolean;
  };
  recovery?: {
    configured: boolean;
    guardianSalt: string;
    timelockBlocks: number;
    pending: boolean;
    unlockHeight: number;
    domain: string;
    selector: string;
  };
  keys?: OnChainPasskey[];
}

export interface BoardNote {
  id: number;
  author: string;
  accountId: string;
  hardwareAttested: boolean;
  body: string;
  height: number;
  tipsUgnot: number;
  tipCount: number;
}

export interface BoardState {
  registered: boolean;
  totalNotes: number;
  totalTipsUgnot: number;
  notes: BoardNote[];
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Unwraps Gno vm/qeval string return format: `("...json..." string)` -> raw string.
 */
function unwrapQEvalString(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^\((".*")\s+string\)$/s);
  if (!match) {
    throw new Error(`Unexpected qeval string format: ${trimmed.slice(0, 120)}`);
  }
  return JSON.parse(match[1]) as string;
}

export async function abciQuery(net: NetworkConfig, path: string, data = ""): Promise<string> {
  const res = await fetch(net.rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "abci_query",
      params: {
        path,
        data: data ? encodeBase64Utf8(data) : "",
      },
    }),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: {
      response?: {
        ResponseBase?: {
          Data?: string | null;
          Error?: unknown;
          Log?: string;
        };
      };
    };
    error?: { message?: string };
  };
  if (json.error) throw new Error(json.error.message || "RPC error");
  const base = json.result?.response?.ResponseBase;
  if (base?.Error) {
    throw new Error(base.Log || "ABCI query error");
  }
  if (!base?.Data) return "";
  return decodeBase64Utf8(base.Data);
}

export async function queryChainHeight(net: NetworkConfig): Promise<number> {
  const res = await fetch(`${net.rpcUrl}/status`);
  if (!res.ok) throw new Error(`Status HTTP ${res.status}`);
  const json = (await res.json()) as {
    result?: { sync_info?: { latest_block_height?: string } };
  };
  return Number(json.result?.sync_info?.latest_block_height || "0");
}

export async function queryProtocolStats(net: NetworkConfig): Promise<ProtocolStats> {
  const raw = await abciQuery(net, "vm/qeval", `${PACKAGES.signet}.GetProtocolStatsJSON()`);
  return JSON.parse(unwrapQEvalString(raw)) as ProtocolStats;
}

export async function queryAccount(net: NetworkConfig, accountId: string): Promise<OnChainAccount> {
  const safeId = accountId.replace(/[^a-z0-9_-]/g, "");
  const raw = await abciQuery(net, "vm/qeval", `${PACKAGES.signet}.GetAccountJSON("${safeId}")`);
  return JSON.parse(unwrapQEvalString(raw)) as OnChainAccount;
}

export async function queryBoardNotes(net: NetworkConfig): Promise<BoardState> {
  const raw = await abciQuery(net, "vm/qeval", `${PACKAGES.signetboard}.GetNotesJSON()`);
  return JSON.parse(unwrapQEvalString(raw)) as BoardState;
}

export async function querySignetRender(net: NetworkConfig, subpath = ""): Promise<string> {
  return abciQuery(net, "vm/qrender", `${PACKAGES.signet}:${subpath}`);
}

export function buildGnokeyCallCmd(
  net: NetworkConfig,
  pkgPath: string,
  funcName: string,
  args: string[],
  gasWanted = 650_000_000,
  gasFee = "700000ugnot"
): string {
  const argFlags = args.map((a) => `-args ${JSON.stringify(a)}`).join(" \\\n  ");
  return `gnokey maketx call \\\n  -pkgpath "${pkgPath}" \\\n  -func "${funcName}" \\\n  ${argFlags} \\\n  -gas-wanted ${gasWanted} \\\n  -gas-fee "${gasFee}" \\\n  -chainid "${net.chainId}" \\\n  -remote "${net.rpcUrl}:443" \\\n  -broadcast \\\n  <your-key-name>`;
}

// Optional Adena wallet direct execution escape hatch (zero relayer dependency)
declare global {
  interface Window {
    adena?: {
      AddEstablish: (name: string) => Promise<{ status: string }>;
      GetAccount: () => Promise<{ status: string; data?: { address?: string } }>;
      DoContract: (params: {
        messages: Array<{
          type: string;
          value: {
            caller: string;
            send: string;
            pkg_path: string;
            func: string;
            args: string[];
          };
        }>;
        gasFee: number;
        gasWanted: number;
        memo?: string;
      }) => Promise<{ status: string; data?: { hash?: string }; message?: string }>;
    };
  }
}

export async function connectAdena(): Promise<string> {
  if (!window.adena) {
    throw new Error("Adena browser extension not detected. You don't need Adena for Signet; use TouchID and the Gasless Relayer instead.");
  }
  await window.adena.AddEstablish("Signet");
  const acct = await window.adena.GetAccount();
  if (!acct?.data?.address) throw new Error("Could not read Adena account address");
  return acct.data.address;
}

export async function executeWithAdena(
  caller: string,
  pkgPath: string,
  funcName: string,
  args: string[],
  send = "",
  gasWanted = 650_000_000,
  gasFee = 700_000
): Promise<string> {
  if (!window.adena) throw new Error("Adena extension not installed");
  const res = await window.adena.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: { caller, send, pkg_path: pkgPath, func: funcName, args },
      },
    ],
    gasFee,
    gasWanted,
    memo: "Signet direct Adena escape hatch",
  });
  if (res.status !== "success") {
    throw new Error(res.message || "Adena transaction rejected");
  }
  return res.data?.hash || "submitted";
}
