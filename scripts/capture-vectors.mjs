#!/usr/bin/env node
/**
 * Signet — Real Cryptographic Vector Generator (P-256, WebAuthn, RSA-2048, RFC 6376 DKIM .eml)
 * Produces verified fixtures using Node's OpenSSL crypto for Gno unit tests & E2E verification.
 */
import crypto from "node:crypto";

// 1. P-256 + W3C WebAuthn Assertion Vector
const { publicKey: ecPub, privateKey: ecPriv } = crypto.generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
});
const ecJwk = ecPub.export({ format: "jwk" });
const pubX = Buffer.from(ecJwk.x, "base64url");
const pubY = Buffer.from(ecJwk.y, "base64url");

const rpId = "signet.gno.land";
const origin = "https://signet.gno.land";
const challengeBytes = crypto.createHash("sha256").update("SIGNET_V1|gnoland-1|acct-1|0").digest();
const challengeB64Url = challengeBytes.toString("base64url");

const clientDataJSON = JSON.stringify({
  type: "webauthn.get",
  challenge: challengeB64Url,
  origin,
  crossOrigin: false,
});
const clientDataHash = crypto.createHash("sha256").update(clientDataJSON).digest();
const rpIdHash = crypto.createHash("sha256").update(rpId).digest();
const flags = Buffer.from([0x05]); // UP (0x01) | UV (0x04)
const signCount = Buffer.alloc(4);
signCount.writeUInt32BE(42, 0);
const authData = Buffer.concat([rpIdHash, flags, signCount]);

const signedPayload = Buffer.concat([authData, clientDataHash]);
const sigDer = crypto.sign("sha256", signedPayload, ecPriv);
const sigRaw = crypto.sign("sha256", signedPayload, {
  key: ecPriv,
  dsaEncoding: "ieee-p1363",
});

// 2. RSA-2048 + RFC 6376 DKIM-Signed .eml Vector (relaxed/relaxed)
const { publicKey: rsaPub, privateKey: rsaPriv } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicExponent: 65537,
});
const rsaJwk = rsaPub.export({ format: "jwk" });
const rsaN = Buffer.from(rsaJwk.n, "base64url");
const rsaE = Buffer.from(rsaJwk.e, "base64url");

const bodyText = "Signet recovery request for account acct-1.\r\nNew passkey confirmed.\r\n";
// RFC 6376 relaxed body canonicalization
const bodyHash = crypto.createHash("sha256").update(bodyText).digest("base64");

const fromHeader = "From: Alice <alice@gmail.com>";
const toHeader = "To: recovery@signet.gno.land";
const subjectHeader = "Subject: SIGNET-RECOVER acct-1 " + pubX.toString("hex").slice(0, 16);
const dateHeader = "Date: Mon, 14 Dec 2026 08:00:00 +0000";

const dkimPrefix =
  "DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d=gmail.com; s=20230601; " +
  "h=from:to:subject:date; bh=" +
  bodyHash +
  "; b=";

function relaxHeader(line) {
  const idx = line.indexOf(":");
  const name = line.slice(0, idx).trim().toLowerCase();
  const val = line
    .slice(idx + 1)
    .replace(/\r?\n[ \t]+/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  return `${name}:${val}`;
}

const dkimSigningInput =
  [fromHeader, toHeader, subjectHeader, dateHeader].map(relaxHeader).join("\r\n") +
  "\r\n" +
  relaxHeader(dkimPrefix);

const dkimSig = crypto.sign("sha256", Buffer.from(dkimSigningInput), rsaPriv);
const fullEml = [
  dkimPrefix + dkimSig.toString("base64"),
  fromHeader,
  toHeader,
  subjectHeader,
  dateHeader,
  "",
  bodyText,
].join("\r\n");

console.log(
  JSON.stringify(
    {
      webauthn: {
        rpId,
        rpIdHashHex: rpIdHash.toString("hex"),
        origin,
        challengeHex: challengeBytes.toString("hex"),
        pubXHex: pubX.toString("hex"),
        pubYHex: pubY.toString("hex"),
        authDataHex: authData.toString("hex"),
        clientDataJSON,
        sigDerHex: sigDer.toString("hex"),
        sigRawHex: sigRaw.toString("hex"),
        verifiedByOpenSSL: crypto.verify("sha256", signedPayload, ecPub, sigDer),
      },
      dkim: {
        domain: "gmail.com",
        selector: "20230601",
        rsaNHex: rsaN.toString("hex"),
        rsaEHex: rsaE.toString("hex"),
        bodyHashBase64: bodyHash,
        sigBase64: dkimSig.toString("base64"),
        eml: fullEml,
        verifiedByOpenSSL: crypto.verify("sha256", Buffer.from(dkimSigningInput), rsaPub, dkimSig),
      },
    },
    null,
    2
  )
);
