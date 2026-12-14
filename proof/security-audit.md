# Signet — Phase 5 Adversarial Security Audit & Hardening Report

**Date:** 2026-12-14  
**Scope:** Full protocol audit prior to `gnoland-1` Mainnet freeze  
**Audited Components:**
- `gno/p/p256` (NIST P-256 ECDSA, Solinas field math, 4-Slice Joint Comb verifier)
- `gno/p/webauthn` (W3C WebAuthn L2 parser, strict JSON, canonical low-S DER)
- `gno/p/rsa` (RFC 8017 RSASSA-PKCS1-v1_5 SHA-256 via Gno `v1.8.1` `crypto/modexp` + X.509 SPKI parser)
- `gno/p/dkim` (RFC 6376 `relaxed`/`simple` canonicalization, header anti-spoofing, RSA-2048 & Ed25519 verification)
- `gno/r/signet` (Smart Account hub, `cur.Sub()` isolated custody, multi-sig policy, DKIM recovery & timelock veto, SVG `Render`)
- `gno/r/signetboard` (Composable `ActionTarget` showcase realm)
- `web/api/` (Untrusted Vercel gasless relayer) & `web/src/lib/` (Hardware WebAuthn / WebCrypto client, challenge builder, DKIM `.eml` parser)

---

## 1. Findings Discovered & Remediated in Phase 5

| ID | Severity | Component | Finding | Remediation | Status |
|---|---|---|---|---|---|
| **F-01** | **High** | `gno/r/signet/account.gno`, `recovery.gno` | **Single-Key Governance Escalation on Multi-Sig Vaults:** When `Policy.Threshold > 1`, `ExecuteSendWithPasskey` blocked single-key transfers, but `UpdatePolicy`, `AddPasskey`, `RevokePasskey`, and `SetGuardianHash` still accepted a single key — allowing a single compromised device on a 2-of-2 vault to downgrade `Threshold` to `1` and drain funds. | Guarded all single-key governance functions when `acct.Policy.Threshold > 1` and added `UpdatePolicyMultiSig` requiring M distinct verified Passkeys (and allowlisted it in `web/api/relay/execute.ts`). Covered by `TestAdversarialThresholdGovernanceEscalationBlocked`. | **Fixed & Verified** |
| **F-02** | **High** | `web/src/views/VaultView.tsx`, `BoardView.tsx` | **Client-Side Payload Wire Mismatches:** (a) `AddPasskey` client challenge omitted `newRec.label`; (b) `UpdatePolicy` omitted `windowBlocks` in payload and args; (c) `BoardView` `TIP` action passed `<noteID>` instead of `<noteID>|<amountUgnot>`. | Aligned all 3 client builders byte-for-byte with `gno/r/signet/account.gno` and `gno/r/signetboard/signetboard.gno`. Verified with `tsc -b && vite build`. | **Fixed & Verified** |
| **F-03** | **Medium** | `gno/r/signet/execute.gno` | **`int64` Overflow & Check Ordering on Spend Cap:** `checkSingleKeySpendCap(acct, amountUgnot+relayerFee)` executed before `checkDeadlineAndFee`, permitting a negative `relayerFee` or `MaxInt64` overflow to wrap `totalSpendUgnot` or `spent+totalSpendUgnot`. | Reordered `checkDeadlineAndFee` first, added `safeAddUgnot` overflow/negative guard, and rewrote rolling window check as `totalSpendUgnot > acct.Policy.WindowCapUgnot - spent`. Covered by `TestAdversarialOverflowAndNegativeFee`. | **Fixed & Verified** |
| **F-04** | **Medium** | `gno/r/signet/execute.gno`, `gno/r/signetboard/signetboard.gno` | **Cross-Realm Reentrancy & Residual Tip Conservation:** A malicious `ActionTarget` could attempt re-entry into `r/signet` during `OnSignetAction`, and `r/signetboard` checked total realm balance rather than exact attached `ugnot` for the current `TIP` action. | Added `inAction` reentrancy guard (`assertNotInAction()`) and `defer`-scoped `CurrentActionAmount()` getter in `r/signet`. `r/signetboard` now enforces `tipAmt == signet.CurrentActionAmount()`. Covered by `TestAdversarialReentrancyGuard` and `TestSignetBoardCrossRealmPostAndTip`. | **Fixed & Verified** |
| **F-05** | **Low** | `gno/r/signet/account.gno`, `recovery.gno`, `render.gno`, `signetboard.gno` | **Input Length Bounds & Query Gas Ceiling:** `credIDHex` and recovery `newLabel` lacked upper length caps; `signetboard.Render` / `GetNotesJSON` iterated unbounded note history; Markdown table cells did not sanitize pipe `|` characters. | Enforced `MaxCredIDHexLen = 256` and `len(label) <= 48`; bounded `signetboard.Render` to newest 50 notes and `GetNotesJSON` to newest 100 notes; escaped `|` in Markdown tables and `\t` in JSON. Covered by `TestAdversarialOffCurveAndMalformedInputs` and `TestAdversarialPauseHaltAndSVGEscaping`. | **Fixed & Verified** |

**Unresolved Critical / High / Medium Findings:** **0**

---

## 2. Adversarial Security Matrix (100% Verified)

| Attack Vector | Layer | Defense Mechanism | Automated Verification | Result |
|---|---|---|---|---|
| **Tampered Relayer Payload** (+1 `ugnot` or altered recipient) | `r/signet` + `p/webauthn` | Domain-separated SHA-256 challenge binds `ChainID \| PkgPath \| AccountID \| Nonce \| Action \| Target \| Amount \| PayloadHash \| MaxFee \| Deadline` | `TestTamperedRecipientRejected`, `VaultView` live Tamper +1 button | **PASS (Rejected)** |
| **WebAuthn Replay Attack** | `r/signet` | Strict monotonic per-account `Nonce` incremented before external calls (CEI) + monotonic hardware `signCount` detector | `TestReplayNonceRejected` | **PASS (Rejected)** |
| **Expired Transaction Replay** | `r/signet` | `runtime.ChainHeight() > deadlineHeight` rejected before P-256 gas expenditure | `TestAdversarialOverflowAndNegativeFee` | **PASS (Rejected)** |
| **Relayer Fee Extraction** | `r/signet` | `0 <= relayerFee <= maxRelayerFee` signed inside challenge + `safeAddUgnot` overflow guard | `TestRelayerFeeCapEnforced`, `TestAdversarialOverflowAndNegativeFee` | **PASS (Rejected)** |
| **Single-Key Spend Cap Breach** | `r/signet` | `PerTxCapUgnot` and rolling `WindowCapUgnot` block single-key drain; requires `ExecuteMultiSig` | `TestSpendingCapRequiresMultiSig` | **PASS (Rejected)** |
| **Multi-Sig Duplicate Signer Spoof** (`k1,k1`) | `r/signet` | Pre-verification `seenKeys` uniqueness & active-key fast-fail loop rejects duplicate/revoked key IDs in `ExecuteMultiSig` & `UpdatePolicyMultiSig` before spending P-256 gas | `TestAdversarialMultiSigDuplicateKeyRejected` (`z_adversarial_test.gno`) | **PASS (Rejected)** |
| **Multi-Sig Governance Downgrade** | `r/signet` | Single-key `UpdatePolicy`/`AddPasskey`/`RevokePasskey`/`SetGuardianHash` blocked when `Threshold > 1` | `TestAdversarialThresholdGovernanceEscalationBlocked` | **PASS (Rejected)** |
| **High-S Malleability & Malformed DER** | `p/p256` + `p/webauthn` | Canonical low-S (`s <= n/2`) enforced on-chain; Wycheproof negative vectors + trailing-garbage DER rejected | `p/p256` & `p/webauthn` suites | **PASS (Rejected)** |
| **Off-Curve / Invalid P-256 PubKey** | `p/p256` + `r/signet` | `PrecomputeComb` & `IsOnCurve` reject off-curve coordinates and infinity on create/add/recover | `TestAdversarialOffCurveAndMalformedInputs` | **PASS (Rejected)** |
| **Revoked Passkey Reuse** | `r/signet` | `findActiveKey` skips revoked keys; revoking last key below threshold blocked | `TestRevokedKeyRejected` | **PASS (Rejected)** |
| **Cross-Realm Reentrancy & Caller Spoof** | `r/signet` + `r/signetboard` | `inAction` lock + `cur.Sub()` non-current `Previous()` prevents banker minting; `SplitPkgSubPath` blocks direct `OnSignetAction` spoof | `TestAdversarialReentrancyGuard`, `TestSubRealmIsolation`, `TestSignetBoardCrossRealmPostAndTip` | **PASS (Rejected)** |
| **Bleichenbacher RSA Forgery** | `p/rsa` | Tail-anchored constant-time PKCS#1 v1.5 block check (`0x00 0x01 0xFF.. 0x00 DigestInfo SHA256`), odd modulus `>= 1024b`, odd `e >= 3` | `TestBleichenbacherAndAdversarialRejections` | **PASS (Rejected)** |
| **DKIM 1-Bit Tamper & `From:` Smuggling** | `p/dkim` + `r/signet` | Full `bh=` body hash, RFC 6376 §5.4.2 bottom-up header canonicalization, rejects `l=` truncation and unsigned duplicate `From:` | `TestAdversarialDKIMTamperAndPrematureFinalize`, `p/dkim` suite | **PASS (Rejected)** |
| **DKIM Replay, Premature Finalize & Veto** | `r/signet` | Permanent `EmailNullifier` map prevents replay; `UnlockHeight` enforced; `CancelRecovery` instantly vetoes even while paused | `TestDKIMRecoveryAndFinalize`, `TestDKIMRecoveryVetoedByPasskey`, `TestDKIMEmailReplayRejected`, `TestAdversarialDKIMTamperAndPrematureFinalize` | **PASS (Verified)** |
| **SVG XSS & Markdown Injection** | `r/signet` | XML escaping (`& < > "`) on SVG labels + Markdown pipe sanitization | `TestAdversarialPauseHaltAndSVGEscaping` | **PASS (Verified)** |
| **Relayer Offline / Censorship** | `web/` + `r/signet` | Relayer holds zero user custody; every UI action emits a ready-to-broadcast `gnokey maketx call` CLI command and supports Adena escape hatch | Verified in `AssertionInspector` & `gnoRpc.ts` | **PASS (Verified)** |

---

## 3. Trust Model Transparency

1. **Untrusted Relayer:** The Vercel serverless relayer (`web/api/`) only pays transaction gas on behalf of seedless users. It cannot forge Passkey signatures, redirect recipients, alter amounts by even `1 ugnot`, exceed `maxRelayerFee`, or hold user funds. If offline, any user can submit the exact same signed assertion via Adena or `gnokey`.
2. **DKIM Key Anchors:** Because Gno.land has no native on-chain DNSSEC oracle today, DKIM selector public keys (e.g. `proton.me/protonmail`, `fastmail.com/fm1`, `outlook.com/selector1`, `outlook.com/selector2`) are stored in an **auditable on-chain registry** (`:dkim` route) with exact DNS TXT provenance notes. Compromising an email provider alone STILL cannot silently steal funds because recovery requires knowing the user's private off-chain salt AND survives a public block timelock with instant Passkey veto (`CancelRecovery`).
3. **Emergency Immutability Safeguards (Mainnet):** Because deployed Gno realms are immutable, `r/signet` ships with `SetPaused`, `SetSuccessorPath`, and `SetAdmin`. Critically, `CancelRecovery` remains enabled even while paused so users can always veto unauthorized recovery attempts.
