import { NetworkKey } from "./config";
import { LocalPasskeyRecord } from "./webauthn";

const STORAGE_KEY = "signet_passkeys_v1";

type KeyStore = Record<string, LocalPasskeyRecord[]>; // key = `${network}:${accountId}`

function readAll(): KeyStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as KeyStore;
  } catch {
    return {};
  }
}

function writeAll(store: KeyStore) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function saveLocalPasskey(network: NetworkKey, rec: LocalPasskeyRecord) {
  const store = readAll();
  const k = `${network}:${rec.accountId}`;
  const list = store[k] || [];
  const idx = list.findIndex((x) => x.credIdHex === rec.credIdHex);
  if (idx >= 0) {
    list[idx] = rec;
  } else {
    list.push(rec);
  }
  store[k] = list;
  writeAll(store);
}

export function getLocalPasskeys(network: NetworkKey, accountId: string): LocalPasskeyRecord[] {
  return readAll()[`${network}:${accountId}`] || [];
}

export function listSavedAccountIds(network: NetworkKey): string[] {
  const prefix = `${network}:`;
  return Object.keys(readAll())
    .filter((k) => k.startsWith(prefix))
    .map((k) => k.slice(prefix.length));
}
