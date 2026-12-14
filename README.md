# Signet

> **Seedless Passkey Smart Accounts on Gno.land: sign with TouchID, recover with Gmail — zero extensions.**

Signet brings hardware-backed W3C WebAuthn Passkeys (NIST P-256 / `secp256r1`), per-account isolated native `g1...` custody (`cur.Sub()`), untrusted gasless relaying, cross-realm composability, and trustless on-chain RSA-2048/Ed25519 DKIM email recovery (`crypto/modexp`) to Gno.land (`v1.8.1`).

## Live Deployments (`g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y`)

All 6 packages & realms are live and GPAS `passed` on **Onyx Testnet (`onyx-1`)** using identical address-namespace paths ready for **Mainnet (`gnoland-1`)**:

| Component | Import Path | Onyx `gnoweb` | GPAS Status |
|---|---|---|---|
| **Core Protocol Realm** | `gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet` | [View live](https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet) | `passed` |
| **Composable Showcase** | `gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard` | [View live](https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard) | `passed` |
| **NIST P-256 Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256` | [View live](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256) | `passed` |
| **W3C WebAuthn Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn` | [View live](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn) | `passed` |
| **RSA-SHA256 (`modexp`)** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa` | [View live](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa) | `passed` |
| **RFC 6376 DKIM Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim` | [View live](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim) | `passed` |

Full TX hashes and deployment receipts are logged in [proof/tx-receipts.md](./proof/tx-receipts.md).

## Architecture

```text
  Mobile Safari / Desktop Chrome (Zero Adena required; Adena & gnokey optional)
  [TouchID / FaceID / Windows Hello / YubiKey via W3C WebAuthn]
        |                                         |
        | 1. Sign SIGNET_V1 domain challenge      | 2. Drop .eml for DKIM recovery
        v                                         v
  Untrusted Gasless Relayer (web/api/)       Direct Adena / gnokey Escape Hatch
  (Pays chain gas only; zero custody)
        |                                         |
        +-------------------+---------------------+
                            | MsgCall (onyx-1 / gnoland-1)
                            v
  ==========================================================================
  gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet
    - Isolated native g1... address & custody per Passkey vault (cur.Sub)
    - Multi-device M-of-N key rings, per-tx & rolling-window spending caps
    - Domain-separated nonces, signCount, deadline, maxRelayerFee
    - Privacy-preserving DKIM email recovery (timelock + Passkey veto)
    - Native gnoweb Render() with pure-Gno inline SVG Key-Ring telemetry
        |                                         ^
        | imports                                 | cross(cur.Sub(id))
        v                                         |
  PURE CRYPTO PACKAGES (/p/)            r/.../signetboard
    - p/.../p256     (NIST P-256)        (Hardware-Attested Guild Wall &
    - p/.../webauthn (W3C WebAuthn)       1-Tap TouchID native ugnot tips)
    - p/.../rsa      (RFC 8017 modexp)
    - p/.../dkim     (RFC 6376 DKIM)
  ==========================================================================
```

## Measured GnoVM `v1.8.1` Gas Benchmarks

All figures measured directly on Gno `v1.8.1` ([proof/gas-benchmarks.md](./proof/gas-benchmarks.md)):

| Operation | Measured Gas | % of 3.0B Limit | Mainnet Fee (`1ugnot/1k`) |
|---|---:|---:|---:|
| Baseline 1-bit Shamir P-256 | `1,843,790,177` | 61.5% | `1.84 GNOT` |
| **`p/p256.VerifyLowS`** (Stateless Joint wNAF) | `777,668,682` | 25.9% | `0.78 GNOT` |
| **`p/p256.VerifyCombLowS`** (4-Slice Joint Comb) | **`440,657,379`** | **14.7%** | **`0.44 GNOT`** |
| **`p/rsa.VerifyPKCS1v15SHA256`** (RSA-2048 `crypto/modexp`) | **`1,015,503`** | **0.03%** | **`0.001 GNOT`** |
| **`p/dkim.VerifyEmail`** (Full RFC 6376 RSA-2048 `.eml`) | **`~35,000,000`** | **1.2%** | **`0.035 GNOT`** |
| **`r/signet.Render`** (Home + Account SVG + DKIM Registry) | **`22,347,213`** | **0.74%** | _Query (free)_ |

## Running Tests & Local App

```bash
# Run all 6 Gno crypto & realm test suites (NIST RFC 6979, Wycheproof, WebAuthn, RSA, DKIM, 14 Signet invariants)
./scripts/gno-test.sh -v ./gno/...

# Run the mobile-first Passkey web app locally
cd web && npm install && npm run dev
```

## Transparent DKIM Trust Model

Major consumer email providers (including Gmail) publish DKIM RSA-2048 keys over DNS TXT without DNSSEC RRSIG chains. Signet therefore anchors auditable DNS-sourced selector keys on-chain (`r/signet:dkim`, pre-seeded with live `proton.me`, `fastmail.com`, and `outlook.com` RSA-2048 keys) and enforces a mandatory **timelock + instant Passkey veto** so even a compromised DNS selector or inbox can never hijack an active Passkey vault.
