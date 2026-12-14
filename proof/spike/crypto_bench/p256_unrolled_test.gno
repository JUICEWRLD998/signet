package p0bench

import (
	"crypto/modexp"
	"encoding/binary"
	"testing"
)

// Benchmark Variant 3: Unrolled 4-limb uint64 + native crypto/modexp!
// Zero loops in add/sub/div2/serialize -> minimizes GnoVM interpreter gas.

type u256 [4]uint64 // little-endian: [0]=LSB, [3]=MSB

// P-256 prime p = 2^256 - 2^224 + 2^192 + 2^96 - 1
const (
	p0 uint64 = 0xffffffffffffffff
	p1 uint64 = 0x00000000ffffffff
	p2 uint64 = 0x0000000000000000
	p3 uint64 = 0xffffffff00000001
)

func uFromBytes(b []byte) u256 {
	return u256{
		binary.BigEndian.Uint64(b[24:32]),
		binary.BigEndian.Uint64(b[16:24]),
		binary.BigEndian.Uint64(b[8:16]),
		binary.BigEndian.Uint64(b[0:8]),
	}
}

func uToBytes(a u256, buf []byte) {
	binary.BigEndian.PutUint64(buf[0:8], a[3])
	binary.BigEndian.PutUint64(buf[8:16], a[2])
	binary.BigEndian.PutUint64(buf[16:24], a[1])
	binary.BigEndian.PutUint64(buf[24:32], a[0])
}

func uToBytes33(hi byte, a u256, buf []byte) {
	buf[0] = hi
	binary.BigEndian.PutUint64(buf[1:9], a[3])
	binary.BigEndian.PutUint64(buf[9:17], a[2])
	binary.BigEndian.PutUint64(buf[17:25], a[1])
	binary.BigEndian.PutUint64(buf[25:33], a[0])
}

// uSqrModP computes a^2 mod p using native crypto/modexp with reusable scratch buffer.
func uSqrModP(a u256, buf32 []byte) u256 {
	binary.BigEndian.PutUint64(buf32[0:8], a[3])
	binary.BigEndian.PutUint64(buf32[8:16], a[2])
	binary.BigEndian.PutUint64(buf32[16:24], a[1])
	binary.BigEndian.PutUint64(buf32[24:32], a[0])
	res := modexp.ModExp(buf32, expTwo, p256PBytes)
	return u256{
		binary.BigEndian.Uint64(res[24:32]),
		binary.BigEndian.Uint64(res[16:24]),
		binary.BigEndian.Uint64(res[8:16]),
		binary.BigEndian.Uint64(res[0:8]),
	}
}

// uSubModP computes (a - b) mod p where a, b < p, unrolled 4 limbs.
func uSubModP(a, b u256) u256 {
	var d0, d1, d2, d3, bw uint64
	d0 = a[0] - b[0]
	if a[0] < b[0] {
		bw = 1
	}
	t := b[1] + bw
	d1 = a[1] - t
	if a[1] < b[1] || (bw == 1 && b[1] == 0xffffffffffffffff) {
		bw = 1
	} else {
		bw = 0
	}
	t = b[2] + bw
	d2 = a[2] - t
	if a[2] < b[2] || (bw == 1 && b[2] == 0xffffffffffffffff) {
		bw = 1
	} else {
		bw = 0
	}
	t = b[3] + bw
	d3 = a[3] - t
	if a[3] < b[3] || (bw == 1 && b[3] == 0xffffffffffffffff) {
		// Underflow: add p
		var c uint64
		s0 := d0 + p0
		if s0 < d0 {
			c = 1
		}
		s1 := d1 + p1 + c
		if s1 < d1 || (c == 1 && s1 == d1) {
			c = 1
		} else {
			c = 0
		}
		s2 := d2 + c // p2 == 0
		if s2 < d2 {
			c = 1
		} else {
			c = 0
		}
		s3 := d3 + p3 + c
		return u256{s0, s1, s2, s3}
	}
	return u256{d0, d1, d2, d3}
}

func uAddModP(a, b u256) u256 {
	var c uint64
	s0 := a[0] + b[0]
	if s0 < a[0] {
		c = 1
	}
	s1 := a[1] + b[1] + c
	if s1 < a[1] || (c == 1 && s1 == a[1]) {
		c = 1
	} else {
		c = 0
	}
	s2 := a[2] + b[2] + c
	if s2 < a[2] || (c == 1 && s2 == a[2]) {
		c = 1
	} else {
		c = 0
	}
	s3 := a[3] + b[3] + c
	if s3 < a[3] || (c == 1 && s3 == a[3]) {
		c = 1
	} else {
		c = 0
	}
	if c != 0 || s3 > p3 || (s3 == p3 && (s2 > p2 || (s2 == p2 && (s1 > p1 || (s1 == p1 && s0 >= p0))))) {
		// Subtract p
		var bw uint64
		d0 := s0 - p0
		if s0 < p0 {
			bw = 1
		}
		d1 := s1 - p1 - bw
		if s1 < p1 || (bw == 1 && s1 == p1) {
			bw = 1
		} else {
			bw = 0
		}
		d2 := s2 - bw
		if s2 < bw {
			bw = 1
		} else {
			bw = 0
		}
		d3 := s3 - p3 - bw
		return u256{d0, d1, d2, d3}
	}
	return u256{s0, s1, s2, s3}
}

func uDiv2ModP(a u256) u256 {
	if a[0]&1 == 0 {
		return u256{
			(a[0] >> 1) | (a[1] << 63),
			(a[1] >> 1) | (a[2] << 63),
			(a[2] >> 1) | (a[3] << 63),
			a[3] >> 1,
		}
	}
	// Odd: add p then shift right by 1
	var c uint64
	s0 := a[0] + p0
	if s0 < a[0] {
		c = 1
	}
	s1 := a[1] + p1 + c
	if s1 < a[1] || (c == 1 && s1 == a[1]) {
		c = 1
	} else {
		c = 0
	}
	s2 := a[2] + c
	if s2 < a[2] {
		c = 1
	} else {
		c = 0
	}
	s3 := a[3] + p3 + c
	var top uint64
	if s3 < a[3] || (c == 1 && s3 == a[3]) {
		top = 1
	}
	return u256{
		(s0 >> 1) | (s1 << 63),
		(s1 >> 1) | (s2 << 63),
		(s2 >> 1) | (s3 << 63),
		(s3 >> 1) | (top << 63),
	}
}

// uMulModP computes (a * b) mod p = ((a+b)^2 - (a-b)^2) / 4 mod p using 2 native ModExp calls + unrolled uint64!
func uMulModP(a, b u256, buf33, buf32 []byte) u256 {
	// sum = a + b (up to 257 bits)
	var c uint64
	s0 := a[0] + b[0]
	if s0 < a[0] {
		c = 1
	}
	s1 := a[1] + b[1] + c
	if s1 < a[1] || (c == 1 && s1 == a[1]) {
		c = 1
	} else {
		c = 0
	}
	s2 := a[2] + b[2] + c
	if s2 < a[2] || (c == 1 && s2 == a[2]) {
		c = 1
	} else {
		c = 0
	}
	s3 := a[3] + b[3] + c
	var hi byte
	if s3 < a[3] || (c == 1 && s3 == a[3]) {
		hi = 1
	}
	buf33[0] = hi
	binary.BigEndian.PutUint64(buf33[1:9], s3)
	binary.BigEndian.PutUint64(buf33[9:17], s2)
	binary.BigEndian.PutUint64(buf33[17:25], s1)
	binary.BigEndian.PutUint64(buf33[25:33], s0)
	sq1 := modexp.ModExp(buf33, expTwo, p256PBytes)

	// diff = (a - b) mod p
	df := uSubModP(a, b)
	binary.BigEndian.PutUint64(buf32[0:8], df[3])
	binary.BigEndian.PutUint64(buf32[8:16], df[2])
	binary.BigEndian.PutUint64(buf32[16:24], df[1])
	binary.BigEndian.PutUint64(buf32[24:32], df[0])
	sq2 := modexp.ModExp(buf32, expTwo, p256PBytes)

	r1 := u256{
		binary.BigEndian.Uint64(sq1[24:32]),
		binary.BigEndian.Uint64(sq1[16:24]),
		binary.BigEndian.Uint64(sq1[8:16]),
		binary.BigEndian.Uint64(sq1[0:8]),
	}
	r2 := u256{
		binary.BigEndian.Uint64(sq2[24:32]),
		binary.BigEndian.Uint64(sq2[16:24]),
		binary.BigEndian.Uint64(sq2[8:16]),
		binary.BigEndian.Uint64(sq2[0:8]),
	}
	return uDiv2ModP(uDiv2ModP(uSubModP(r1, r2)))
}

func TestMicroBench100xUnrolledModExpSqr(t *testing.T) {
	a := uFromBytes(mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"))
	buf32 := make([]byte, 32)
	for i := 0; i < 100; i++ {
		a = uSqrModP(a, buf32)
	}
	if a[0] == 0 && a[1] == 0 {
		t.Fatalf("unexpected zero")
	}
}

func TestMicroBench100xUnrolledModExpMul(t *testing.T) {
	a := uFromBytes(mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"))
	b := uFromBytes(mustHex("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"))
	buf33 := make([]byte, 33)
	buf32 := make([]byte, 32)
	for i := 0; i < 100; i++ {
		a = uMulModP(a, b, buf33, buf32)
	}
	// Cross-check 1 iteration against pure-Gno feMul!
	x := uFromBytes(mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"))
	y := uFromBytes(mustHex("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"))
	got := uMulModP(x, y, buf33, buf32)
	var wantFe fe
	feMul(&wantFe, &p256Gx, &p256Gy)
	want := u256{
		wantFe[0] | (wantFe[1] << 32),
		wantFe[2] | (wantFe[3] << 32),
		wantFe[4] | (wantFe[5] << 32),
		wantFe[6] | (wantFe[7] << 32),
	}
	if got != want {
		t.Fatalf("uMulModP mismatch: got %v want %v", got, want)
	}
}
