# Signet — DoraHacks Submission Pack & Demo Storyboard

> **Deadlines:**
> - Organizer free mainnet GNOT batch #2 screening cutoff: **`2026-12-16 01:00 UTC`** (batch sent ~`2026-12-16 13:00 UTC`)
> - Final submission deadline: **`2026-12-18 01:00 UTC`** (target final lock before **`2026-12-17 12:00 UTC`**)

---

## 1. Mandatory DoraHacks BUIDL Details (Top Lines — Do Not Reorder)

```text
Mainnet deployment link: https://gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet
Mainnet realm or package path: gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet
```

### BUIDL Name
`Signet` *(does NOT start with "Gno")*

### Tagline (14 words)
`Seedless Passkey Smart Accounts on Gno.land: sign with TouchID, recover with Gmail — zero extensions.`

### Short Description (Paste Below the Two Mandatory Mainnet Lines)

Signet brings hardware-backed W3C WebAuthn Passkeys (NIST P-256 / `secp256r1`), per-account isolated native `g1...` custody via Gno `v1.8.1` `cur.Sub()`, untrusted gasless relaying, multi-device M-of-N spending policies, cross-realm composability (`r/signetboard`), and trustless on-chain RSA-2048/Ed25519 DKIM email recovery (`crypto/modexp`) to Gno.land.

**Key Technical Achievements:**
- **4 Reusable Pure-Gno `/p/` Crypto Libraries:** `p/p256` (4-Slice Comb NIST P-256 at `440.7M` gas — 4.17× faster than naive Shamir), `p/webauthn` (strict W3C WebAuthn L2 + canonical low-S DER), `p/rsa` (Bleichenbacher-proof RFC 8017 RSA-2048 via `crypto/modexp` at `1.01M` gas), and `p/dkim` (RFC 6376 `relaxed`/`simple` + Ed25519).
- **Per-Account `cur.Sub()` Native Custody:** Every Passkey vault derives its own real `g1...` address and isolated bank balance with zero cross-account pooling.
- **Zero-Trust Gasless Relayer & Escape Hatch:** Every transaction signs a domain-separated `SIGNET_V1` challenge binding chain ID, realm path, nonce, recipient, amount, fee cap, and block deadline; users can also submit directly via `gnokey` or Adena.
- **Native `gnoweb` Presentation:** Pure-Gno inline SVG Key-Ring and WebAuthn telemetry (`UV=1`, `UP=1`, `(X, Y)`) under `0.8%` of block gas (`22.6M` gas across all 3 views).
- **23/23 Automated Tests Passing** including NIST RFC 6979, Wycheproof, Bleichenbacher, DKIM header smuggling, multi-sig governance escalation, and cross-realm reentrancy suites (`proof/security-audit.md`).

**Onyx Testnet (`onyx-1`) GPAS `passed` Links (Same Deployer `g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y`):**
- `https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet`
- `https://onyx.testnets.gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signetboard`
- `https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/p256`
- `https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/webauthn`
- `https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/rsa`
- `https://onyx.testnets.gno.land/p/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/dkim`

**GitHub Repository:** `https://github.com/JUICEWRLD998/signet`

---

## 2. 80-Second Demo Video Storyboard (1080p, < 90s)

- **`0:00–0:15` — Zero-Extension Passkey Onboarding:** Open clean browser (show Extensions bar: no Adena installed) on the live Signet app (`Mainnet`). Tap **Create with Passkey** → TouchID / Windows Hello prompt → live `g1...` isolated `cur.Sub()` address + starter `ugnot` grant appear in <5s.
- **`0:15–0:35` — Composable Cross-Realm Post & 1-Tap TouchID Tip:** Switch to **SignetBoard** → type a Guild Wall message → tap **Sign & Post** → biometric prompt → show live GnoVM P-256 WebAuthn verification + TX hash + 1-tap `0.1 GNOT` tip. (Bonus 3-second flash: tap **Tamper +1 `ugnot`** in **Vault** to prove the untrusted relayer cannot modify a single `ugnot`.)
- **`0:35–0:55` — Trustless On-Chain RSA-2048 DKIM Email Recovery + Veto:** Switch to **Recovery** → drop a real `.eml` file → show live on-chain `crypto/modexp` RSA-2048 DKIM verification (`1.01M` gas) initiating timelocked recovery → tap **Veto with Passkey** to prove an active Passkey instantly cancels an unauthorized recovery.
- **`0:55–1:10` — Pure-Gno Native `gnoweb` (Zero Frontend):** Open `https://gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet:account/<id>` directly → show the pure-Gno inline SVG Key-Ring, P-256 `(X, Y)`, `UV=1/UP=1`, and `:dkim` registry.
- **`1:10–1:20` — 4 Reusable `/p/` Libraries & Judge CTA:** Switch to **SDK & Gas** → flash the `4.17×` gas chart (`1.84B → 441M` gas) and the 4 live `/p/` packages (`p256`, `webauthn`, `rsa`, `dkim`), inviting judges to try with their own TouchID.

---

## 3. Pre-Submission Compliance Gate

- [x] Project name (`Signet`) does NOT start with `"Gno"`.
- [x] All 6 packages & realms live on Onyx (`onyx-1`) and verified GPAS `passed` (`proof/tx-receipts.md`).
- [x] Phase 5 security audit complete (`proof/security-audit.md`) & all 23/23 Gno tests PASS.
- [x] Web app builds cleanly (`tsc -b && vite build`, `tsc -p tsconfig.api.json`) and passes visual audit (`0 FAIL, 0 WARN`).
- [ ] Run `./scripts/wire-deployment.sh onyx signet-deployer g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y 10000000` to activate Onyx `signetboard` & Sponsor Pool.
- [ ] Submit initial DoraHacks BUIDL before **`2026-12-16 01:00 UTC`** to receive organizer free mainnet GNOT batch #2 (or self-fund `g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y` on `gnoland-1`).
- [ ] Deploy all 6 hardened packages/realms to Mainnet (`gnoland-1`) from the **exact same deployer address** via `./scripts/deploy-mainnet.sh signet-deployer g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y --broadcast`.
- [ ] Run `./scripts/wire-deployment.sh mainnet signet-deployer g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y 2000000` and record all mainnet TX hashes in `proof/tx-receipts.md`.
- [ ] Deploy `web/` to Vercel with `RELAYER_MNEMONIC` and `VITE_DEFAULT_NETWORK=mainnet`.
- [ ] Record <90s 1080p demo video on live **Mainnet**, verify all links resolve, and lock DoraHacks submission before **`2026-12-17 12:00 UTC`**.
