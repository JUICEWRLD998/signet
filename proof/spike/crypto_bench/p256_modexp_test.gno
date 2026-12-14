package p0bench

import (
	"bytes"
	"crypto/modexp"
	"testing"
)

// Benchmark Variant 2: crypto/modexp-accelerated P-256 field arithmetic.
// Uses native ModExp(x, 2, p) for squaring and ((a+b)^2 - |a-b|^2)/4 mod p for multiplication.

func bAddRaw(a, b []byte) []byte {
	out := make([]byte, 33)
	var c uint16
	for i := 31; i >= 0; i-- {
		s := uint16(a[i]) + uint16(b[i]) + c
		out[i+1] = byte(s)
		c = s >> 8
	}
	out[0] = byte(c)
	return out
}

func bAddModP(a, b []byte) []byte {
	out := make([]byte, 32)
	var c uint16
	for i := 31; i >= 0; i-- {
		s := uint16(a[i]) + uint16(b[i]) + c
		out[i] = byte(s)
		c = s >> 8
	}
	if c != 0 || bytes.Compare(out, p256PBytes) >= 0 {
		var borrow int16
		for i := 31; i >= 0; i-- {
			d := int16(out[i]) - int16(p256PBytes[i]) - borrow
			if d < 0 {
				d += 256
				borrow = 1
			} else {
				borrow = 0
			}
			out[i] = byte(d)
		}
	}
	return out
}

func bSubModP(a, b []byte) []byte {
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
		var c uint16
		for i := 31; i >= 0; i-- {
			s := uint16(out[i]) + uint16(p256PBytes[i]) + c
			out[i] = byte(s)
			c = s >> 8
		}
	}
	return out
}

func bAbsDiff(a, b []byte) []byte {
	if bytes.Compare(a, b) < 0 {
		a, b = b, a
	}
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
	return out
}

func bDiv2ModP(a []byte) []byte {
	tmp := make([]byte, 33)
	copy(tmp[1:], a)
	if tmp[32]&1 == 1 {
		var c uint16
		for i := 31; i >= 0; i-- {
			s := uint16(tmp[i+1]) + uint16(p256PBytes[i]) + c
			tmp[i+1] = byte(s)
			c = s >> 8
		}
		tmp[0] = byte(c)
	}
	out := make([]byte, 32)
	for i := 0; i < 32; i++ {
		out[i] = (tmp[i] << 7) | (tmp[i+1] >> 1)
	}
	return out
}

func bSqrModP(a []byte) []byte {
	return modexp.ModExp(a, expTwo, p256PBytes)
}

func bMulModP(a, b []byte) []byte {
	s1 := modexp.ModExp(bAddRaw(a, b), expTwo, p256PBytes)
	s2 := modexp.ModExp(bAbsDiff(a, b), expTwo, p256PBytes)
	d := bSubModP(s1, s2)
	return bDiv2ModP(bDiv2ModP(d))
}

func TestMicroBenchFieldMul100xPureGno(t *testing.T) {
	a := p256Gx
	b := p256Gy
	var out fe
	for i := 0; i < 100; i++ {
		feMul(&out, &a, &b)
		a = out
	}
	if feIsZero(&out) {
		t.Fatalf("unexpected zero")
	}
}

func TestMicroBenchFieldMul100xModExp(t *testing.T) {
	a := mustHex("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296")
	b := mustHex("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")
	for i := 0; i < 100; i++ {
		a = bMulModP(a, b)
	}
	if len(a) != 32 {
		t.Fatalf("unexpected len")
	}
}
