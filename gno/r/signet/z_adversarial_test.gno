package signet

import (
	"chain"
	"math"
	"strings"
	"testing"
)

type reentrantTarget struct {
	attempted bool
	blocked   bool
}

func (rt *reentrantTarget) OnSignetAction(cur realm, action, payload string) string {
	rt.attempted = true
	// Verify CurrentActionAmount reflects exact attached ugnot during execution
	if CurrentActionAmount() != 0 {
		panic("unexpected non-zero CurrentActionAmount in 0-ugnot action")
	}
	func() {
		defer func() {
			if r := recover(); r != nil {
				if s, ok := r.(string); ok && strings.Contains(s, "reentrant call rejected") {
					rt.blocked = true
				}
			}
		}()
		ExecuteSendWithPasskey(
			cur, "adv-reent", "k1", tBobAddr, 1000, "reenter",
			tSend0AD, tSend0CD, tSend0Sig, 0, 0, tDeadline,
		)
	}()
	return "ok"
}

func TestAdversarialOverflowAndNegativeFee(cur realm, t *testing.T) {
	setMainnetCtx(100)
	CreateAccount(
		cur, "adv-ovf", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
		"Overflow Guard Key", true, 500_000, 1_000_000, false,
	)

	// 1. int64 overflow in amountUgnot + relayerFee must panic BEFORE spend cap check
	assertPanicsContains(t, "overflow", func() {
		ExecuteSendWithPasskey(
			cur, "adv-ovf", "k1", tBobAddr, math.MaxInt64-10, "ovf",
			tSend0AD, tSend0CD, tSend0Sig, 100, 100, tDeadline,
		)
	})

	// 2. Negative relayerFee must panic BEFORE spend cap check
	assertPanicsContains(t, "relayerFee", func() {
		ExecuteSendWithPasskey(
			cur, "adv-ovf", "k1", tBobAddr, 600_000, "negfee",
			tSend0AD, tSend0CD, tSend0Sig, 100_000, -200_000, tDeadline,
		)
	})

	// 3. Expired deadlineHeight must panic
	setMainnetCtx(tDeadline + 1)
	assertPanicsContains(t, "expired", func() {
		ExecuteSendWithPasskey(
			cur, "adv-ovf", "k1", tBobAddr, 100_000, "expired",
			tSend0AD, tSend0CD, tSend0Sig, 0, 0, tDeadline,
		)
	})
	setMainnetCtx(100)
}

func TestAdversarialMultiSigDuplicateKeyRejected(cur realm, t *testing.T) {
	setMainnetCtx(100)
	CreateAccount(
		cur, "adv-dup", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
		"Primary", true, 500_000, 1_000_000, false,
	)

	// Passing the same key "k1,k1" twice to fake a 2-of-2 quorum must panic immediately
	assertPanicsContains(t, "duplicate Passkey", func() {
		ExecuteMultiSig(
			cur, "adv-dup", "k1,k1", tBobAddr, 800_000, "dup",
			tMS2K1AD+","+tMS2K1AD,
			tMS2K1CD+"||SIGNET||"+tMS2K1CD,
			tMS2K1Sig+","+tMS2K1Sig,
			0, 0, tDeadline,
		)
	})
}

func TestAdversarialThresholdGovernanceEscalationBlocked(cur realm, t *testing.T) {
	setMainnetCtx(100)
	CreateAccount(
		cur, "adv-gov", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
		"Primary", true, 500_000, 1_000_000, false,
	)
	acct := mustGetAccount("adv-gov")
	// Simulate an account configured with 2-of-2 multi-sig threshold
	acct.Policy.Threshold = 2

	// Single stolen key must NOT be able to downgrade Threshold back to 1
	assertPanicsContains(t, "UpdatePolicyMultiSig", func() {
		UpdatePolicy(
			cur, "adv-gov", "k1", tSend0AD, tSend0CD, tSend0Sig,
			1, 0, DefaultWindowBlocks, 0, true, 0, 0, tDeadline,
		)
	})

	// Single stolen key must NOT be able to enroll a rogue key
	assertPanicsContains(t, "multi-sig governance", func() {
		AddPasskey(
			cur, "adv-gov", "k1", tSend0AD, tSend0CD, tSend0Sig,
			tK2Cred, tK2PubX, tK2PubY, tRPIDHash, tOrigin, "Rogue",
			0, 0, tDeadline,
		)
	})

	// Single stolen key must NOT be able to set an attacker's DKIM guardian
	assertPanicsContains(t, "multi-sig governance", func() {
		SetGuardianHash(
			cur, "adv-gov", "k1", tSend0AD, tSend0CD, tSend0Sig,
			tGHash, "salt1234", 50, 0, 0, tDeadline,
		)
	})
}

func TestAdversarialOffCurveAndMalformedInputs(cur realm, t *testing.T) {
	setMainnetCtx(100)

	// 1. Off-curve point (pubY flipped by +1) must be rejected on CreateAccount
	badPubY := "030f0014a3fe18c017b5b61320070a6fc06be3bbaba3749545d44f6117c3a385"
	assertPanicsContains(t, "invalid P-256 public key", func() {
		CreateAccount(
			cur, "adv-curve", tK1Cred, tK1PubX, badPubY, tRPIDHash, tOrigin,
			"Off-Curve", true, 0, 0, false,
		)
	})

	// 2. Path traversal / uppercase / leading dash accountIDs rejected
	for _, badID := range []string{"../evil", "Alice", "-leading", "trailing-", "a b", ""} {
		assertPanicsContains(t, "accountID", func() {
			CreateAccount(
				cur, badID, tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
				"BadID", true, 0, 0, false,
			)
		})
	}

	// 3. Oversized label (>48 chars) and oversized credID (>256 chars) rejected
	assertPanicsContains(t, "label too long", func() {
		CreateAccount(
			cur, "adv-lbl", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
			strings.Repeat("x", 49), true, 0, 0, false,
		)
	})
	assertPanicsContains(t, "credIDHex", func() {
		CreateAccount(
			cur, "adv-cred", strings.Repeat("a", 258), tK1PubX, tK1PubY, tRPIDHash, tOrigin,
			"LongCred", true, 0, 0, false,
		)
	})
}

func TestAdversarialDKIMTamperAndPrematureFinalize(cur realm, t *testing.T) {
	setMainnetCtx(200)
	prevAdmin := admin
	admin = cur.Previous().Address()
	defer func() { admin = prevAdmin }()
	RegisterDKIMAnchor(cur, "gmail.com", "test2026", "rsa-sha256", tDKIMSPKI, "audit test key", true)

	// Ensure account "alice" exists with guardian armed for this isolated check
	if !AccountExists("alice") {
		CreateAccount(
			cur, "alice", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
			"Alice Primary", true, 500_000, 1_000_000, false,
		)
		acct := mustGetAccount("alice")
		acct.Recovery.GuardianHash = decodeHash32(tGHash, "gHash")
		acct.Recovery.GuardianSalt = "signet-salt-42"
		acct.Recovery.TimelockBlocks = 50
	} else {
		acct := mustGetAccount("alice")
		clearPendingRecovery(&acct.Recovery)
		acct.Recovery.GuardianHash = decodeHash32(tGHash, "gHash")
		acct.Recovery.GuardianSalt = "signet-salt-42"
		acct.Recovery.TimelockBlocks = 50
	}

	// 1. Tamper 1 char in signed Subject -> DKIM RSA-2048 signature MUST reject
	tamperedSubject := strings.Replace(tEMLFinalize, "SIGNET-RECOVER alice", "SIGNET-RECOVER alicf", 1)
	assertPanicsContains(t, "DKIM cryptographic verification failed", func() {
		InitiateDKIMRecovery(
			cur, "alice", tamperedSubject, tK3Cred, tK3PubX, tK3PubY, tRPIDHash, tOrigin, "Attacker",
		)
	})

	// 2. Tamper 1 char in body -> bh= body hash mismatch MUST reject
	tamperedBody := strings.Replace(tEMLFinalize, "final-002", "final-003", 1)
	assertPanicsContains(t, "DKIM cryptographic verification failed", func() {
		InitiateDKIMRecovery(
			cur, "alice", tamperedBody, tK3Cred, tK3PubX, tK3PubY, tRPIDHash, tOrigin, "Attacker",
		)
	})

	// 3. Inject unsigned duplicate From: header -> p/dkim anti-spoofing MUST reject
	spoofedFrom := "From: attacker@evil.com\r\n" + tEMLFinalize
	assertPanicsContains(t, "unsigned duplicate", func() {
		InitiateDKIMRecovery(
			cur, "alice", spoofedFrom, tK3Cred, tK3PubX, tK3PubY, tRPIDHash, tOrigin, "Attacker",
		)
	})

	// 4. Premature FinalizeRecovery before UnlockHeight MUST reject
	acct := mustGetAccount("alice")
	acct.Recovery.Pending = true
	acct.Recovery.PendingCredIDHex = tK3Cred
	acct.Recovery.PendingPubX = decodeHexExact(tK3PubX, 32, "pubX")
	acct.Recovery.PendingPubY = decodeHexExact(tK3PubY, 32, "pubY")
	acct.Recovery.PendingRPIDHash = decodeHash32(tRPIDHash, "rp")
	acct.Recovery.PendingOrigin = tOrigin
	acct.Recovery.PendingLabel = "Recovered"
	acct.Recovery.InitiatedHeight = 200
	acct.Recovery.UnlockHeight = 250

	setMainnetCtx(249)
	assertPanicsContains(t, "timelock still active", func() {
		FinalizeRecovery(cur, "alice")
	})

	// 5. After clearing pending recovery (simulating veto), FinalizeRecovery MUST reject
	clearPendingRecovery(&acct.Recovery)
	setMainnetCtx(260)
	assertPanicsContains(t, "no pending recovery", func() {
		FinalizeRecovery(cur, "alice")
	})
}

func TestAdversarialPauseHaltAndSVGEscaping(cur realm, t *testing.T) {
	setMainnetCtx(100)
	// Test SVG & Markdown escaping on hostile label
	CreateAccount(
		cur, "adv-xss", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
		`<script>alert("x")</script>|pipe`, true, 0, 0, false,
	)
	acct := mustGetAccount("adv-xss")
	svg := RenderKeyRingSVG(acct, 0)
	if strings.Contains(svg, "<script>") {
		t.Fatalf("SVG failed to escape <script> tag: %s", svg)
	}
	if !strings.Contains(svg, "&lt;script&gt;") {
		t.Fatalf("expected XML-escaped &lt;script&gt; in SVG")
	}
	md := Render("account/adv-xss")
	if strings.Contains(md, "|pipe |") {
		t.Fatalf("Markdown table failed to sanitize pipe in label")
	}

	// Emergency pause must block CreateAccount and surface successorPath
	prevAdmin := admin
	admin = cur.Previous().Address()
	SetSuccessorPath(cur, "gno.land/r/g1dz8e8jwywzx5q285pyu8kkx2yxfqfcckkun02y/signet_v2")
	SetPaused(cur, true)
	defer func() {
		SetPaused(cur, false)
		SetSuccessorPath(cur, "")
		admin = prevAdmin
	}()

	assertPanicsContains(t, "signet_v2", func() {
		CreateAccount(
			cur, "adv-paused", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
			"Paused", true, 0, 0, false,
		)
	})
	if !strings.Contains(Render(""), "PROTOCOL PAUSED") {
		t.Fatalf("expected Render() to display PROTOCOL PAUSED banner")
	}
}

func TestAdversarialReentrancyGuard(cur realm, t *testing.T) {
	setMainnetCtx(100)
	prevAdmin := admin
	admin = cur.Previous().Address()
	defer func() { admin = prevAdmin }()
	rt := &reentrantTarget{}
	RegisterActionTarget(cur, "reent-probe", "Reentrancy probe", rt)

	// Invoke directly via internal inAction simulation to confirm reentrancy guard blocks ExecuteSendWithPasskey
	CreateAccount(
		cur, "adv-reent", tK1Cred, tK1PubX, tK1PubY, tRPIDHash, tOrigin,
		"Reent", true, 500_000, 1_000_000, false,
	)
	inAction = true
	activeActionAmount = 0
	res := rt.OnSignetAction(cur, "PROBE", "")
	inAction = false
	activeActionAmount = 0

	if res != "ok" || !rt.attempted || !rt.blocked {
		t.Fatalf("expected reentrant call to be attempted and blocked (attempted=%v blocked=%v)", rt.attempted, rt.blocked)
	}
	if CurrentActionAmount() != 0 {
		t.Fatalf("expected CurrentActionAmount() == 0 outside action")
	}
	_ = chain.PackageAddress(PkgPath)
}
