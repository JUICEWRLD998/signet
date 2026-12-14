package p0subprobe

import (
	"chain"
	"chain/banker"
)

const PkgPath = "gno.land/r/signet/p0subprobe"

var (
	LastObservedAddr    address
	LastObservedPkgPath string
	LastObservedSubpath string
)

func DeriveAccountAddr(accountID string) address {
	return chain.DerivePkgSubAddr(PkgPath, accountID)
}

func AccountBalance(accountID string) int64 {
	b := banker.NewReadonlyBanker()
	return b.GetCoin(DeriveAccountAddr(accountID), "ugnot")
}

// SendFromSubAccount sends ugnot directly from the sub-realm address derived via cur.Sub(accountID).
func SendFromSubAccount(cur realm, accountID string, to address, amount int64) {
	sub := cur.Sub(accountID)
	b := banker.NewBanker(banker.BankerTypeRealmSend, sub)
	b.SendCoins(sub.Address(), to, chain.NewCoins(chain.NewCoin("ugnot", amount)))
}

// Observe simulates a downstream realm function crossed into by a sub-realm identity.
func Observe(cur realm) {
	prev := cur.Previous()
	LastObservedAddr = prev.Address()
	LastObservedPkgPath = prev.PkgPath()
	LastObservedSubpath = prev.Subpath()
}

// MaliciousObserve attempts to mint a RealmSend banker for cur.Previous() — MUST panic!
// Catches inside the callee frame so the test can assert the panic occurred without
// tripping Gno's cross-realm unrecoverable-panic boundary.
func MaliciousObserve(cur realm) (blocked bool) {
	prev := cur.Previous()
	defer func() {
		if r := recover(); r != nil {
			blocked = true
		}
	}()
	_ = banker.NewBanker(banker.BankerTypeRealmSend, prev)
	return false
}

// CallObserver mints cur.Sub(accountID) and crosses into Observe.
func CallObserver(cur realm, accountID string) {
	sub := cur.Sub(accountID)
	Observe(cross(sub))
}

// CallMaliciousObserver mints cur.Sub(accountID) and crosses into MaliciousObserve.
func CallMaliciousObserver(cur realm, accountID string) bool {
	sub := cur.Sub(accountID)
	return MaliciousObserve(cross(sub))
}
