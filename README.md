# Signet

> **Seedless Passkey Smart Accounts on Gno.land: sign with TouchID, recover with Gmail — zero extensions.**

Signet brings hardware-backed W3C WebAuthn Passkeys (NIST P-256 / `secp256r1`), per-account isolated `g1...` identities (`cur.Sub`), gasless untrusted relaying, and trustless on-chain RSA-2048 DKIM email recovery (`crypto/modexp`) to Gno.land (`v1.8.1`).

## Architecture

- `gno/p/p256` — Pure-Gno NIST P-256 (`secp256r1`) elliptic curve & ECDSA verification
- `gno/p/webauthn` — W3C WebAuthn assertion parser & verifier
- `gno/p/rsa` — RFC 8017 RSASSA-PKCS1-v1_5 SHA-256 verification via native `crypto/modexp`
- `gno/p/dkim` — RFC 6376 DKIM canonicalization & email verification
- `gno/r/signet` — Passkey Smart Account protocol, spending policies, DKIM recovery & native `gnoweb` SVG UI
- `gno/r/signetboard` — Composable showcase realm demonstrating 1-tap hardware-attested posts & tips
- `web/` — Mobile-first React + Vite + Tailwind v4 web client & untrusted gasless relayer

See [implementation.md](./implementation.md) for the full technical plan and verification roadmap.
