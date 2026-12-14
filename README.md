# Signet

> **Seedless Passkey Smart Accounts on Gno.land: sign with TouchID, recover with Gmail — zero extensions.**

Signet brings hardware-backed **W3C WebAuthn Passkeys** (NIST P-256 / `secp256r1`), per-account isolated native `g1...` custody via Gno `v1.8.1` `cur.Sub()`, untrusted gasless relaying, multi-device M-of-N spending policies, cross-realm composability, and trustless on-chain **RSA-2048 / Ed25519 DKIM email recovery** (`crypto/modexp`) to **Gno.land**.

---

## Try With Your Own TouchID in 15 Seconds

> **Zero browser extensions. Zero seed phrases. Real on-chain P-256 verification.**
>
> 1. Open the **Signet Web App** in Safari (iOS/macOS), Chrome, Edge, or Brave on any device with TouchID, FaceID, Windows Hello, or a YubiKey (or run locally: `cd web && pnpm install && pnpm run dev`).
> 2. Tap **Create with Passkey** in the **Sandbox** tab — your hardware Secure Enclave generates a NIST P-256 keypair (`(X, Y)`). Signet derives your isolated `g1...` sub-realm address (`cur.Sub(accountID)`) and deploys your vault gaslessly via the untrusted relayer.
> 3. Tap **Sign & Post** on **SignetBoard** or **Tamper +1 `ugnot`** in **Vault** to watch GnoVM `v1.8.1` verify your real WebAuthn assertion (or cryptographically reject a tampered relayer payload) live on-chain.
> 4. Open `r/signet` directly in **`gnoweb`** (zero frontend) to inspect your pure-Gno inline **SVG Key-Ring** and WebAuthn telemetry (`UV=1`, `UP=1`, `signCount`, `(X, Y)`).

---

## Live Deployments (`g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y`)

All 6 packages & realms use **identical address-namespace paths** across **Onyx Testnet (`onyx-1`)** and **Gno.land Mainnet (`gnoland-1`)** from deployer `g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y`.

| Component | Import Path | Onyx `onyx-1` (GPAS `passed`) | Mainnet `gnoland-1` |
|---|---|---|---|
| **Core Smart Account Realm** | `gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet` | [Live on Onyx](https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet) | [Mainnet URL](https://gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet) |
| **Composable Showcase Realm** | `gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard` | [Live on Onyx](https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard) | [Mainnet URL](https://gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard) |
| **NIST P-256 ECDSA Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256` | [Live on Onyx](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256) | [Mainnet URL](https://gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256) |
| **W3C WebAuthn L2 Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn` | [Live on Onyx](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn) | [Mainnet URL](https://gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn) |
| **RSA-SHA256 (`modexp`) Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa` | [Live on Onyx](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa) | [Mainnet URL](https://gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa) |
| **RFC 6376 DKIM Library** | `gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim` | [Live on Onyx](https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim) | [Mainnet URL](https://gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim) |

> Full TX hashes, block heights, and deployment receipts: [`proof/tx-receipts.md`](./proof/tx-receipts.md)

---

## Architecture & Gno `v1.8.1` Deep Dive

```text
  Mobile Safari / Desktop Chrome (Zero Adena required; Adena & gnokey optional)
  [TouchID / FaceID / Windows Hello / YubiKey via W3C WebAuthn ES256]
        |                                         |
        | 1. Sign SIGNET_V1 domain challenge      | 2. Drop .eml for DKIM recovery
        v                                         v
  Untrusted Gasless Relayer (web/api/)       Direct Adena / gnokey Escape Hatch
  (Pays chain gas only; zero custody)        (Works even if relayer is offline)
        |                                         |
        +-------------------+---------------------+
                            | MsgCall (onyx-1 / gnoland-1)
                            v
  ==============================================================================
  gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet
    - Per-account isolated native g1... custody via Gno v1.8.1 cur.Sub(id)
    - Multi-device M-of-N key rings + PerTx & rolling-window spending caps
    - Domain-separated challenge (ChainID | PkgPath | ID | Nonce | Target | Amt | Fee | Deadline)
    - Privacy-preserving salted DKIM recovery (timelock + instant Passkey veto)
    - Native gnoweb Render() with pure-Gno inline SVG Key-Ring & telemetry
        |                                         ^
        | imports                                 | cross(cur.Sub(id))
        v                                         |
  REUSABLE PURE-GNO CRYPTO (/p/)         r/.../signetboard (ActionTarget)
    - p/.../p256     (NIST P-256)          - Hardware-attested Guild Wall
    - p/.../webauthn (W3C WebAuthn)        - 1-Tap TouchID native ugnot tips
    - p/.../rsa      (RFC 8017 modexp)     - Enforces SplitPkgSubPath &
    - p/.../dkim     (RFC 6376 DKIM)         exact CurrentActionAmount()
  ==============================================================================
```

### Three Gno `v1.8.1` Engineering Breakthroughs

1. **Per-Account Isolated Custody via `cur.Sub(accountID)`:** Each Passkey account gets its own real native `g1...` address (`chain.DerivePkgSubAddr(PkgPath, accountID)`). Funds sent to that address sit in an isolated native bank account controlled exclusively by `r/signet`'s WebAuthn verification — never pooled with other users or the onboarding Sponsor Pool. Downstream realms verify callers via `chain.SplitPkgSubPath(cur.Previous().PkgPath())`.
2. **4.17× Faster Pure-Gno NIST P-256 (`p/p256`):** Naive pure-Gno P-256 takes `1.84B` gas (61% of Gno's 3.0B block cap). Using 8×32-bit Solinas prime reduction (`p = 2^256 - 2^224 + 2^192 + 2^96 - 1`), Jacobian mixed addition with projective X verification (zero field inversions in the main loop), and a **4-Slice Precomputed Comb Table** stored once per registered Passkey, Signet cuts verification to **`440.7M` gas (14.7% of block cap)**.
3. **Sub-Millisecond On-Chain RSA-2048 DKIM via `crypto/modexp` (`p/rsa` + `p/dkim`):** Leveraging Gno `v1.8.1`'s native `crypto/modexp` binding, Signet verifies full RFC 8017 Bleichenbacher-proof RSA-2048 signatures in **`1.01M` gas (0.03% of block cap)** and complete RFC 6376 `.eml` emails (canonical headers, `bh=` body hash, anti-spoofing duplicate-`From:` check) in **`~35M` gas (1.2%)**.

---

## Measured GnoVM `v1.8.1` Gas Benchmarks

All figures measured directly on Gno `v1.8.1` (`1 ugnot / 1,000 gas`, `3.0B` block gas ceiling — full breakdown in [`proof/gas-benchmarks.md`](./proof/gas-benchmarks.md)):

| Operation | Measured Gas | % of 3.0B Limit | Mainnet Fee (`1ugnot/1k`) |
|---|---:|---:|---:|
| Baseline Pure-Gno P-256 (1-bit Shamir, looped) | `1,843,790,177` | 61.5% | `1.84 GNOT` |
| **`p/p256.VerifyLowS`** (Stateless Joint wNAF) | `777,668,682` | 25.9% | `0.78 GNOT` |
| **`p/p256.PrecomputeComb`** (one-time at registration) | `442,026,269` | 14.7% | `0.44 GNOT` |
| **`p/p256.VerifyCombLowS`** (4-Slice Joint Comb) | **`440,657,379`** | **14.7%** | **`0.44 GNOT`** |
| **`p/rsa.VerifyPKCS1v15SHA256`** (RSA-2048 `crypto/modexp`) | **`1,015,503`** | **0.03%** | **`0.001 GNOT`** |
| **`p/dkim.VerifyEmail`** (Full RFC 6376 RSA-2048 `.eml`) | **`~35,000,000`** | **1.2%** | **`0.035 GNOT`** |
| **`cur.Sub()` Custody + Cross-Realm Identity + Banker Guard** | **`1,470,749`** | **0.05%** | **`0.0015 GNOT`** |
| **`r/signet` + `r/signetboard` Cross-Realm Post + Tip** | **`~445,000,000` / tx** | **14.8%** | **`0.45 GNOT`** |
| **`r/signet.Render`** (Home + Account SVG + DKIM Registry) | **`22,579,666`** (all 3) | **0.75%** | _Query (free)_ |

---

## Security Audit & Adversarial Verification

Signet completed a full adversarial security audit prior to mainnet freeze ([`proof/security-audit.md`](./proof/security-audit.md)):

- **5 real findings discovered & remediated (0 unresolved Critical/High/Medium):**
  - **F-01 [High]:** Guarded single-key governance (`AddPasskey`, `RevokePasskey`, `UpdatePolicy`, `SetGuardianHash`) on `Threshold > 1` vaults and added M-of-N `UpdatePolicyMultiSig`.
  - **F-02 [High]:** Fixed 3 client-side challenge wire-format mismatches (`AddPasskey` label, `UpdatePolicy` `windowBlocks`, `SignetBoard` `TIP` payload).
  - **F-03 [Medium]:** Enforced `checkDeadlineAndFee` before spend-cap checks and added `safeAddUgnot` overflow/negative guards.
  - **F-04 [Medium]:** Added `inAction` reentrancy guard (`assertNotInAction()`) and `defer`-scoped `CurrentActionAmount()` exact tip conservation in `r/signetboard`.
  - **F-05 [Low]:** Enforced `credIDHex`/`label` length bounds, bounded `signetboard` Render/JSON queries, and sanitized SVG XML & Markdown pipes.
- **23 / 23 automated Gno tests PASS** across all 6 packages/realms (`./scripts/gno-test.sh -v ./gno/...`), covering NIST RFC 6979, Wycheproof P-256 rejections, Bleichenbacher RSA forgeries, DKIM header/body tampering, duplicate multi-sig key fast-fail, governance downgrade blocking, reentrancy blocking, and SVG XSS escaping.

---

## Transparent DKIM Trust Model

Major consumer email providers (including Gmail) publish DKIM RSA-2048 keys over DNS TXT without DNSSEC `RRSIG` chains. Signet makes **zero false decentralization claims**:

1. **Auditable On-Chain Selector Registry (`r/signet:dkim`):** Pre-seeded with verified live DNS TXT RSA-2048 selector keys (`proton.me/protonmail`, `fastmail.com/fm1`, `outlook.com/selector1`, `outlook.com/selector2`) with transparent provenance notes.
2. **Defense-in-Depth Against Inbox or DNS Compromise:** Recovery requires **(a)** the user's private off-chain guardian salt (email address is never stored in plaintext on-chain, only `SHA-256("SIGNET_GUARDIAN_V1|" + email + "|" + salt)`), **(b)** an exact `SIGNET-RECOVER <accountID> <newPubX[:16]>` signed subject, **(c)** permanent `EmailNullifier` replay prevention, and **(d)** a mandatory block timelock during which any active Passkey can call `CancelRecovery` (enabled even while paused) to instantly veto.
3. **Untrusted Relayer:** The Vercel gasless relayer (`web/api/`) holds zero user custody and cannot alter recipient, amount, action, or fee cap by even `1 ugnot`. Every action also exposes a direct `gnokey` / Adena escape hatch.

---

## 3-Line Developer Integration Snippets

Every cryptographic primitive in Signet is published as an independent, zero-external-dependency `/p/` package any Gno.land realm can import today:

### 1. NIST P-256 ECDSA (`p/p256`)
```go
import "gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256"

table, err := p256.PrecomputeComb(pubX, pubY)            // once at registration (~442M gas)
valid := p256.VerifyCombLowS(table, msgHash32, r, s)     // canonical low-S verify (~441M gas)
```

### 2. W3C WebAuthn L2 (`p/webauthn`)
```go
import "gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn"

res, err := webauthn.VerifyAssertionComb(
    combTable, rpIDHash, "https://app.example", challengeBytes, true, authData, clientDataJSON, derSig,
)
```

### 3. Bleichenbacher-Proof RSA-SHA256 (`p/rsa`, `crypto/modexp`)
```go
import "gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa"

pub, err := rsa.ParseSPKIPublicKey(spkiBase64)           // parse DNS DKIM p= key
err = rsa.VerifyPKCS1v15SHA256(pub.N, pub.E, hash32, sig) // ~1.01M gas on Gno v1.8.1
```

### 4. RFC 6376 DKIM Email Verifier (`p/dkim`)
```go
import "gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim"

verified, err := dkim.VerifyEmail(rawEML, "proton.me", "protonmail", pubKey)
// verified.FromAddr, verified.Subject, verified.EmailNullifier (anti-replay)
```

### 5. Composable Passkey Smart Accounts (`r/signet` `ActionTarget`)
```go
import (
    "chain"
    "gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet"
)

func (*MyTarget) OnSignetAction(cur realm, action, payload string) string {
    host, accountID, isSub := chain.SplitPkgSubPath(cur.Previous().PkgPath())
    if !isSub || host != signet.PkgPath { panic("only callable via Signet cur.Sub()") }
    return accountID + ":" + action // signet.CurrentActionAmount() gives exact attached ugnot
}
```

---

## Local Development, Testing & Mainnet Deployment

```bash
# 1. Run all 23 Gno tests across all 6 packages & realms (NIST, Wycheproof, WebAuthn, RSA, DKIM, Signet, SignetBoard)
./scripts/gno-test.sh -v ./gno/...

# 2. Run the Obsidian Enclave Passkey web app locally
cd web && pnpm install && pnpm run dev

# 3. Deploy all 6 packages/realms to Mainnet (gnoland-1) in dependency order (simulates first)
./scripts/deploy-mainnet.sh signet-deployer g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y --broadcast

# 4. Wire r/signetboard ActionTarget & fund the onboarding Sponsor Pool
./scripts/wire-deployment.sh mainnet signet-deployer g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y 2000000
```

### Vercel Hosting Configuration
- **Root Directory:** `web`
- **Build Command:** `pnpm run build` · **Output Directory:** `dist`
- **Environment Variables:**
  - `RELAYER_MNEMONIC` — dedicated small-balance relayer mnemonic (gas payer only; zero custody)
  - `VITE_DEFAULT_NETWORK` — `mainnet` (or `onyx` during testnet verification)
