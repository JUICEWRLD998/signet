# Signet — Measured Gno `v1.8.1` Gas Benchmarks

> **Gas Price (`gnoland-1` Mainnet & `onyx-1` Testnet, measured 2026-12-14):** `1 ugnot / 1,000 gas`  
> **Storage Deposit Price:** `100 ugnot / byte` (`1 GNOT` locks `10 KB`, refundable on deletion)  
> **Block Gas Ceiling (`MaxGas`):** `3,000,000,000` (`3.0B` gas)

## 1. On-Chain `addpkg` Deployment Gas (Live Onyx `onyx-1` Receipts)

| Package / Realm | Live `onyx-1` Gas Used | Fee (`1 ugnot/1k`) | Status |
|---|---:|---:|---|
| `p/<addr>/p256` | `60,077,486` | `0.060 GNOT` | Live & GPAS `passed` on `onyx-1` |
| `p/<addr>/rsa` | `23,224,608` | `0.023 GNOT` | Live & GPAS `passed` on `onyx-1` |
| `p/<addr>/webauthn` | `30,723,333` | `0.031 GNOT` | Live & GPAS `passed` on `onyx-1` (block `1,851,996`) |
| `p/<addr>/dkim` | `32,547,248` | `0.033 GNOT` | Live & GPAS `passed` on `onyx-1` (block `1,851,999`) |
| `r/<addr>/signet` | `108,053,418` | `0.108 GNOT` | Live & GPAS `passed` on `onyx-1` (block `1,852,007`) |
| `r/<addr>/signetboard` | `17,290,656` | `0.017 GNOT` | Live & GPAS `passed` on `onyx-1` (block `1,852,012`) |

## 2. Cryptographic & Protocol Execution Gas (GnoVM `v1.8.1` Measured)

| Operation | Measured Gas | % of 3.0B Limit | Mainnet Gas Fee |
|---|---:|---:|---:|
| Pure-Gno P-256 Baseline (1-bit Shamir, looped) | `1,843,790,177` | 61.5% | `1.84 GNOT` |
| **`p/p256.VerifyLowS`** (Stateless Joint wNAF) | **`777,668,682`** | **25.9%** | **`0.78 GNOT`** |
| **`p/p256.PrecomputeComb`** (one-time at registration) | **`442,026,269`** | **14.7%** | **`0.44 GNOT`** |
| **`p/p256.VerifyCombLowS`** (4-Slice Joint Comb) | **`440,657,379`** | **14.7%** | **`0.44 GNOT`** |
| **`p/rsa.VerifyPKCS1v15SHA256`** (RSA-2048, `crypto/modexp`) | **`1,015,503`** | **0.03%** | **`0.001 GNOT`** |
| **`p/dkim.VerifyEmail`** (Full RFC 6376 RSA-2048 `.eml`) | **`~35,000,000`** | **1.2%** | **`0.035 GNOT`** |
| **`cur.Sub()` Custody + Cross-Realm Identity + Banker Guard** | **`1,470,749`** | **0.05%** | **`0.0015 GNOT`** |
| **`r/signet` + `r/signetboard` Cross-Realm Post + Tip** | **`~445,000,000` / tx** | **14.8%** | **`0.45 GNOT`** |
| **`r/signet.Render` (`""` + `account/<id>` SVG + `dkim`)** | **`22,579,666` (all 3)** | **0.75%** | _Query (free)_ |

## 3. Full Hardened Test Suite Summary (`./scripts/gno-test.sh -v ./gno/...`)

All **23 tests across all 6 packages and realms PASS** after Phase 5 security hardening:

| Package / Realm | Tests | Status | Total Suite Gas |
|---|---:|---|---:|
| `gno/p/p256` | 5 | PASS | `6,743,766,574` |
| `gno/p/webauthn` | 3 | PASS | `3,041,792,688` |
| `gno/p/rsa` | 3 | PASS | `16,815,870` |
| `gno/p/dkim` | 2 | PASS | `458,995,627` |
| `gno/r/signet` | 9 (incl. 7 adversarial suites) | PASS | `8,345,982,737` |
| `gno/r/signetboard` | 1 (full cross-realm + spoof checks) | PASS | `1,805,147,899` |
