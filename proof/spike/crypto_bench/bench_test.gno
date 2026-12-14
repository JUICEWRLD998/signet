package p0bench

import (
	"bytes"
	"crypto/modexp"
	"encoding/hex"
	"testing"
)

var (
	// P-256 prime p = 2^256 - 2^224 + 2^192 + 2^96 - 1
	p256PBytes = mustHex("ffffffff00000001000000000000000000000000ffffffffffffffffffffffff")
	// P-256 order n
	p256NBytes = mustHex("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551")
	// n - 2
	p256Nm2Bytes = mustHex("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc63254f")
	// p - 2
	p256Pm2Bytes = mustHex("ffffffff00000001000000000000000000000000fffffffffffffffffffffffd")
	expTwo       = []byte{2}

	// Real RSA-2048 SHA-256 vector from Node.js crypto
	vecHash   = mustHex("083ea278c5d98d0b44f2b57d33fefe198bbdb83e8e7922aa059d057a9a6f7c53")
	vecRSAN   = mustHex("cf463dc511c146414e48d47edbc15f02e529694ae90fac0a4c828635342339b8dede0922deb4210f333828d812595eb498aee4a8afb00d7f6dafaf961e96f70e1e30d3eed3bc0652a2562587c0cde2bfdf34c4972e0ce878aeff6dc97cf45974f0862254ad4ed12ad6655615d697ba793bff731ca0c035c555f7c4d08db25e55cd7e5845edce9d5bd24ca032d12dbeb1178c8d872fb0645116c112d427bb4dec8cc70a0c0af491992e6738743116ec44e849a31e6dfe1727c9af1fdba6502e177d731641968bebde14bfd82fed3654c84a1ad11289f8e4a65ab7fe78f276e538e3e5a073e47ed14c13aeea00f6fc854e2cb66eb31fdeb2f50a8ff02de7c0d353")
	vecRSAE   = mustHex("010001")
	vecRSASig = mustHex("2abe5264ad36e98d2f248ac8993401fd66bb6cb0428ea12730eb60aa4a964475b72c070f3ef236017a332072777588bee4060fdb8726e97d49179d1bde84478616987c3dfc7f585b19621eae19f672dc72a9dc846c032a77f031ebd31e686ccf1905cef5cdb6548d7bfb78059e5027d0200b674fa27f4ae8aba55b0122a95ae4ca9adfe6f0658b0efeaf1843e0c53c6ff118d27bb45a9421c54653fac859e78430a5c0563deb522a8eb657a0de17d6d69425e2d914ca9d6b0ffa1cc115e0e8af1ac0987928955ac1d062d07453d7d3a4d1f0664b0437aac0c7b813057abb5f470876177c06024fafa604a21263394ae9dab781c6325777a94bb344966cf6c1fd")

	pkcs1SHA256Prefix = []byte{0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20}
)

func mustHex(s string) []byte {
	b, err := hex.DecodeString(s)
	if err != nil {
		panic(err)
	}
	return b
}

func TestRSA2048Verify(t *testing.T) {
	em := modexp.ModExp(vecRSASig, vecRSAE, vecRSAN)
	if len(em) != 256 {
		t.Fatalf("bad em len: %d", len(em))
	}
	// Exact PKCS#1 v1.5 check: 0x00 0x01 0xFF...0xFF 0x00 DigestInfo(19) Hash(32)
	tLen := len(pkcs1SHA256Prefix) + 32
	psLen := len(em) - tLen - 3
	if em[0] != 0x00 || em[1] != 0x01 {
		t.Fatalf("bad header")
	}
	for i := 2; i < 2+psLen; i++ {
		if em[i] != 0xff {
			t.Fatalf("bad ps byte at %d", i)
		}
	}
	if em[2+psLen] != 0x00 {
		t.Fatalf("missing 0x00 separator")
	}
	off := 3 + psLen
	if !bytes.Equal(em[off:off+len(pkcs1SHA256Prefix)], pkcs1SHA256Prefix) {
		t.Fatalf("bad digestinfo prefix")
	}
	if !bytes.Equal(em[off+len(pkcs1SHA256Prefix):], vecHash) {
		t.Fatalf("hash mismatch")
	}
}

func TestModExpSingleSqr100x(t *testing.T) {
	x := vecHash
	for i := 0; i < 100; i++ {
		x = modexp.ModExp(x, expTwo, p256PBytes)
	}
	if len(x) != 32 {
		t.Fatalf("unexpected len")
	}
}

func TestModExpInvN(t *testing.T) {
	s := mustHex("025d109f1e0fdc7327280ca40941af419a3741a5203be0bb2b573f12d656c1a9")
	inv := modexp.ModExp(s, p256Nm2Bytes, p256NBytes)
	if len(inv) != 32 {
		t.Fatalf("unexpected len")
	}
}
