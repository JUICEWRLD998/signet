package p0subprobe

import (
	"chain"
	"chain/banker"
	"testing"
)

func TestSubRealmCustodyAndCrossIdentity(cur realm, t *testing.T) {
	bob := address("g1us8428u2a5satrlxzagqqa5m6vmuze025anjlj")

	subID := "acct-1"
	subAddr := DeriveAccountAddr(subID)
	if subAddr == "" {
		t.Fatalf("empty subAddr")
	}

	// 1. Fund the sub-account's isolated g1... address directly
	testing.IssueCoins(subAddr, chain.NewCoins(chain.NewCoin("ugnot", 5_000_000)))
	if got := AccountBalance(subID); got != 5_000_000 {
		t.Fatalf("expected sub-account balance 5000000, got %d", got)
	}

	// 2. Call SendFromSubAccount -> subAddr sends 1_250_000 ugnot directly via BankerTypeRealmSend on cur.Sub
	SendFromSubAccount(cur, subID, bob, 1_250_000)

	if got := AccountBalance(subID); got != 3_750_000 {
		t.Fatalf("expected sub-account remaining 3750000, got %d", got)
	}
	rb := banker.NewReadonlyBanker()
	if got := rb.GetCoin(bob, "ugnot"); got != 1_250_000 {
		t.Fatalf("expected bob balance 1250000, got %d", got)
	}

	// 3. Verify cross-realm identity presentation via cross(sub)
	CallObserver(cur, subID)
	if LastObservedAddr != subAddr {
		t.Fatalf("observer addr mismatch: got %s want %s", LastObservedAddr, subAddr)
	}
	wantPkgPath := PkgPath + "#" + subID
	if LastObservedPkgPath != wantPkgPath {
		t.Fatalf("observer pkgpath mismatch: got %s want %s", LastObservedPkgPath, wantPkgPath)
	}
	if LastObservedSubpath != subID {
		t.Fatalf("observer subpath mismatch: got %s want %s", LastObservedSubpath, subID)
	}

	// 4. Verify untrusted callee CANNOT mint a banker for cur.Previous() (sub-account custody is safe!)
	if !CallMaliciousObserver(cur, subID) {
		t.Fatalf("SECURITY FAILURE: malicious observer minted banker for sub-account!")
	}
}
