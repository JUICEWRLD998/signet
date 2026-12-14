# Signet — Implementation Plan

> **One-liner:** *Seedless Passkey Smart Accounts on Gno.land: sign with TouchID, recover with Gmail — zero extensions.*
>
> **Event:** Gnome Tavern Hackathon (Gno.land, DoraHacks #2470)  
> **Target Network (revised 2026-12-14): Gno.land mainnet** (`gnoland-1`, Gno `v1.8.1`, RPC `https://rpc.gno.land:443`, gnoweb `https://gno.land`). This is the final, judged deployment.  
> **Onyx testnet** (`onyx-1`, RPC `https://rpc.onyx.testnets.gno.land:443`) is used for dev and staging, and to qualify for the free organizer GNOT. Both chains are deployed **from the same key**.  
> **Hard Deadline:** `2026-12-18 01:00 UTC`  
> **Target:** the full build is live on Onyx and the BUIDL is submitted before the **free-GNOT cutoff of `2026-12-16 01:00 UTC`**. The mainnet deploy and BUIDL mainnet lines follow right after; all of it is done by **`2026-12-17 12:00 UTC`** at the latest.  
> **Naming Rule Compliance:** `Signet` does **not** use the `"Gno"` prefix and has **0 collisions** across all 472 gallery entries in `research/gallery-2026-12-10.txt`.

---

## 0. Mainnet deployment changes (2026-12-14). Scope is unchanged; everything in Phases 0–7 still ships.

The DoraHacks update (`research/mainnet-update-2026-12-14.md`) makes **mainnet `gnoland-1` the final, judged deployment**. The full plan below stays as written: all four `/p/` packages (`p256`, `webauthn`, `rsa`, `dkim`), both realms, DKIM recovery, the relayer, the Sponsor Pool and all five web views. Only the deployment target and the steps around it change:

1. **One deployer key for everything.** Create it in P0 (`gnokey add signet-deployer` in WSL, mnemonic backed up offline). The organizers send free GNOT to the *testnet* deployer address, and mainnet must be deployed *with that same key*. Use the address namespace `gno.land/{p,r}/<g1addr>/...` so the paths are identical on both chains.
2. **Onyx is for staging, mainnet is the final target.** Each phase still deploys to Onyx first (this keeps the free-GNOT eligibility and runs GPAS checks). Once the full build is green on Onyx and the BUIDL is submitted (before **Dec 16 01:00 UTC**), deploy the exact same tree to mainnet.
3. **Mainnet paths are permanent.** Run `gno test ./gno/... ` to green before every mainnet deploy, use `-simulate only` first, then broadcast in dependency order: `p256` → `webauthn` → `rsa` → `dkim` → `signet` → `signetboard`. Each realm gets an admin `paused` switch and a successor-path pointer, because deployed code cannot be replaced.
4. **P0 adds a mainnet probe:** run `-simulate only` addpkg of a tiny probe package on `gnoland-1`. This confirms address-namespace deploys work, shows whether there is a gpao-style approval queue, and checks that `crypto/modexp` and `cur.Sub()` behave as they do on Onyx.
5. **Mainnet costs are real (measured 2026-12-14).** Gas is 1 ugnot per 1,000 gas, so one 150M-gas P-256 verification costs about 0.15 GNOT. Storage is 100 ugnot per byte, so 1 GNOT locks about 10 KB. Budget package and realm deposits with `-simulate only`. The relayer and Sponsor Pool run on mainnet with real GNOT: keep both, and add the rate limits from Phase 4 plus a per-account grant cap.
6. **Funding:** the free GNOT arrives around Dec 16 13:00 UTC if we pass screening. If we want to deploy to mainnet earlier, or the GNOT does not arrive, use the user's own mainnet GNOT.
7. **Everywhere the plan says `onyx-1` as the *final* target, read `gnoland-1`:** relayer RPC (`https://rpc.gno.land:443`), web app RPC reader, `gnoweb` links (`https://gno.land/r/<g1addr>/signet`), GnoScan links, `proof/tx-receipts.md` and `proof/gas-benchmarks.md` (record mainnet receipts), README links and the demo video. `scripts/deploy-onyx.sh` gets a `deploy-mainnet.sh` sibling with the same ordering and a `-chainid gnoland-1` switch.
8. **DoraHacks BUIDL:** the Details must start with:
   ```
   Mainnet deployment link: https://gno.land/r/<g1addr>/signet
   Mainnet realm or package path: gno.land/r/<g1addr>/signet
   ```

---

## 1. Core Thesis & Why Signet Wins 1st Place

1. **Solves Gno.land's #1 Open UX Bottleneck (`gnolang/gno#2799`):** Today, no phone user or clean browser user can transact on Gno.land without installing the desktop Adena Chrome extension, saving a 12-word seed phrase, and visiting a faucet. Signet lets anyone create a real Gno.land Smart Account and execute verified on-chain transactions in **10 seconds** using the hardware Secure Enclave already in their phone or laptop (TouchID, FaceID, Windows Hello, YubiKey).
2. **Uncontested Frontier (0 of 472 in Gallery):** Across all 472 submissions on DoraHacks, there are **0** WebAuthn/Passkey projects, **0** NIST P-256 (`secp256r1`) verifiers, **0** Smart Account / Paymaster protocols, and **0** RSA/DKIM email verifiers.
3. **Exploits Two Bleeding-Edge Gno `v1.8.1` Superpowers:**
   - **Per-Account Isolated `g1...` Identities (`cur.Sub(accountID)` & `chain.DerivePkgSubAddr`):** Every Passkey Smart Account receives its own real, isolated native `g1...` address (`gno.land/r/<ns>/signet#<accountID>`) that holds native `ugnot` directly from the faucet/Adena and appears to every downstream realm as a distinct first-class `g1...` user.
   - **Native Host-Accelerated `crypto/modexp` (EIP-198, up to 8,192 bits):** Shipped in `v1.8.1` (`Base = 1,400` gas, cheap for small exponents). Powers **both** fast modular inversion inside pure-Gno NIST P-256 verification **and** trustless on-chain **RSA-2048 DKIM (`e = 65537`) email recovery**.
4. **Built for All 4 Rubric Weights + the $30k Retention Pool:**
   - **Technical Quality (40%):** Four production-grade, missing core-crypto `/p/` libraries (`p/p256`, `p/webauthn`, `p/rsa`, `p/dkim`) verified against NIST FIPS 186-4, Google Wycheproof, real WebAuthn hardware assertions, and real RFC 6376 `.eml` signatures.
   - **User Appeal (20%):** Judges and everyday users tap **their own TouchID / FaceID** on the live URL with zero wallet install and watch Onyx verify their hardware signature on-chain in 3 seconds.
   - **Creativity (20%):** First truly seedless, extension-less account standard on Gno.land fusing hardware Passkeys, `cur.Sub()` identities, and DKIM email recovery.
   - **Docs & Demo (20%):** Live 90-second demo, native `gnoweb` SVG key-ring telemetry, measured Onyx gas table, and 3-line Gno import snippets for other realms.
   - **Retention Fit ($8,000 total for 1st):** Zero-Adena onboarding unlocks 100+ real unique users effortlessly, and the four `/p/` crypto packages give external realms genuine reasons to import Signet.

---

## 2. System Architecture

```text
  Mobile Safari / Desktop Chrome (NO Adena required; Adena optional)
  [TouchID / FaceID / Windows Hello / YubiKey via W3C WebAuthn]
        |                                         |
        | 1. Sign domain-separated challenge       | 2. Drop .eml for DKIM recovery
        v                                         v
  Untrusted Gasless Relayer API (Vercel Fn)   Direct Adena / gnokey (optional)
  (Pays chain gas only; cannot tamper tx)
        |                                         |
        +-------------------+---------------------+
                            | MsgCall (onyx-1)
                            v
  ==========================================================================
  ON-CHAIN REALMS (Gno.land Onyx v1.8.1)
  ==========================================================================
  gno.land/r/<ns>/signet
    - Passkey Smart Accounts with isolated g1... addresses via cur.Sub(id)
    - Multi-device M-of-N Passkey key rings & rolling spending caps
    - Domain-separated anti-replay nonces, signCount, deadline, maxRelayerFee
    - Built-in Sponsor Pool for gasless user onboarding
    - Privacy-preserving DKIM email guardian recovery (timelock + Passkey veto)
    - Native gnoweb Render(): <gno-columns>, <gno-details>, inline SVG key-ring
        |                                         ^
        | imports                                 | imports & calls via cur.Sub()
        v                                         |
  PURE CRYPTO PACKAGES (/p/)            gno.land/r/<ns>/signetboard
    - p/<ns>/p256     (NIST P-256)      (Composable showcase realm:
    - p/<ns>/webauthn (W3C WebAuthn)     Hardware-Attested Guild Wall &
    - p/<ns>/rsa      (RFC 8017 modexp)  1-tap TouchID ugnot micro-tips)
    - p/<ns>/dkim     (RFC 6376 DKIM)
  ==========================================================================
```

### Target Repository Layout

```text
gnome-tavern/
├── BRIEF.md
├── implementation.md
├── README.md
├── proof/
│   ├── P0-spike.md              # Measured P-256, RSA-2048, cur.Sub, & gpao timings
│   ├── gas-benchmarks.md        # Exact Onyx gas table across every call & Render()
│   └── tx-receipts.md           # Verified Onyx TX hashes + GnoScan links
├── gno/
│   ├── p/
│   │   ├── p256/                # Pure-Gno NIST P-256 (secp256r1) + Wycheproof tests
│   │   ├── webauthn/            # W3C WebAuthn assertion parser & verifier
│   │   ├── rsa/                 # RFC 8017 RSASSA-PKCS1-v1_5 SHA-256 via crypto/modexp
│   │   └── dkim/                # RFC 6376 DKIM canonicalizer & verifier
│   └── r/
│       ├── signet/              # Core Smart Account, policy, DKIM recovery & SVG Render
│       └── signetboard/         # Composable showcase realm importing r/signet
├── web/                         # Mobile-first React + Vite + Tailwind v4 + Motion client
│   ├── api/                     # Untrusted gasless relayer serverless endpoints (Vercel)
│   └── src/
│       ├── lib/                 # WebAuthn client, Onyx ABCI RPC reader, .eml parser
│       ├── components/          # Live Judge Sandbox, Vault UI, Key Ring, DKIM Studio
│       └── pages/               # Onboard, Vault, SignetBoard, Recovery, Dev SDK Docs
├── scripts/
│   ├── deploy-onyx.sh           # Dependency-ordered deploy with auto byte-bump for gpao
│   └── capture-vectors.mjs      # Generates/validates real WebAuthn & DKIM test vectors
└── demo/                        # 1080p <90s demo video & storyboard
```

---

## 3. Core Security Invariants (Verified by Unit & Adversarial Tests)

1. **Strict Curve & Signature Validity (`p/p256`):** Reject point at infinity, reject $x \ge p$ or $y \ge p$, reject points off $y^2 \equiv x^3 - 3x + b \pmod p$, reject $r \notin [1, n-1]$ or $s \notin [1, n-1]$, and enforce canonical low-S ($s \le n/2$) to eliminate ECDSA signature malleability.
2. **Phishing-Resistant WebAuthn Binding (`p/webauthn`):** Verify `authenticatorData` `rpIdHash == expectedRPIDHash`, enforce `UP == 1` (and `UV == 1` when required by account policy), reject mismatched `"type"` or `"origin"` in `clientDataJSON`, and match the exact base64url challenge derived on-chain.
3. **Untrusted Relayer Zero-Tamper Guarantee (`r/signet`):** Challenge hashes bind `("SIGNET_V1", ChainID, PkgPath, AccountID, Nonce, ActionType, Target, Amount, PayloadHash, MaxRelayerFee, DeadlineHeight)`. A malicious relayer altering any single field causes signature verification to revert.
4. **Replay & Cross-Domain Immunity (`r/signet`):** Every execution strictly increments `account.Nonce` before external dispatch (CEI) and checks `ChainHeight <= DeadlineHeight`. Cross-chain, cross-realm, and stale-block replays are impossible.
5. **Isolated Custody & No Banker Persistence Leak (`r/signet`):** Each account operates under its isolated `cur.Sub(accountID)` identity; `banker` instances are minted transiently inside Signet's execution boundary and **never** passed to external realms (strictly obeying Gno `v1.8.1`'s `chain/banker` security rule).
6. **Spending Cap & M-of-N Threshold Enforcement (`r/signet`):** Outbound value exceeding an account's per-tx or rolling-window cap requires M-of-N distinct hardware Passkeys (preventing a single stolen device from draining the vault).
7. **Bleichenbacher-Proof RSA & Strict DKIM Verification (`p/rsa`, `p/dkim`):** Exact PKCS#1 v1.5 `0x00 || 0x01 || 0xFF... || 0x00 || DigestInfo(SHA-256) || H` structure with zero unvalidated padding or trailing bytes; exact `bh=` body hash match and canonical signed-header reconstruction.
8. **Privacy-Preserving DKIM Recovery with Timelock & Veto (`r/signet`):** Guardian email addresses are stored only as salted SHA-256 commitments (`sha256(normalizedEmail || salt)`). A valid DKIM recovery proof only *initiates* a timelocked pending recovery; any active Passkey can **cancel/veto** it before expiry.

---

## 4. Implementation Phases

### Phase 0 — Critical Technical Risk & Gas Spike (Dec 10)
**Goal:** Empirically verify every single high-risk assumption on Gno `v1.8.1` and live Onyx (`onyx-1`) before writing full application code.

- **Deliverables:**
  - Confirm `gno`, `gnokey`, `gnodev` `v1.8.1` operational in WSL Ubuntu.
  - Create & fund Onyx deployer and relayer accounts via `https://faucet.gno.land`.
  - Write minimal benchmark prototype of `p/p256` (4-limb `uint64` Solinas arithmetic + `crypto/modexp` modular inverse + Shamir double-scalar mul + projective `X == r*Z^2` check) and `p/rsa` (`crypto/modexp` 2048-bit verify).
  - Write minimal `cur.Sub(accountID)` capability probe realm testing: (a) receiving native `ugnot` at `chain.DerivePkgSubAddr(...)`, (b) sending `ugnot` from the sub-realm via `banker`, and (c) cross-realm call where callee observes `cur.Previous().Address() == subAddr`.
  - Deploy a probe package to `onyx-1`, verify `gpao` approval on `https://gpas.latest.testnets.gno.land/`, and test our auto-byte-bump deploy script (`gnolang/gno#6527` mitigation).
  - Record all measured numbers in `proof/P0-spike.md`.
- **Acceptance Criteria:**
  - `gno version` and `gnokey version` print `v1.8.1`.
  - Pure-Gno P-256 verification gas measured on `gno test` and confirmed on live `onyx-1` (target `< 150M` gas — under 5% of Onyx's `3e9` block limit).
  - Native `crypto/modexp` RSA-2048 (`e = 65537`) verification gas measured on `onyx-1` (target `< 2M` gas).
  - `cur.Sub()` custody + cross-realm caller identity behavior verified on `gnodev` & `onyx-1`.
  - Probe package approved by `gpao` and readable via `vm/qfile` on `onyx-1`.
- **Explicit Fallbacks (Evaluated Immediately in P0):**
  - *If naive pure-Gno P-256 gas exceeds 300M:* Upgrade scalar multiplication to a **precomputed 4-bit fixed-base comb table for generator `G`** (cuts doublings by 4×) + **2-bit windowed Shamir's trick** for `Q`. If still too high, activate the backup dual-verifier path: **client-side Groth16 proof of P-256 verified natively via Gno `v1.8.1`'s `crypto/bn254` (~1.1M gas)** + native `crypto/ed25519` WebAuthn (`alg: -8`, ~56k gas).
  - *If `cur.Sub()` restricts direct `BankerTypeRealmSend` from a sub-address:* Keep `cur.Sub(accountID)` for isolated cross-realm caller identity (`PreviousRealm().Address()`), and hold `ugnot` in Signet's strictly audited per-account custody ledger with a mathematical solvency invariant (`sum(balances) + sponsorPool <= realmBankBalance`) and zero-reentrancy CEI accounting.
  - *If `gpao` stalls:* Always mutate a version comment byte (`// rev <unix_ts>`) on resubmission and post hashes in `#gnome-tavern-hackathon` while developing against local `gnodev`.

---

### Phase 1 — Pure Cryptography Foundation: `p/p256` & `p/webauthn` (Dec 10–11)
**Goal:** Ship Gno.land's first battle-tested NIST P-256 (`secp256r1`) and W3C WebAuthn pure packages, deployed and approved on Onyx.

- **Deliverables:**
  - `gno/p/p256/`:
    - `field.gno` — 256-bit constant-structure 4-limb `uint64` arithmetic mod $p$ (add, sub, mul, sqr, fast Solinas reduction, canonical comparison).
    - `scalar.gno` — 256-bit arithmetic mod curve order $n$, `crypto/modexp`-accelerated modular inverse $s^{-1} \bmod n$, low-S check.
    - `curve.gno` — Point-on-curve validation, Jacobian doubling (`a = -3` optimized formula), mixed Jacobian-affine addition, fixed-base comb / windowed Shamir's trick ($u_1 G + u_2 Q$), projective verification ($X \equiv r \cdot Z^2 \pmod p$).
    - `ecdsa.gno` — Clean public API: `Verify(pubX, pubY, msgHash, r, s []byte) bool`, `VerifyLowS(...) bool`, `IsOnCurve(x, y []byte) bool`, `ParseUncompressedPubKey(raw []byte)`.
    - `p256_test.gno` — Full NIST FIPS 186-4 vectors + Google Wycheproof adversarial test suite (off-curve points, infinity, $r=0$, $s=0$, $r \ge n$, high-S rejection, bit-flipped hashes, boundary carries).
  - `gno/p/webauthn/`:
    - `authdata.gno` — Binary `authenticatorData` parser (`RPIDHash`, `Flags`, `UP`, `UV`, `BE`, `BS`, `SignCount`).
    - `clientdata.gno` — Strict zero-dependency `clientDataJSON` parser validating `"type"`, `"challenge"` (base64url), and `"origin"`.
    - `der.gno` — Strict ASN.1 DER ECDSA signature parser (rejects non-minimal lengths, negative integers, trailing garbage) + raw 64-byte `(r || s)` support.
    - `verify.gno` — Clean public API: `VerifyAssertion(pubX, pubY []byte, expectedRPIDHash [32]byte, expectedOrigin string, expectedChallenge []byte, requireUV bool, authData []byte, clientDataJSON string, sig []byte) (AssertionResult, error)`.
    - `webauthn_test.gno` — Real browser/OS-captured WebAuthn assertions + adversarial tampering tests.
  - Deploy `p/<ns>/p256` and `p/<ns>/webauthn` to `onyx-1` immediately so `gpao` clears them early.
- **Acceptance Criteria:**
  - `gno test ./gno/p/p256 ./gno/p/webauthn -v` passes 100% including named Wycheproof & WebAuthn adversarial tests.
  - Both packages live and `gpao`-approved on `onyx-1` (`vm/qfile` returns source).
- **Rubric Alignment:** Technical Quality (40%), Creativity (20%).

---

### Phase 2 — Trustless Email Cryptography: `p/rsa` & `p/dkim` (Dec 11–12)
**Goal:** Ship Gno.land's first native `crypto/modexp`-powered RSA-SHA256 and RFC 6376 DKIM email verification packages, deployed and approved on Onyx.

- **Deliverables:**
  - `gno/p/rsa/`:
    - `pkcs1v15.gno` — RFC 8017 RSASSA-PKCS1-v1_5 SHA-256 verification via `crypto/modexp.ModExp`. Enforces minimum 1024-bit modulus, strict odd modulus, `e >= 3`, and exact Bleichenbacher-proof PKCS#1 v1.5 `DigestInfo` structure check (`0x00 0x01 0xFF... 0x00 3031300d060960864801650304020105000420 <32-byte-hash>`).
    - `rsa_test.gno` — RFC 8017 vectors + 1024/2048/4096-bit valid sigs + Bleichenbacher forged-padding & trailing-garbage rejection tests.
  - `gno/p/dkim/`:
    - `parser.gno` — RFC 6376 `DKIM-Signature` tag-list parser (`v`, `a`, `c`, `d`, `s`, `h`, `bh`, `b`, `t`, `x`, `l`). Rejects insecure `l=` body-length truncation abuse by default.
    - `canon.gno` — `relaxed` and `simple` header & body canonicalizers (whitespace unfolding, CRLF normalization, trailing empty-line trimming).
    - `verify.gno` — Verifies `bh=` against `sha256(canonBody)`, reconstructs exact signed header sequence (preserving duplicate header bottom-up semantics per RFC 6376 §5.4.2!), strips `b=` value in `DKIM-Signature`, and verifies via `p/<ns>/rsa` (`rsa-sha256`) or native `crypto/ed25519` (`ed25519-sha256`).
    - `dkim_test.gno` — Real captured Gmail / Proton / Fastmail DKIM-signed `.eml` vectors + adversarial header/body/from-spoofing tampering tests.
  - Deploy `p/<ns>/rsa` and `p/<ns>/dkim` to `onyx-1` and confirm `gpao` approval.
- **Acceptance Criteria:**
  - `gno test ./gno/p/rsa ./gno/p/dkim -v` passes 100%, including at least 2 real-world DKIM-signed `.eml` test fixtures.
  - Both packages live and `gpao`-approved on `onyx-1`.
- **Rubric Alignment:** Technical Quality (40%), Creativity (20%).

---

### Phase 3 — Core Protocol Realms: `r/signet` & `r/signetboard` (Dec 12–14)
**Goal:** Build and deploy the complete Signet Smart Account realm, DKIM recovery state machine, native `gnoweb` SVG UI, and the composable showcase realm `r/signetboard` on Onyx.

- **Deliverables:**
  - `gno/r/signet/`:
    - `types.gno` — `Account`, `Passkey` (`CredID`, `PubX`, `PubY`, `RPIDHash`, `Label`, `SignCount`, `AddedHeight`, `Revoked`), `Policy` (`Threshold`, `PerTxCapUgnot`, `WindowBlocks`, `WindowCapUgnot`, `RequireUV`), `RecoveryState` (`GuardianHash`, `PendingPubX/Y`, `InitiatedHeight`, `UnlockHeight`, `UsedEmailNullifiers`), `DKIMKeyAnchor` (`Domain`, `Selector`, `Algorithm`, `Modulus/PubKey`, `Exponent`, `Active`, `DNSNote`).
    - `challenge.gno` — Deterministic domain-separated challenge builder (`BuildChallenge(...) [32]byte`) binding `ChainID`, `PkgPath`, `AccountID`, `Nonce`, `ActionType`, `Target`, `Amount`, `PayloadHash`, `MaxRelayerFee`, `DeadlineHeight`.
    - `account.gno` — `CreateAccount`, `AddPasskey`, `RevokePasskey`, `UpdatePolicy`, `AccountAddress(accountID)` (via `cur.Sub` / `DerivePkgSubAddr`), `FundSponsorPool`, `ClaimOnboardingGrant` (rate-limited starter `ugnot` for new Passkey accounts).
    - `execute.gno` — `ExecuteSendWithPasskey`, `ExecuteMultiSig`, `ExecuteAction` (cross-realm execution bus via registered `ActionTarget` Go interface passing `cur.Sub(accountID)`), bounded relayer fee settlement (`relayerFee <= maxRelayerFee`), monotonic nonce & `signCount` enforcement, rolling-window spending tracker.
    - `recovery.gno` — `SetGuardianHash` (Passkey-authorized salted email hash), `RegisterDKIMAnchor` (pre-seeded with live Gmail, Outlook, iCloud, Proton, Fastmail selectors + transparent provenance), `InitiateDKIMRecovery` (verifies real DKIM email via `p/dkim`, checks `From` matches `GuardianHash`, checks `Subject` binds exact `accountID` + new Passkey pubkey hash, stores nullifier to prevent email replay, starts timelock), `CancelRecovery` (instant Passkey veto), `FinalizeRecovery` (rotates Passkey after timelock).
    - `svg.gno` & `render.gno` — Native `gnoweb` explorer:
      - `/` — Protocol overview, live metrics, `<gno-columns>` architecture & quick-start, DKIM anchor provenance table, measured gas benchmarks, and 3-line integration snippets.
      - `/:account/<id>` — Per-account dashboard with **inline pure-Gno SVG Hardware Key-Ring & Policy Telemetry Diagram**, native `g1...` address, live balance, active devices, spending-window meter, last verified assertion (`UP`, `UV`, `signCount`, nonce), and recovery status.
      - `/:dkim` — Auditable DKIM selector key registry.
    - `signet_test.gno` — End-to-end invariant suite: `TestCreateAndSendPasskey`, `TestReplayNonceRejected`, `TestTamperedRecipientRejected`, `TestRelayerFeeCapEnforced`, `TestSpendingCapRequiresMultiSig`, `TestRevokedKeyRejected`, `TestDKIMRecoveryAndFinalize`, `TestDKIMRecoveryVetoedByPasskey`, `TestDKIMEmailReplayRejected`, `TestSubRealmIsolation`, `TestRenderGasBound`.
  - `gno/r/signetboard/`:
    - Composable showcase realm importing `r/<ns>/signet`: implements Signet's `ActionTarget` interface so Passkey users can post hardware-attested entries (`PostNote`) and tip any note in real native `ugnot` (`TipNote`) with a single TouchID tap, displaying each author's isolated `cur.Sub()` `g1...` address and hardware verification badge natively in `gnoweb`.
  - Deploy `r/<ns>/signet` and `r/<ns>/signetboard` to `onyx-1`; execute real on-chain transactions for Create, Send, Multi-Device Add, SignetBoard Post+Tip, and DKIM Recovery + Veto. Record all TX hashes in `proof/tx-receipts.md`.
- **Acceptance Criteria:**
  - `gno test ./gno/... -v` passes 100% with every named security invariant test green.
  - Both realms live and `gpao`-approved on `onyx-1`.
  - `vm/qrender gno.land/r/<ns>/signet` and `signetboard` return clean markdown + inline SVG under **50% of the `3e9` query gas ceiling**.
  - Real verified Onyx TX hashes recorded for every major protocol flow.
- **Rubric Alignment:** Technical Quality (40%), Creativity (20%), Retention Composability.

---

### Phase 4 — Gasless Relayer & Mobile-First Passkey Web App (Dec 14–15)
**Goal:** Deliver a blazing-fast, zero-extension, phone-and-desktop web experience where ANY judge can tap their own TouchID / FaceID / Windows Hello / YubiKey and see a verified Onyx transaction land in seconds.

- **Deliverables:**
  - **Untrusted Gasless Relayer (`web/api/`):**
    - Serverless endpoints (`/api/relay/create`, `/api/relay/execute`, `/api/relay/recover`, `/api/status`) signing and broadcasting `MsgCall` transactions to `https://rpc.onyx.testnets.gno.land:443` from a funded Onyx testnet relayer key (env-var secret, never exposed to browser).
    - Strict rate limiting, challenge pre-verification before broadcast (saves gas on malformed calls), and clear telemetry showing the relayer's address + proving zero custody.
  - **Mobile-First Web App (`web/src/` — React + Vite + Tailwind v4 + Motion, hosted on Vercel):**
    - Direct Onyx ABCI RPC state reader (`vm/qeval`, `vm/qrender`, `bank/balances`) — no database, chain is the single source of truth.
    - **View 1 — 10-Second Live Sandbox / Hero:** *"Try your own TouchID / FaceID on Gno.land right now — no Adena, no seed phrase, no GNOT."* One tap creates a real Onyx Passkey Smart Account, displays the derived `g1...` address, grants starter test-GNOT from the Sponsor Pool, and lets the user execute a live verified hardware signature on Onyx immediately.
    - **View 2 — Smart Account Vault:** Live `g1...` balance, visual Hardware Key-Ring (add secondary Passkey / revoke device / set M-of-N threshold & spending cap), native `ugnot` transfer with live WebAuthn signature inspector (`authenticatorData` hex, `UP`/`UV` badges, `clientDataJSON`, DER `(r, s)`, Onyx TX hash & GnoScan link), plus optional Adena wallet button for direct self-funding.
    - **View 3 — SignetBoard (Cross-Realm Composability):** Live feed from `r/<ns>/signetboard`; post a hardware-attested message or tip 0.1 GNOT with a single biometric tap — watch the post appear simultaneously in the web app and on Onyx `gnoweb`.
    - **View 4 — DKIM Email Recovery Studio:** Register a salted email guardian hash, drag-and-drop a raw `.eml` (or load a verified sample `.eml` with one click), inspect parsed `DKIM-Signature` tags (`d=`, `s=`, `bh=`, `h=`) and RSA-2048 key anchor, initiate live on-chain `crypto/modexp` recovery, and demonstrate live Passkey veto.
    - **View 5 — Builder SDK & Live Gas Table:** Copy-paste Gno snippets for `p/p256`, `p/webauthn`, `p/rsa`, `p/dkim`, and `r/signet` integration.
- **Acceptance Criteria:**
  - End-to-end live test passes on **desktop Chrome/Edge AND a real smartphone browser** (no Adena installed).
  - Judge Sandbox completes Create Account → Verified Send → SignetBoard Post+Tip on live `onyx-1` with clickable GnoScan + `gnoweb` links.
  - Lighthouse accessibility ≥ 90, zero console errors, responsive mobile layout with native touch ergonomics.
- **Rubric Alignment:** User Appeal (20%), Docs & Demo (20%).

---

### Phase 5 — Adversarial Security Audit, Edge Cases & Gas Hardening (Dec 15–16)
**Goal:** Try to break every cryptographic and protocol assumption before the judges do, and visibly handle every failure mode.

- **Deliverables:**
  - Execute full adversarial test matrix (both unit tests and live Onyx browser tests):
    1. **Tampered Relayer Payload:** Modify recipient or amount by 1 `ugnot` after Passkey signing → Onyx rejects with explicit signature verification error; UI displays clear cryptographic mismatch explanation.
    2. **Replay Attack:** Re-submit a previously accepted WebAuthn assertion → Onyx rejects (`nonce mismatch`).
    3. **Spending Cap Breach:** Attempt a single-key transfer above the account's policy cap → blocked on-chain with exact cap reason; prompts 2nd Passkey co-signature.
    4. **High-S & Malformed DER Signatures:** Confirm `p/p256` and `p/webauthn` reject every Wycheproof negative vector.
    5. **DKIM Forgery & Veto:** Tamper 1 character in the `.eml` Subject or From header → `p/dkim` rejects; initiate valid DKIM recovery and veto it live with the original Passkey → recovery cleanly cancelled.
    6. **Relayer Offline Escape Hatch:** Confirm a user can always submit their Passkey assertion directly via Adena or `gnokey` with zero dependency on our hosted relayer.
  - Measure and lock final Onyx gas table in `proof/gas-benchmarks.md` (`CreateAccount`, `ExecuteSendWithPasskey`, `ExecuteAction` to `signetboard`, `InitiateDKIMRecovery`, `Render()`).
- **Acceptance Criteria:**
  - Zero unresolved critical or medium findings.
  - All failure modes produce clean, deterministic error messages on-chain and in the UI.
  - All gas measurements verified directly against live `onyx-1` transaction receipts.
- **Rubric Alignment:** Technical Quality (40%).

---

### Phase 6 — Judge-Grade Documentation & Repo Polish (Dec 16)
**Goal:** Make a Gno.land core engineer understand Signet's depth, verify every claim, and test it themselves within 60 seconds of opening the repo.

- **Deliverables:**
  - Public GitHub repository (`github.com/<user>/signet`) with clean, meaningful commit history inside the hackathon window.
  - Comprehensive `README.md` containing:
    - 14-word tagline + live URLs (Vercel app, Onyx `gnoweb` links for `r/signet`, `r/signetboard`, and all four `/p/` packages).
    - Quick-start "Try With Your Own TouchID in 15 Seconds" box for judges.
    - Architecture diagram & Gno `v1.8.1` deep-dive (`cur.Sub()` + `crypto/modexp` + pure-Gno P-256 Solinas/Shamir math).
    - Measured Onyx gas table (real numbers from `proof/gas-benchmarks.md`).
    - Verified Onyx TX receipts table (Create, Send, Cross-Realm Post+Tip, Multi-Device, DKIM Recovery, Passkey Veto).
    - Transparent DKIM Trust Model section (explaining DNSSEC vs auditable on-chain selector anchors for Gmail/Outlook/Proton without overclaiming).
    - Copy-paste 3-line developer integration snippets for `p/p256`, `p/webauthn`, `p/rsa`, `p/dkim`, and `r/signet`.
- **Acceptance Criteria:**
  - Every single link in `README.md` resolves live (Onyx `gnoweb`, GnoScan TXs, Vercel app, GitHub source).
  - Clean `gnoweb` presentation verified visually via screenshot on `https://onyx.testnets.gno.land/`.
- **Rubric Alignment:** Docs & Demo (20%).

---

### Phase 7 — Demo Video, Pre-Submission Gate & DoraHacks Submit (Dec 16–17)
**Goal:** Produce an unforgettable <90-second 1080p demo video and submit cleanly with 13+ hours to spare.

- **Demo Storyboard (80 seconds total):**
  - `0:00–0:15` — Clean browser (no Adena extension) → tap **Create Account with TouchID** → real Onyx `g1...` address (`cur.Sub`) + starter GNOT live.
  - `0:15–0:35` — ★ Tap **Post & Tip 1 GNOT on SignetBoard** → TouchID biometric prompt → live Onyx GnoVM P-256 WebAuthn verification → GnoScan TX receipt + post live on `r/signetboard`.
  - `0:35–0:55` — ★ **"Lost your phone?"** → drop real DKIM-signed Gmail `.eml` → live Onyx `crypto/modexp` RSA-2048 DKIM verification → timelocked recovery initiated (and show Passkey veto).
  - `0:55–1:10` — Open Onyx `gnoweb` directly (zero frontend) → inline pure-Gno SVG key-ring telemetry, P-256 `(X, Y)`, `UV=1/UP=1`, gas table.
  - `1:10–1:20` — Show the 4 reusable `/p/` libraries (`p/p256`, `p/webauthn`, `p/rsa`, `p/dkim`) + live URL inviting judges to test with their own device.
- **Pre-Submission Compliance Checklist (`BRIEF.md`):**
  - [ ] Name does NOT start with `"Gno"` (`Signet`).
  - [ ] Live Onyx testnet deployment links included & verified enabled by `gpao` (by Dec 16 01:00 UTC, for the GNOT batch).
  - [ ] **Mainnet `gnoland-1` deployment live, from the same deployer address as Onyx.**
  - [ ] **BUIDL Details begin with `Mainnet deployment link: https://gno.land/r/<g1addr>/signet` and `Mainnet realm or package path: gno.land/r/<g1addr>/signet`.**
  - [ ] Demo video, README links and web app all point to mainnet, not Onyx.
  - [ ] Public code repository with real Gno packages & realms (no mocks/stubs on demo path).
  - [ ] Clear `README.md` + short DoraHacks description + 1080p demo video (< 90s).
  - [ ] Submitted before **`2026-12-17 12:00 UTC`** (13+ hours before `2026-12-18 01:00 UTC`).

---

## 5. Claims-to-Proof Matrix

| Claim in Pitch / README | Proven By |
|---|---|
| "First pure-Gno NIST P-256 (`secp256r1`) & W3C WebAuthn verifier on Gno.land" | P1 (`p/p256`, `p/webauthn`, NIST FIPS 186-4 + Wycheproof test pass, live Onyx deployment) |
| "Isolated real `g1...` address per Passkey account via Gno v1.8.1 `cur.Sub()`" | P0 + P3 (`TestSubRealmIsolation`, live GnoScan balance on derived `g1...` sub-address) |
| "Sign & transact on Gno.land with TouchID/FaceID — zero Adena, zero seed phrase" | P4 live Vercel app + real mobile & desktop Onyx TX receipts in `proof/tx-receipts.md` |
| "Untrusted relayer cannot tamper with amount, target, or fee" | P3 + P5 (`TestTamperedRecipientRejected`, `TestRelayerFeeCapEnforced`, live UI failure demo) |
| "Trustless on-chain RSA-2048 DKIM email recovery powered by v1.8.1 `crypto/modexp`" | P2 + P3 (`p/rsa`, `p/dkim`, real Gmail `.eml` test fixture, live Onyx recovery & veto TXs) |
| "Composable across realms: other realms accept Passkey accounts out of the box" | P3 (`r/signetboard` importing `r/signet` + live cross-realm Post & Tip TXs on Onyx) |
| "Works natively in `gnoweb` with zero frontend" | P3 + P6 (`vm/qrender` inline SVG key-ring & telemetry under 50% query gas limit) |
| "Exact measured verification gas published honestly" | P0 + P5 (`proof/gas-benchmarks.md` from live `onyx-1` receipts) |

---

## 6. Explicit Non-Goals (Scope Discipline)

To guarantee 100% polish and zero half-baked features within 7 days, we are explicitly **NOT** building:
- Custom GRC20 DEX/swap routing inside Signet (native `ugnot` transfers + clean `ActionTarget` cross-realm bus prove full generality cleanly).
- ZK email hiding (zk-email Groth16 circuits) — salted guardian hashes protect email privacy at registration, and a recovery email only needs a fresh empty recovery subject, keeping private inbox data off-chain.
- Full ICANN DNSSEC chain verifier on Day 1 (clean auditable DKIM selector anchors handle Gmail/Outlook/iCloud/Proton today, since Gmail itself does not sign DNSSEC; DNSSEC verification is reserved for the Month-1 mainnet retention release).
- Native iOS/Android app store binaries (mobile Safari & Android Chrome WebAuthn works natively with zero install).
- ~~Mainnet `gnoland-1` deployment before judging~~ **Removed 2026-12-14:** a mainnet deployment is now **required** before the deadline (see Section 0).

---

## 7. Post-Hackathon Retention Pool Roadmap ($8,000 Total Target for 1st Place)

Winning 1st Place unlocks `$2,000` upfront + up to `$2,000` at Month 3 + `$4,000` at Month 6:
- **Month 1:** (All packages and realms are already live on `gnoland-1` from the hackathon.) Ship monthly releases on mainnet; publish TypeScript `@signet-gno/sdk` for one-line Passkey integration in any Gno web app.
- **Month 2:** Add permissionless DNSSEC RRSIG verification (`p/dnssec`) for DNSSEC-enabled domains (`proton.me`, `fastmail.com`, `.edu`, `.org`) alongside community-governed selector updates; integrate with 2+ external Gno.land ecosystem realms/dApps (meeting the **"at least one other project imports or uses it"** criterion).
- **Month 3–6:** Open-source multi-relayer fee market, native GRC20 gas-fee reimbursement, and session-key hybrid support as Gno's native account sessions mature — scaling past 100+ unique mainnet Passkey addresses and 1,500+ direct realm transactions.
