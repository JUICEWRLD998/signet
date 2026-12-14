# Phase 0 — Critical Technical Risk & Gas Spike Results

**Date:** `2026-12-14`  
**Toolchain:** `gno v1.8.1`, `gnokey v1.8.1`, `gnodev v1.8.1` (`GNOROOT` pinned to `gnolang/gno@v1.8.1`)  
**Live Networks Probed:**
- **Mainnet (`gnoland-1`):** `https://rpc.gno.land:443` — live (`h=2,274,359`), `auth/gasprice = 1ugnot / 1000 gas`, `vm:p:storage_price = 100ugnot / byte`, `vm:p:code_submission_policy = "inert"`
- **Onyx Testnet (`onyx-1`):** `https://rpc.onyx.testnets.gno.land:443` — live (`h=1,849,543`), `auth/gasprice = 1ugnot / 1000 gas`, `vm:p:storage_price = 100ugnot / byte`, `vm:p:code_submission_policy = "inert"`

---

## 1. Live Platform Findings (`gnoland-1` & `onyx-1` v1.8.1)

1. **`cur.Sub()` and `Subpath()` are LIVE on `gnoland-1` Mainnet:** Confirmed directly via `gnokey query vm/qfuncs -data 'gno.land/r/sys/users' -remote https://rpc.gno.land:443` — the live `.uverse.realm` interface exposes `Sub func(string) .uverse.realm` and `Subpath func() string`.
2. **Sub-Realm Native Custody Works Directly (`BankerTypeRealmSend`):** Confirmed against `gnovm/stdlibs/chain/banker/banker.gno@v1.8.1` and verified empirically in `proof/spike/subprobe`:
   - `subAddr := chain.DerivePkgSubAddr(pkgPath, accountID)` produces a distinct, isolated `g1...` address for every Passkey Smart Account.
   - Native `ugnot` sent to `subAddr` is held directly by `subAddr`.
   - Signet spends directly from `subAddr` via `banker.NewBanker(banker.BankerTypeRealmSend, cur.Sub(accountID))`.
   - When Signet calls a downstream realm via `callee(cross(sub), ...)`, the callee observes `cur.Previous().Address() == subAddr`, `cur.Previous().PkgPath() == "<host>#<accountID>"`, and `cur.Previous().Subpath() == accountID`.
   - **Custody Safety Verified:** If a malicious downstream realm tries `banker.NewBanker(banker.BankerTypeRealmSend, cur.Previous())`, GnoVM panics (`banker can only be instantiated for the current realm`) because `cur.Previous().IsCurrent() == false`.
3. **Both Mainnet and Onyx Enforce `code_submission_policy = "inert"`:** Newly uploaded `addpkg` packages start inert until enabled by the approval oracle (`gpao` / GPAS). Our `scripts/deploy-onyx.sh` includes automatic byte-bump (`rev.gno`) to mitigate `gnolang/gno#6527`.
4. **`MsgRun` Is Restricted on Mainnet:** `gno.land/r/sys/params:run_submitters` restricts `MsgRun` to 3 GovDAO-approved addresses on `gnoland-1`. All Signet user, relayer, and showcase operations therefore use standard `MsgCall` exclusively.
5. **Gno `v1.8.1` `cross` Syntax:** Crossing uses the function form `cross(rlm)` (e.g., `Observe(cross(sub))`), and realm tests receive a live `cur realm` via `func TestX(cur realm, t *testing.T)`.

---

## 2. Empirical Gas Benchmarks (`gno test -v -print-runtime-metrics`)

All measurements below were captured on GnoVM `v1.8.1` against real OpenSSL-generated NIST P-256 ECDSA and RSA-2048 SHA-256 signatures.

### Core Primitives & Field Microbenchmarks

| Benchmark | Measured Gas | Per-Op Gas | Notes |
|---|---:|---:|---|
| `TestRSA2048Verify` (`e = 65537`, PKCS#1 v1.5 SHA-256) | **`1,015,503`** | 1.02M | Native `crypto/modexp`; ~0.001 GNOT on mainnet (beat `< 2M` target by 2×) |
| `TestModExpInvN` (`s^-1 mod n`, 256-bit) | **`983,487`** | 0.98M | Native `crypto/modexp` modular inverse |
| `TestModExpSingleSqr100x` (`ModExp(x, 2, p)`) | `2,666,965` | 26.7k | Native squaring without Gno-side packing |
| `TestMicroBench100xModExpSqrInline` (`fe` -> `ModExp` -> `fe`) | **`11,651,322`** | **116.5k** | **3.1× faster than looped pure-Gno `feMul`** |
| `TestMicroBench100xFeSqrUnrolled` (pure-Gno unrolled Solinas) | `19,816,451` | 198.2k | Unrolled 36-product Solinas squaring |
| `TestMicroBench100xFeMulUnrolled` (pure-Gno unrolled Solinas) | **`26,270,019`** | **262.7k** | Zero-loop 8×32-bit Solinas multiplication |
| `TestMicroBenchFieldMul100xPureGno` (looped 8×8 Solinas) | `35,857,622` | 358.6k | Baseline looped multiplication |
| `TestSubRealmCustodyAndCrossIdentity` (full `cur.Sub` suite) | **`1,470,749`** | 1.47M | Derive, fund, `RealmSend`, `cross(sub)` observe, malicious banker block |

### Full End-to-End NIST P-256 (`secp256r1`) ECDSA Verification Progression

| Verification Strategy | Measured Gas | % of 3.0B Limit | Mainnet Fee (`1 ugnot/1k gas`) | Wall Time |
|---|---:|---:|---:|---:|
| Baseline: 1-bit Shamir (looped 8×32-bit Solinas) | `1,843,790,177` | 61.5% | 1.84 GNOT | 1.94s |
| **Stateless Joint wNAF** (`w=5` `G` table + `w=4` batch-affine `Q` + `ModExp` sqr + unrolled Solinas + `dbl-2001-b`/`madd-2007-bl`) | **`779,289,941`** | **26.0%** | **0.78 GNOT** | **0.66s** |
| **Precomputed 4-Slice Joint Comb** (`combG` + per-Passkey `combQ`, 63 doublings) | **`441,495,219`** | **14.7%** | **0.44 GNOT** | **0.43s** |
| One-time `PrecomputeComb4(Q)` (at `CreateAccount`/`AddPasskey`) | `442,872,079` | 14.8% | 0.44 GNOT | 0.43s |

---

## 3. Architectural Decision Locked From Phase 0

1. **Direct On-Chain NIST P-256 (`p/p256`) Is 100% Viable & Ships as Primary Verifier:**
   - Precomputed 4-Slice Joint Comb brings per-transaction P-256 verification to **`441M` gas (14.7% of the 3B block gas ceiling, 0.43s)** — a **4.17× reduction** over naive Shamir, with zero trusted setup and zero external circuits.
   - `p/p256` will expose **both**:
     - `Verify` / `VerifyLowS` (stateless Joint wNAF, `779M` gas) for any third-party realm verifying one-off P-256 signatures.
     - `PrecomputeComb4` + `VerifyComb4` (`441M` gas, 960 bytes per Passkey table = `0.096 GNOT` refundable storage deposit) used by `r/signet` for registered Smart Account Passkeys.
2. **Direct `cur.Sub()` Custody Locked (No Fallback Needed):** Every Signet Smart Account natively holds and spends `ugnot` from its own derived `g1...` address and authenticates to external realms via `cross(cur.Sub(accountID))`.
3. **Native `crypto/modexp` RSA-2048 Locked:** At `1.02M` gas (`0.001 GNOT`), full on-chain RFC 6376 DKIM email verification is effectively free on mainnet.

---

## 4. Pending Live-Key Item (Unblocks Live Broadcasts)

- WSL `gnokey list` is currently empty. Once the deployer key (`signet-deployer`) is created and funded on Onyx (and later mainnet with the exact same key), we will run:
  - `./scripts/deploy-onyx.sh signet-deployer <g1addr>` (starting immediately with Phase 1 `p/p256` & `p/webauthn` so `gpao` clears early).
  - `./scripts/deploy-mainnet.sh signet-deployer <g1addr>` (dry-run `-simulate only` first, then `--broadcast` once frozen).
