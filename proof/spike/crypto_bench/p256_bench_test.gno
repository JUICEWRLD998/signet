package p0bench

import (
	"crypto/modexp"
	"encoding/binary"
	"testing"
)

// fe represents a field element mod p in 8 little-endian 32-bit limbs (stored in uint64).
type fe [8]uint64

// P-256 prime p = 2^256 - 2^224 + 2^192 + 2^96 - 1
var feP = fe{
	0xffffffff, 0xffffffff, 0xffffffff, 0x00000000,
	0x00000000, 0x00000000, 0x00000001, 0xffffffff,
}

// P-256 generator G
var (
	p256Gx = feFromBytes(mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"))
	p256Gy = feFromBytes(mustHex("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"))
)

func feFromBytes(b []byte) fe {
	var out fe
	out[7] = uint64(binary.BigEndian.Uint32(b[0:4]))
	out[6] = uint64(binary.BigEndian.Uint32(b[4:8]))
	out[5] = uint64(binary.BigEndian.Uint32(b[8:12]))
	out[4] = uint64(binary.BigEndian.Uint32(b[12:16]))
	out[3] = uint64(binary.BigEndian.Uint32(b[16:20]))
	out[2] = uint64(binary.BigEndian.Uint32(b[20:24]))
	out[1] = uint64(binary.BigEndian.Uint32(b[24:28]))
	out[0] = uint64(binary.BigEndian.Uint32(b[28:32]))
	return out
}

func feIsZero(a *fe) bool {
	return (a[0] | a[1] | a[2] | a[3] | a[4] | a[5] | a[6] | a[7]) == 0
}

func feEqual(a, b *fe) bool {
	return a[0] == b[0] && a[1] == b[1] && a[2] == b[2] && a[3] == b[3] &&
		a[4] == b[4] && a[5] == b[5] && a[6] == b[6] && a[7] == b[7]
}

// feSubP subtracts p if a >= p (canonicalizes a in [0, 2p-1] to [0, p-1]).
func feCanon(a *fe) {
	// Compare a >= p
	if a[7] < feP[7] {
		return
	}
	// Try subtracting p
	var t [8]uint64
	var borrow int64
	for i := 0; i < 8; i++ {
		diff := int64(a[i]) - int64(feP[i]) + borrow
		t[i] = uint64(diff & 0xffffffff)
		borrow = diff >> 32
	}
	if borrow == 0 {
		*a = t
	}
}

func feAdd(out, a, b *fe) {
	var c uint64
	s := a[0] + b[0]
	out[0] = s & 0xffffffff
	c = s >> 32
	s = a[1] + b[1] + c
	out[1] = s & 0xffffffff
	c = s >> 32
	s = a[2] + b[2] + c
	out[2] = s & 0xffffffff
	c = s >> 32
	s = a[3] + b[3] + c
	out[3] = s & 0xffffffff
	c = s >> 32
	s = a[4] + b[4] + c
	out[4] = s & 0xffffffff
	c = s >> 32
	s = a[5] + b[5] + c
	out[5] = s & 0xffffffff
	c = s >> 32
	s = a[6] + b[6] + c
	out[6] = s & 0xffffffff
	c = s >> 32
	s = a[7] + b[7] + c
	out[7] = s & 0xffffffff
	c = s >> 32

	if c != 0 {
		// Subtract p (i.e., add 2^256 - p = 2^224 - 2^192 - 2^96 + 1)
		// Since sum = out + 2^256, out + (2^256 - p) is in [0, p-1]
		var t0 int64 = int64(out[0]) + 1
		out[0] = uint64(t0 & 0xffffffff)
		k := t0 >> 32
		t1 := int64(out[1]) + k
		out[1] = uint64(t1 & 0xffffffff)
		k = t1 >> 32
		t2 := int64(out[2]) + k
		out[2] = uint64(t2 & 0xffffffff)
		k = t2 >> 32
		t3 := int64(out[3]) - 1 + k
		out[3] = uint64(t3 & 0xffffffff)
		k = t3 >> 32
		t4 := int64(out[4]) + k
		out[4] = uint64(t4 & 0xffffffff)
		k = t4 >> 32
		t5 := int64(out[5]) + k
		out[5] = uint64(t5 & 0xffffffff)
		k = t5 >> 32
		t6 := int64(out[6]) - 1 + k
		out[6] = uint64(t6 & 0xffffffff)
		k = t6 >> 32
		t7 := int64(out[7]) + 1 + k
		out[7] = uint64(t7 & 0xffffffff)
		return
	}
	feCanon(out)
}

func feSub(out, a, b *fe) {
	var borrow int64
	d := int64(a[0]) - int64(b[0])
	out[0] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[1]) - int64(b[1]) + borrow
	out[1] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[2]) - int64(b[2]) + borrow
	out[2] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[3]) - int64(b[3]) + borrow
	out[3] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[4]) - int64(b[4]) + borrow
	out[4] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[5]) - int64(b[5]) + borrow
	out[5] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[6]) - int64(b[6]) + borrow
	out[6] = uint64(d & 0xffffffff)
	borrow = d >> 32
	d = int64(a[7]) - int64(b[7]) + borrow
	out[7] = uint64(d & 0xffffffff)
	borrow = d >> 32

	if borrow != 0 {
		// Add p
		var c uint64
		s := out[0] + 0xffffffff
		out[0] = s & 0xffffffff
		c = s >> 32
		s = out[1] + 0xffffffff + c
		out[1] = s & 0xffffffff
		c = s >> 32
		s = out[2] + 0xffffffff + c
		out[2] = s & 0xffffffff
		c = s >> 32
		s = out[3] + c
		out[3] = s & 0xffffffff
		c = s >> 32
		s = out[4] + c
		out[4] = s & 0xffffffff
		c = s >> 32
		s = out[5] + c
		out[5] = s & 0xffffffff
		c = s >> 32
		s = out[6] + 1 + c
		out[6] = s & 0xffffffff
		c = s >> 32
		s = out[7] + 0xffffffff + c
		out[7] = s & 0xffffffff
	}
}

func feMul(out, a, b *fe) {
	// 8x8 schoolbook into 16 32-bit words
	var w [16]uint64
	for i := 0; i < 8; i++ {
		ai := a[i]
		var c uint64
		for j := 0; j < 8; j++ {
			prod := ai*b[j] + w[i+j] + c
			w[i+j] = prod & 0xffffffff
			c = prod >> 32
		}
		w[i+8] = c
	}
	feReduceSolinas(out, &w)
}

func feSqr(out, a *fe) {
	feMul(out, a, a)
}

func feReduceSolinas(out *fe, w *[16]uint64) {
	c0, c1, c2, c3 := int64(w[0]), int64(w[1]), int64(w[2]), int64(w[3])
	c4, c5, c6, c7 := int64(w[4]), int64(w[5]), int64(w[6]), int64(w[7])
	c8, c9, c10, c11 := int64(w[8]), int64(w[9]), int64(w[10]), int64(w[11])
	c12, c13, c14, c15 := int64(w[12]), int64(w[13]), int64(w[14]), int64(w[15])

	t0 := c0 + c8 + c9 - c11 - c12 - c13 - c14
	t1 := c1 + c9 + c10 - c12 - c13 - c14 - c15
	t2 := c2 + c10 + c11 - c13 - c14 - c15
	t3 := c3 + 2*c11 + 2*c12 + c13 - c15 - c8 - c9
	t4 := c4 + 2*c12 + 2*c13 + c14 - c9 - c10
	t5 := c5 + 2*c13 + 2*c14 + c15 - c10 - c11
	t6 := c6 + 3*c14 + 2*c15 + c13 - c8 - c9
	t7 := c7 + 3*c15 + c8 - c10 - c11 - c12 - c13

	// Propagate signed carries
	t1 += t0 >> 32
	t0 &= 0xffffffff
	t2 += t1 >> 32
	t1 &= 0xffffffff
	t3 += t2 >> 32
	t2 &= 0xffffffff
	t4 += t3 >> 32
	t3 &= 0xffffffff
	t5 += t4 >> 32
	t4 &= 0xffffffff
	t6 += t5 >> 32
	t5 &= 0xffffffff
	t7 += t6 >> 32
	t6 &= 0xffffffff
	k := t7 >> 32
	t7 &= 0xffffffff

	// Fold top carry k using 2^256 ≡ 2^224 - 2^192 - 2^96 + 1 (mod p)
	for k != 0 {
		t0 += k
		t3 -= k
		t6 -= k
		t7 += k

		t1 += t0 >> 32
		t0 &= 0xffffffff
		t2 += t1 >> 32
		t1 &= 0xffffffff
		t3 += t2 >> 32
		t2 &= 0xffffffff
		t4 += t3 >> 32
		t3 &= 0xffffffff
		t5 += t4 >> 32
		t4 &= 0xffffffff
		t6 += t5 >> 32
		t5 &= 0xffffffff
		t7 += t6 >> 32
		t6 &= 0xffffffff
		k = t7 >> 32
		t7 &= 0xffffffff
	}

	out[0] = uint64(t0)
	out[1] = uint64(t1)
	out[2] = uint64(t2)
	out[3] = uint64(t3)
	out[4] = uint64(t4)
	out[5] = uint64(t5)
	out[6] = uint64(t6)
	out[7] = uint64(t7)
	feCanon(out)
}

type jacPoint struct {
	x, y, z fe
}

// jacDouble computes R = 2*P in Jacobian coordinates using a = -3 optimization (dbl-2001-b).
func jacDouble(out, p *jacPoint) {
	if feIsZero(&p.z) || feIsZero(&p.y) {
		*out = jacPoint{}
		return
	}
	var delta, gamma, beta, alpha, t1, t2, x3, y3, z3 fe
	feSqr(&delta, &p.z)          // delta = Z^2
	feSqr(&gamma, &p.y)          // gamma = Y^2
	feMul(&beta, &p.x, &gamma)   // beta = X * gamma
	feSub(&t1, &p.x, &delta)     // X - delta
	feAdd(&t2, &p.x, &delta)     // X + delta
	feMul(&alpha, &t1, &t2)      // (X-delta)(X+delta)
	feAdd(&t1, &alpha, &alpha)   // 2*...
	feAdd(&alpha, &t1, &alpha)   // alpha = 3*(X-delta)*(X+delta)

	feSqr(&x3, &alpha)           // alpha^2
	feAdd(&t1, &beta, &beta)     // 2*beta
	feAdd(&t1, &t1, &t1)         // 4*beta
	feAdd(&t2, &t1, &t1)         // 8*beta
	feSub(&x3, &x3, &t2)         // X3 = alpha^2 - 8*beta

	// Z3 = (Y + Z)^2 - gamma - delta = 2*Y*Z
	feMul(&z3, &p.y, &p.z)
	feAdd(&z3, &z3, &z3)

	// Y3 = alpha*(4*beta - X3) - 8*gamma^2
	feSub(&t1, &t1, &x3)         // 4*beta - X3
	feMul(&y3, &alpha, &t1)
	feSqr(&t2, &gamma)           // gamma^2
	feAdd(&t2, &t2, &t2)         // 2*gamma^2
	feAdd(&t2, &t2, &t2)         // 4*gamma^2
	feAdd(&t2, &t2, &t2)         // 8*gamma^2
	feSub(&y3, &y3, &t2)

	out.x = x3
	out.y = y3
	out.z = z3
}

// jacAddMixed computes out = p + (qx, qy, 1) (madd-2007-bl).
func jacAddMixed(out, p *jacPoint, qx, qy *fe) {
	if feIsZero(&p.z) {
		out.x = *qx
		out.y = *qy
		out.z = fe{1}
		return
	}
	var z1z1, u2, s2, h, hh, i, j, r, v, t1, t2, x3, y3, z3 fe
	feSqr(&z1z1, &p.z)           // Z1Z1 = Z1^2
	feMul(&u2, qx, &z1z1)        // U2 = X2*Z1Z1
	feMul(&s2, qy, &p.z)
	feMul(&s2, &s2, &z1z1)       // S2 = Y2*Z1*Z1Z1
	feSub(&h, &u2, &p.x)         // H = U2 - X1
	feSub(&r, &s2, &p.y)         // r_raw = S2 - Y1
	if feIsZero(&h) {
		if feIsZero(&r) {
			jacDouble(out, p)
			return
		}
		*out = jacPoint{}
		return
	}
	feAdd(&r, &r, &r)            // r = 2*(S2 - Y1)
	feSqr(&hh, &h)               // HH = H^2
	feAdd(&i, &hh, &hh)
	feAdd(&i, &i, &i)            // I = 4*HH
	feMul(&j, &h, &i)            // J = H*I
	feMul(&v, &p.x, &i)          // V = X1*I

	feSqr(&x3, &r)               // r^2
	feSub(&x3, &x3, &j)          // r^2 - J
	feAdd(&t1, &v, &v)           // 2*V
	feSub(&x3, &x3, &t1)         // X3 = r^2 - J - 2*V

	feSub(&t1, &v, &x3)          // V - X3
	feMul(&y3, &r, &t1)          // r*(V - X3)
	feMul(&t2, &p.y, &j)         // Y1*J
	feAdd(&t2, &t2, &t2)         // 2*Y1*J
	feSub(&y3, &y3, &t2)         // Y3 = r*(V - X3) - 2*Y1*J

	// Z3 = 2*Z1*H
	feMul(&z3, &p.z, &h)
	feAdd(&z3, &z3, &z3)

	out.x = x3
	out.y = y3
	out.z = z3
}

// jacAdd computes out = p + q in Jacobian coordinates.
func jacAdd(out, p, q *jacPoint) {
	if feIsZero(&p.z) {
		*out = *q
		return
	}
	if feIsZero(&q.z) {
		*out = *p
		return
	}
	var z1z1, z2z2, u1, u2, s1, s2, h, i, j, r, v, t1, t2, x3, y3, z3 fe
	feSqr(&z1z1, &p.z)
	feSqr(&z2z2, &q.z)
	feMul(&u1, &p.x, &z2z2)
	feMul(&u2, &q.x, &z1z1)
	feMul(&s1, &p.y, &q.z)
	feMul(&s1, &s1, &z2z2)
	feMul(&s2, &q.y, &p.z)
	feMul(&s2, &s2, &z1z1)
	feSub(&h, &u2, &u1)
	feSub(&r, &s2, &s1)
	if feIsZero(&h) {
		if feIsZero(&r) {
			jacDouble(out, p)
			return
		}
		*out = jacPoint{}
		return
	}
	feAdd(&r, &r, &r)
	feAdd(&i, &h, &h)
	feSqr(&i, &i)
	feMul(&j, &h, &i)
	feMul(&v, &u1, &i)
	feSqr(&x3, &r)
	feSub(&x3, &x3, &j)
	feAdd(&t1, &v, &v)
	feSub(&x3, &x3, &t1)
	feSub(&t1, &v, &x3)
	feMul(&y3, &r, &t1)
	feMul(&t2, &s1, &j)
	feAdd(&t2, &t2, &t2)
	feSub(&y3, &y3, &t2)
	feMul(&z3, &p.z, &q.z)
	feMul(&z3, &z3, &h)
	feAdd(&z3, &z3, &z3)
	out.x = x3
	out.y = y3
	out.z = z3
}

// mulModN computes (a * b) mod n using modexp trick:
// Wait: we can do (a * b) mod n cleanly via ((a+b)^2 - (a-b)^2) or 4-call modexp, or pure schoolbook!
// Even simpler for P0: pure big-endian mod n via schoolbook OR native modexp!
// Wait: for scalar u1 = h * w mod n, u2 = r * w mod n, doing it via modexp takes ONLY 3 modexp calls:
// (a+b)^2 mod n - a^2 mod n - b^2 mod n = 2*a*b mod n! Let's test scalarMulModN!
func scalarAdd(a, b []byte) []byte {
	out := make([]byte, 33)
	var carry uint16
	for i := 31; i >= 0; i-- {
		s := uint16(a[i]) + uint16(b[i]) + carry
		out[i+1] = byte(s)
		carry = s >> 8
	}
	out[0] = byte(carry)
	return out
}

func scalarSubModN(a, b []byte) []byte {
	// a, b are 32-byte < n
	out := make([]byte, 32)
	var borrow int16
	for i := 31; i >= 0; i-- {
		d := int16(a[i]) - int16(b[i]) - borrow
		if d < 0 {
			d += 256
			borrow = 1
		} else {
			borrow = 0
		}
		out[i] = byte(d)
	}
	if borrow != 0 {
		var carry uint16
		for i := 31; i >= 0; i-- {
			s := uint16(out[i]) + uint16(p256NBytes[i]) + carry
			out[i] = byte(s)
			carry = s >> 8
		}
	}
	return out
}

func scalarDiv2ModN(a []byte) []byte {
	// If a is odd, add n (which is odd) so (a+n) is even, then shift right by 1
	tmp := make([]byte, 33)
	copy(tmp[1:], a)
	if tmp[32]&1 == 1 {
		var carry uint16
		for i := 31; i >= 0; i-- {
			s := uint16(tmp[i+1]) + uint16(p256NBytes[i]) + carry
			tmp[i+1] = byte(s)
			carry = s >> 8
		}
		tmp[0] = byte(carry)
	}
	out := make([]byte, 32)
	for i := 0; i < 32; i++ {
		out[i] = (tmp[i] << 7) | (tmp[i+1] >> 1)
	}
	return out
}

func scalarMulModN(a, b []byte) []byte {
	apb := scalarAdd(a, b)
	s1 := modexp.ModExp(apb, expTwo, p256NBytes)
	s2 := modexp.ModExp(a, expTwo, p256NBytes)
	s3 := modexp.ModExp(b, expTwo, p256NBytes)
	t := scalarSubModN(s1, s2)
	t = scalarSubModN(t, s3)
	return scalarDiv2ModN(t)
}

func getBit(b []byte, bit int) uint8 {
	// bit 255 = MSB (b[0] bit 7), bit 0 = LSB (b[31] bit 0)
	byteIdx := 31 - (bit >> 3)
	bitIdx := uint(bit & 7)
	return (b[byteIdx] >> bitIdx) & 1
}

// p256VerifyShamir verifies P-256 ECDSA using 1-bit Shamir's trick + projective X == r*Z^2 check.
func p256VerifyShamir(pubXBytes, pubYBytes, hashBytes, rBytes, sBytes []byte) bool {
	// w = s^-1 mod n via native modexp
	w := modexp.ModExp(sBytes, p256Nm2Bytes, p256NBytes)
	u1 := scalarMulModN(hashBytes, w)
	u2 := scalarMulModN(rBytes, w)

	qx := feFromBytes(pubXBytes)
	qy := feFromBytes(pubYBytes)

	// Precompute G + Q in Jacobian
	var gPt, gqPt jacPoint
	gPt.x = p256Gx
	gPt.y = p256Gy
	gPt.z = fe{1}
	jacAddMixed(&gqPt, &gPt, &qx, &qy)

	var acc jacPoint
	for bit := 255; bit >= 0; bit-- {
		if !feIsZero(&acc.z) {
			jacDouble(&acc, &acc)
		}
		b1 := getBit(u1, bit)
		b2 := getBit(u2, bit)
		if b1 == 1 && b2 == 1 {
			jacAdd(&acc, &acc, &gqPt)
		} else if b1 == 1 {
			jacAddMixed(&acc, &acc, &p256Gx, &p256Gy)
		} else if b2 == 1 {
			jacAddMixed(&acc, &acc, &qx, &qy)
		}
	}
	if feIsZero(&acc.z) {
		return false
	}

	// Projective check: X == r * Z^2 (mod p) (also check r + n if r < p - n)
	var z2, rhs fe
	feSqr(&z2, &acc.z)
	rFe := feFromBytes(rBytes)
	feMul(&rhs, &rFe, &z2)
	return feEqual(&acc.x, &rhs)
}

func TestP256VerifyShamir1Bit(t *testing.T) {
	pubX := mustHex("86767dda88b1d97f3c96589cef67e1de965bf92092e66d21a6e5734c7c94ae3b")
	pubY := mustHex("ebc6fb3a25327fe414f28730556052bba9daa2b7f14c7228bcaf5650338dffb5")
	r := mustHex("c0fb0152701c554f8004cf5bfab6920575edd5bb2766c7e8764ed551c396be13")
	s := mustHex("025d109f1e0fdc7327280ca40941af419a3741a5203be0bb2b573f12d656c1a9")

	if !p256VerifyShamir(pubX, pubY, vecHash, r, s) {
		t.Fatalf("P-256 verification failed on valid signature!")
	}
}
