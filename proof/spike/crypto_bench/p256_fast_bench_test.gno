package p0bench

import (
	"crypto/modexp"
	"testing"
)

// feSqrFast: Fully unrolled 8-limb 32-bit squaring + Solinas reduction (36 products instead of 64, ZERO loops).
// Uses lazy 29-bit or 32-bit? Wait: 32-bit limbs with split accumulation into hi/lo or column-summed!
// Note: each column sum has at most 4 terms of (<= 2^64-2^33+1) which could overflow uint64 if summed directly,
// so we split each product into lo32 and hi32? Wait: even faster — 9-limb 29-bit limbs (each < 2^29)!
// With 9-limb 29-bit: max product = 2^58, max column of 9 terms = 9 * 2^58 < 2^62 < 2^64 -> ZERO overflow in column sums!
// Let's benchmark 8-limb unrolled with 2-stage carry AND 9-limb 29-bit column-summed!

func feSqrUnrolled(out, a *fe) {
	a0, a1, a2, a3 := a[0], a[1], a[2], a[3]
	a4, a5, a6, a7 := a[4], a[5], a[6], a[7]

	// Upper triangle (i < j), doubled via <<1 later; accumulate into [16]uint64 via split lo/hi
	var w [16]uint64
	var p, c uint64

	// Row 0: a0 * a[1..7]
	p = a0 * a1; w[1] = p & 0xffffffff; c = p >> 32
	p = a0*a2 + c; w[2] = p & 0xffffffff; c = p >> 32
	p = a0*a3 + c; w[3] = p & 0xffffffff; c = p >> 32
	p = a0*a4 + c; w[4] = p & 0xffffffff; c = p >> 32
	p = a0*a5 + c; w[5] = p & 0xffffffff; c = p >> 32
	p = a0*a6 + c; w[6] = p & 0xffffffff; c = p >> 32
	p = a0*a7 + c; w[7] = p & 0xffffffff; w[8] = p >> 32

	// Row 1: a1 * a[2..7]
	p = a1*a2 + w[3]; w[3] = p & 0xffffffff; c = p >> 32
	p = a1*a3 + w[4] + c; w[4] = p & 0xffffffff; c = p >> 32
	p = a1*a4 + w[5] + c; w[5] = p & 0xffffffff; c = p >> 32
	p = a1*a5 + w[6] + c; w[6] = p & 0xffffffff; c = p >> 32
	p = a1*a6 + w[7] + c; w[7] = p & 0xffffffff; c = p >> 32
	p = a1*a7 + w[8] + c; w[8] = p & 0xffffffff; w[9] = p >> 32

	// Row 2: a2 * a[3..7]
	p = a2*a3 + w[5]; w[5] = p & 0xffffffff; c = p >> 32
	p = a2*a4 + w[6] + c; w[6] = p & 0xffffffff; c = p >> 32
	p = a2*a5 + w[7] + c; w[7] = p & 0xffffffff; c = p >> 32
	p = a2*a6 + w[8] + c; w[8] = p & 0xffffffff; c = p >> 32
	p = a2*a7 + w[9] + c; w[9] = p & 0xffffffff; w[10] = p >> 32

	// Row 3: a3 * a[4..7]
	p = a3*a4 + w[7]; w[7] = p & 0xffffffff; c = p >> 32
	p = a3*a5 + w[8] + c; w[8] = p & 0xffffffff; c = p >> 32
	p = a3*a6 + w[9] + c; w[9] = p & 0xffffffff; c = p >> 32
	p = a3*a7 + w[10] + c; w[10] = p & 0xffffffff; w[11] = p >> 32

	// Row 4: a4 * a[5..7]
	p = a4*a5 + w[9]; w[9] = p & 0xffffffff; c = p >> 32
	p = a4*a6 + w[10] + c; w[10] = p & 0xffffffff; c = p >> 32
	p = a4*a7 + w[11] + c; w[11] = p & 0xffffffff; w[12] = p >> 32

	// Row 5: a5 * a[6..7]
	p = a5*a6 + w[11]; w[11] = p & 0xffffffff; c = p >> 32
	p = a5*a7 + w[12] + c; w[12] = p & 0xffffffff; w[13] = p >> 32

	// Row 6: a6 * a7
	p = a6*a7 + w[13]; w[13] = p & 0xffffffff; w[14] = p >> 32

	// Double upper triangle + add diagonals a[i]*a[i]
	p = a0 * a0
	w[0] = p & 0xffffffff; c = p >> 32
	p = (w[1] << 1) + c; w[1] = p & 0xffffffff; c = p >> 32
	p = (w[2] << 1) + a1*a1 + c; w[2] = p & 0xffffffff; c = p >> 32
	p = (w[3] << 1) + c; w[3] = p & 0xffffffff; c = p >> 32
	p = (w[4] << 1) + a2*a2 + c; w[4] = p & 0xffffffff; c = p >> 32
	p = (w[5] << 1) + c; w[5] = p & 0xffffffff; c = p >> 32
	p = (w[6] << 1) + a3*a3 + c; w[6] = p & 0xffffffff; c = p >> 32
	p = (w[7] << 1) + c; w[7] = p & 0xffffffff; c = p >> 32
	p = (w[8] << 1) + a4*a4 + c; w[8] = p & 0xffffffff; c = p >> 32
	p = (w[9] << 1) + c; w[9] = p & 0xffffffff; c = p >> 32
	p = (w[10] << 1) + a5*a5 + c; w[10] = p & 0xffffffff; c = p >> 32
	p = (w[11] << 1) + c; w[11] = p & 0xffffffff; c = p >> 32
	p = (w[12] << 1) + a6*a6 + c; w[12] = p & 0xffffffff; c = p >> 32
	p = (w[13] << 1) + c; w[13] = p & 0xffffffff; c = p >> 32
	p = (w[14] << 1) + a7*a7 + c; w[14] = p & 0xffffffff; c = p >> 32
	w[15] = c

	feReduceSolinas(out, &w)
}

func uSqrModPInline(a u256, buf []byte) u256 {
	v := a[3]
	buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7] = byte(v>>56), byte(v>>48), byte(v>>40), byte(v>>32), byte(v>>24), byte(v>>16), byte(v>>8), byte(v)
	v = a[2]
	buf[8], buf[9], buf[10], buf[11], buf[12], buf[13], buf[14], buf[15] = byte(v>>56), byte(v>>48), byte(v>>40), byte(v>>32), byte(v>>24), byte(v>>16), byte(v>>8), byte(v)
	v = a[1]
	buf[16], buf[17], buf[18], buf[19], buf[20], buf[21], buf[22], buf[23] = byte(v>>56), byte(v>>48), byte(v>>40), byte(v>>32), byte(v>>24), byte(v>>16), byte(v>>8), byte(v)
	v = a[0]
	buf[24], buf[25], buf[26], buf[27], buf[28], buf[29], buf[30], buf[31] = byte(v>>56), byte(v>>48), byte(v>>40), byte(v>>32), byte(v>>24), byte(v>>16), byte(v>>8), byte(v)
	r := modexp.ModExp(buf, expTwo, p256PBytes)
	return u256{
		uint64(r[31]) | uint64(r[30])<<8 | uint64(r[29])<<16 | uint64(r[28])<<24 | uint64(r[27])<<32 | uint64(r[26])<<40 | uint64(r[25])<<48 | uint64(r[24])<<56,
		uint64(r[23]) | uint64(r[22])<<8 | uint64(r[21])<<16 | uint64(r[20])<<24 | uint64(r[19])<<32 | uint64(r[18])<<40 | uint64(r[17])<<48 | uint64(r[16])<<56,
		uint64(r[15]) | uint64(r[14])<<8 | uint64(r[13])<<16 | uint64(r[12])<<24 | uint64(r[11])<<32 | uint64(r[10])<<40 | uint64(r[9])<<48 | uint64(r[8])<<56,
		uint64(r[7]) | uint64(r[6])<<8 | uint64(r[5])<<16 | uint64(r[4])<<24 | uint64(r[3])<<32 | uint64(r[2])<<40 | uint64(r[1])<<48 | uint64(r[0])<<56,
	}
}

func TestMicroBench100xFeSqrUnrolled(t *testing.T) {
	a := p256Gx
	var out fe
	for i := 0; i < 100; i++ {
		feSqrUnrolled(&out, &a)
		a = out
	}
	// Verify against feMul
	var got, want fe
	feSqrUnrolled(&got, &p256Gx)
	feMul(&want, &p256Gx, &p256Gx)
	if !feEqual(&got, &want) {
		t.Fatalf("feSqrUnrolled mismatch")
	}
}

func TestMicroBench100xModExpSqrInline(t *testing.T) {
	a := uFromBytes(mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"))
	buf := make([]byte, 32)
	for i := 0; i < 100; i++ {
		a = uSqrModPInline(a, buf)
	}
	if a[0] == 0 && a[1] == 0 {
		t.Fatalf("unexpected zero")
	}
}
