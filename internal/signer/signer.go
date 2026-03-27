package signer

import (
	"context"
	"encoding/asn1"
	"fmt"
	"math/big"

	hiero "github.com/hiero-ledger/hiero-sdk-go/v2/sdk"
	"golang.org/x/crypto/sha3"

	vaultkms "github.com/Gmin2/vault/internal/kms"
)

// ecdsaSig represents a DER-encoded ECDSA signature.
type ecdsaSig struct {
	R, S *big.Int
}

// spkiPublicKey represents a DER-encoded SubjectPublicKeyInfo structure.
type spkiPublicKey struct {
	Algorithm spkiAlgorithm
	PublicKey asn1.BitString
}

type spkiAlgorithm struct {
	Algorithm  asn1.ObjectIdentifier
	Parameters asn1.ObjectIdentifier
}

// KMSSigner holds a KMS-backed signer and its corresponding Hedera public key.
type KMSSigner struct {
	PublicKey hiero.PublicKey
	SignFunc  func(message []byte) []byte
	Role      string
	KeyID     string
}

// NewKMSSigner creates a Hedera-compatible signer backed by an AWS KMS key.
func NewKMSSigner(ctx context.Context, kmsClient *vaultkms.Client, keyID, role string) (*KMSSigner, error) {
	// Get DER-encoded SPKI public key from KMS
	spkiBytes, err := kmsClient.GetPublicKey(ctx, keyID)
	if err != nil {
		return nil, fmt.Errorf("get public key from KMS: %w", err)
	}

	// Parse SPKI manually (Go's x509 doesn't support secp256k1)
	compressed, err := extractCompressedPubKey(spkiBytes)
	if err != nil {
		return nil, fmt.Errorf("extract public key from SPKI: %w", err)
	}

	// Convert to Hedera PublicKey (33-byte compressed ECDSA path)
	hederaPubKey, err := hiero.PublicKeyFromBytesECDSA(compressed)
	if err != nil {
		return nil, fmt.Errorf("convert to Hedera public key: %w", err)
	}

	// Build signer function: hash with Keccak256 (Hedera's ECDSA hash),
	// then send the 32-byte digest to KMS for signing.
	signFunc := func(message []byte) []byte {
		// Hedera uses Keccak256 for ECDSA signature verification
		hash := sha3.NewLegacyKeccak256()
		hash.Write(message)
		digest := hash.Sum(nil) // 32 bytes

		derSig, err := kmsClient.SignDigest(context.Background(), keyID, digest)
		if err != nil {
			fmt.Printf("KMS sign error: %v\n", err)
			return nil
		}

		rawSig, err := derToRawECDSA(derSig)
		if err != nil {
			fmt.Printf("DER→raw conversion error: %v\n", err)
			return nil
		}

		return rawSig
	}

	return &KMSSigner{
		PublicKey: hederaPubKey,
		SignFunc:  signFunc,
		Role:      role,
		KeyID:     keyID,
	}, nil
}

// extractCompressedPubKey parses DER-encoded SPKI and returns the 33-byte
// compressed secp256k1 public key. Handles both compressed and uncompressed
// points from KMS.
func extractCompressedPubKey(der []byte) ([]byte, error) {
	var spki spkiPublicKey
	_, err := asn1.Unmarshal(der, &spki)
	if err != nil {
		return nil, fmt.Errorf("unmarshal SPKI: %w", err)
	}

	// Verify it's an EC key on secp256k1
	ecOID := asn1.ObjectIdentifier{1, 2, 840, 10045, 2, 1}
	secp256k1OID := asn1.ObjectIdentifier{1, 3, 132, 0, 10}

	if !spki.Algorithm.Algorithm.Equal(ecOID) {
		return nil, fmt.Errorf("not an EC key (OID: %v)", spki.Algorithm.Algorithm)
	}
	if !spki.Algorithm.Parameters.Equal(secp256k1OID) {
		return nil, fmt.Errorf("not secp256k1 (OID: %v)", spki.Algorithm.Parameters)
	}

	pubBytes := spki.PublicKey.Bytes

	switch len(pubBytes) {
	case 33:
		// Already compressed (02/03 + 32-byte X)
		return pubBytes, nil
	case 65:
		// Uncompressed (04 + 32-byte X + 32-byte Y) → compress it
		if pubBytes[0] != 0x04 {
			return nil, fmt.Errorf("unexpected uncompressed key prefix: 0x%02x", pubBytes[0])
		}
		x := pubBytes[1:33]
		y := new(big.Int).SetBytes(pubBytes[33:65])

		compressed := make([]byte, 33)
		if y.Bit(0) == 0 {
			compressed[0] = 0x02
		} else {
			compressed[0] = 0x03
		}
		copy(compressed[1:], x)
		return compressed, nil
	default:
		return nil, fmt.Errorf("unexpected public key length: %d bytes", len(pubBytes))
	}
}

// derToRawECDSA converts a DER-encoded ECDSA signature to raw 64-byte (r||s) format.
func derToRawECDSA(derBytes []byte) ([]byte, error) {
	var sig ecdsaSig
	_, err := asn1.Unmarshal(derBytes, &sig)
	if err != nil {
		return nil, fmt.Errorf("unmarshal DER signature: %w", err)
	}

	r := padTo32(sig.R.Bytes())
	s := padTo32(sig.S.Bytes())

	raw := make([]byte, 64)
	copy(raw[0:32], r)
	copy(raw[32:64], s)
	return raw, nil
}

// padTo32 zero-pads a byte slice to exactly 32 bytes (left-padded).
func padTo32(b []byte) []byte {
	if len(b) >= 32 {
		return b[len(b)-32:]
	}
	padded := make([]byte, 32)
	copy(padded[32-len(b):], b)
	return padded
}
