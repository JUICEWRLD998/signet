import { PACKAGES } from "./config";

// NIST P-256 curve order n and floor(n / 2) for canonical low-S anti-malleability
const P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const P256_HALF_N = P256_N >> 1n;

export interface LocalPasskeyRecord {
  accountId: string;
  keyId: string;
  credIdHex: string;
  pubXHex: string;
  pubYHex: string;
  rpId: string;
  rpIdHashHex: string;
  origin: string;
  label: string;
  mode: "hardware" | "webcrypto";
  // Only populated when mode === "webcrypto" (non-biometric VM fallback)
  softwareJwk?: JsonWebKey;
}

export interface SignedAssertionBundle {
  challengeHex: string;
  authDataHex: string;
  clientDataJSON: string;
  sigHex: string;
  rHex: string;
  sHex: string;
  wasHighSNormalized: boolean;
  flags: {
    up: boolean;
    uv: boolean;
    be: boolean;
    bs: boolean;
    raw: number;
  };
  signCount: number;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/i, "");
  if (clean.length % 2 !== 0) throw new Error("Invalid hex length");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function fromBase64Url(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (b64u.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Bytes(data: Uint8Array | string): Promise<Uint8Array> {
  const buf = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return new Uint8Array(digest);
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  return bytesToHex(await sha256Bytes(data));
}

/**
 * Exact client-side mirror of gno/r/signet/challenge.gno BuildChallenge().
 */
export async function buildSignetChallenge(params: {
  chainId: string;
  accountId: string;
  nonce: number;
  actionType: string;
  target: string;
  amountUgnot: number;
  payload: string;
  maxRelayerFee: number;
  deadlineHeight: number;
}): Promise<Uint8Array> {
  const payloadHashHex = await sha256Hex(params.payload);
  const canonical = [
    "SIGNET_V1",
    params.chainId,
    PACKAGES.signet,
    params.accountId,
    String(params.nonce),
    params.actionType,
    params.target,
    String(params.amountUgnot),
    payloadHashHex.toLowerCase(),
    String(params.maxRelayerFee),
    String(params.deadlineHeight),
  ].join("|");
  return sha256Bytes(canonical);
}

function bytesToBigInt(b: Uint8Array): bigint {
  return BigInt("0x" + (bytesToHex(b) || "0"));
}

function bigIntToBytes32(n: bigint): Uint8Array {
  return hexToBytes(n.toString(16).padStart(64, "0"));
}

function encodeDerInt(raw32: Uint8Array): Uint8Array {
  let start = 0;
  while (start < raw32.length - 1 && raw32[start] === 0) start++;
  const sliced = raw32.slice(start);
  const needsZero = (sliced[0] & 0x80) !== 0;
  const out = new Uint8Array(2 + sliced.length + (needsZero ? 1 : 0));
  out[0] = 0x02;
  out[1] = sliced.length + (needsZero ? 1 : 0);
  if (needsZero) {
    out[2] = 0x00;
    out.set(sliced, 3);
  } else {
    out.set(sliced, 2);
  }
  return out;
}

export function encodeDerSignature(r32: Uint8Array, s32: Uint8Array): Uint8Array {
  const rPart = encodeDerInt(r32);
  const sPart = encodeDerInt(s32);
  const seq = new Uint8Array(2 + rPart.length + sPart.length);
  seq[0] = 0x30;
  seq[1] = rPart.length + sPart.length;
  seq.set(rPart, 2);
  seq.set(sPart, 2 + rPart.length);
  return seq;
}

export function parseDerToRS(der: Uint8Array): { r: Uint8Array; s: Uint8Array } {
  if (der.length === 64 && der[0] !== 0x30) {
    return { r: der.slice(0, 32), s: der.slice(32, 64) };
  }
  if (der[0] !== 0x30) throw new Error("Invalid DER SEQUENCE");
  let pos = 2;
  if (der[pos] !== 0x02) throw new Error("Expected DER INTEGER for r");
  const rLen = der[pos + 1];
  pos += 2;
  let rRaw = der.slice(pos, pos + rLen);
  pos += rLen;
  if (rRaw[0] === 0x00 && rRaw.length > 1) rRaw = rRaw.slice(1);

  if (der[pos] !== 0x02) throw new Error("Expected DER INTEGER for s");
  const sLen = der[pos + 1];
  pos += 2;
  let sRaw = der.slice(pos, pos + sLen);
  if (sRaw[0] === 0x00 && sRaw.length > 1) sRaw = sRaw.slice(1);

  const r = new Uint8Array(32);
  const s = new Uint8Array(32);
  r.set(rRaw, 32 - rRaw.length);
  s.set(sRaw, 32 - sRaw.length);
  return { r, s };
}

/**
 * Normalizes any hardware Secure Enclave signature (r, s) to canonical low-S (s <= n/2)
 * matching gno/p/p256.VerifyCombLowS anti-malleability enforcement.
 */
export function normalizeLowSDer(sigBytes: Uint8Array): {
  derHex: string;
  rHex: string;
  sHex: string;
  wasHighSNormalized: boolean;
} {
  const { r, s } = parseDerToRS(sigBytes);
  let sBig = bytesToBigInt(s);
  let normalized = false;
  if (sBig > P256_HALF_N) {
    sBig = P256_N - sBig;
    normalized = true;
  }
  const lowS = bigIntToBytes32(sBig);
  const der = encodeDerSignature(r, lowS);
  return {
    derHex: bytesToHex(der),
    rHex: bytesToHex(r),
    sHex: bytesToHex(lowS),
    wasHighSNormalized: normalized,
  };
}

export function isWebAuthnAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials?.create === "function"
  );
}

/**
 * Extracts raw 32-byte (X, Y) coordinates from an X.509 SPKI DER P-256 public key.
 * For NIST P-256 SPKI (91 bytes), the final 65 bytes are uncompressed SEC1 `0x04 || X(32) || Y(32)`.
 */
function extractXYFromSpki(spkiBytes: Uint8Array): { pubXHex: string; pubYHex: string } {
  if (spkiBytes.length < 65) {
    throw new Error("SPKI public key too short");
  }
  const sec1 = spkiBytes.slice(spkiBytes.length - 65);
  if (sec1[0] !== 0x04) {
    throw new Error("Expected uncompressed 0x04 SEC1 point in SPKI");
  }
  return {
    pubXHex: bytesToHex(sec1.slice(1, 33)),
    pubYHex: bytesToHex(sec1.slice(33, 65)),
  };
}

export async function createHardwarePasskey(
  accountId: string,
  label: string
): Promise<LocalPasskeyRecord> {
  if (!isWebAuthnAvailable()) {
    throw new Error("WebAuthn is not available in this browser context (requires HTTPS or localhost).");
  }
  const rpId = window.location.hostname;
  const origin = window.location.origin;
  const userId = new TextEncoder().encode(`signet:${accountId}:${Date.now()}`);
  const regChallenge = crypto.getRandomValues(new Uint8Array(32));

  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "Signet Smart Accounts", id: rpId },
      user: {
        id: userId,
        name: `${accountId}@signet.gno.land`,
        displayName: `Signet (${accountId})`,
      },
      challenge: regChallenge,
      pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256 / NIST P-256
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required",
      },
      timeout: 60_000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;

  if (!cred) throw new Error("Passkey registration cancelled");
  const resp = cred.response as AuthenticatorAttestationResponse;
  const spki = resp.getPublicKey?.();
  if (!spki) {
    throw new Error("Browser did not expose SPKI getPublicKey(); try Chrome, Safari 16+, or Edge.");
  }
  const { pubXHex, pubYHex } = extractXYFromSpki(new Uint8Array(spki));
  const rpIdHashHex = await sha256Hex(rpId);

  return {
    accountId,
    keyId: "k1",
    credIdHex: bytesToHex(new Uint8Array(cred.rawId)),
    pubXHex,
    pubYHex,
    rpId,
    rpIdHashHex,
    origin,
    label: label.trim() || "Hardware Passkey",
    mode: "hardware",
  };
}

/**
 * Software WebCrypto P-256 enclave fallback for headless/non-biometric environments.
 * Produces real NIST P-256 WebAuthn assertions verified by the exact same on-chain GnoVM contracts.
 */
export async function createSoftwareP256Passkey(
  accountId: string,
  label: string
): Promise<LocalPasskeyRecord> {
  const rpId = typeof window !== "undefined" ? window.location.hostname : "signet.gno.land";
  const origin = typeof window !== "undefined" ? window.location.origin : "https://signet.gno.land";
  const kp = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  if (!jwk.x || !jwk.y) throw new Error("WebCrypto P-256 JWK export failed");
  const pubXHex = bytesToHex(fromBase64Url(jwk.x));
  const pubYHex = bytesToHex(fromBase64Url(jwk.y));
  const credIdBytes = crypto.getRandomValues(new Uint8Array(16));
  const rpIdHashHex = await sha256Hex(rpId);

  return {
    accountId,
    keyId: "k1",
    credIdHex: bytesToHex(credIdBytes),
    pubXHex,
    pubYHex,
    rpId,
    rpIdHashHex,
    origin,
    label: label.trim() || "WebCrypto P-256 Key",
    mode: "webcrypto",
    softwareJwk: jwk,
  };
}

export async function signChallengeWithPasskey(
  key: LocalPasskeyRecord,
  challengeBytes: Uint8Array,
  nextSignCount = 1
): Promise<SignedAssertionBundle> {
  if (key.mode === "webcrypto") {
    if (!key.softwareJwk) throw new Error("Missing local WebCrypto P-256 key");
    const privKey = await crypto.subtle.importKey(
      "jwk",
      key.softwareJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"]
    );
    const clientDataJSON = JSON.stringify({
      type: "webauthn.get",
      challenge: toBase64Url(challengeBytes),
      origin: key.origin,
      crossOrigin: false,
    });
    const cdHash = await sha256Bytes(clientDataJSON);
    const rpHash = hexToBytes(key.rpIdHashHex);
    const authData = new Uint8Array(37);
    authData.set(rpHash, 0);
    authData[32] = 0x05; // UP | UV
    const dv = new DataView(authData.buffer);
    dv.setUint32(33, nextSignCount, false);

    const payload = new Uint8Array(authData.length + 32);
    payload.set(authData, 0);
    payload.set(cdHash, authData.length);

    const rawSig = new Uint8Array(
      await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, payload)
    );
    const norm = normalizeLowSDer(rawSig);
    return {
      challengeHex: bytesToHex(challengeBytes),
      authDataHex: bytesToHex(authData),
      clientDataJSON,
      sigHex: norm.derHex,
      rHex: norm.rHex,
      sHex: norm.sHex,
      wasHighSNormalized: norm.wasHighSNormalized,
      flags: { up: true, uv: true, be: false, bs: false, raw: 0x05 },
      signCount: nextSignCount,
    };
  }

  // Real hardware Secure Enclave (TouchID / FaceID / Windows Hello / YubiKey)
  const credIdBuf = hexToBytes(key.credIdHex);
  const credCopy = new Uint8Array(credIdBuf.byteLength);
  credCopy.set(credIdBuf);
  const chalCopy = new Uint8Array(challengeBytes.byteLength);
  chalCopy.set(challengeBytes);

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: chalCopy,
      rpId: key.rpId,
      allowCredentials: [{ type: "public-key", id: credCopy }],
      userVerification: "required",
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) throw new Error("Hardware signing cancelled");
  const resp = assertion.response as AuthenticatorAssertionResponse;
  const authData = new Uint8Array(resp.authenticatorData);
  const clientDataJSON = new TextDecoder().decode(resp.clientDataJSON);
  const sigRaw = new Uint8Array(resp.signature);
  const norm = normalizeLowSDer(sigRaw);

  const flagsByte = authData[32] ?? 0;
  const sc = new DataView(authData.buffer, authData.byteOffset + 33, 4).getUint32(0, false);

  return {
    challengeHex: bytesToHex(challengeBytes),
    authDataHex: bytesToHex(authData),
    clientDataJSON,
    sigHex: norm.derHex,
    rHex: norm.rHex,
    sHex: norm.sHex,
    wasHighSNormalized: norm.wasHighSNormalized,
    flags: {
      up: (flagsByte & 0x01) !== 0,
      uv: (flagsByte & 0x04) !== 0,
      be: (flagsByte & 0x08) !== 0,
      bs: (flagsByte & 0x10) !== 0,
      raw: flagsByte,
    },
    signCount: sc,
  };
}
