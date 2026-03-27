package kms

import (
	"context"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/kms"
	"github.com/aws/aws-sdk-go-v2/service/kms/types"
)

type Client struct {
	kms *kms.Client
}

func NewClient(region string) (*Client, error) {
	cfg, err := awsconfig.LoadDefaultConfig(context.Background(),
		awsconfig.WithRegion(region),
	)
	if err != nil {
		return nil, fmt.Errorf("load AWS config: %w", err)
	}

	return &Client{
		kms: kms.NewFromConfig(cfg),
	}, nil
}

// CreateSigningKey creates an ECC_SECG_P256K1 key for SIGN_VERIFY usage.
func (c *Client) CreateSigningKey(ctx context.Context, description string) (string, error) {
	out, err := c.kms.CreateKey(ctx, &kms.CreateKeyInput{
		KeySpec:     types.KeySpecEccSecgP256k1,
		KeyUsage:    types.KeyUsageTypeSignVerify,
		Description: aws.String(description),
	})
	if err != nil {
		return "", fmt.Errorf("create key: %w", err)
	}
	return *out.KeyMetadata.KeyId, nil
}

// CreateAlias creates a friendly alias for a KMS key.
func (c *Client) CreateAlias(ctx context.Context, alias, keyID string) error {
	_, err := c.kms.CreateAlias(ctx, &kms.CreateAliasInput{
		AliasName:   aws.String(alias),
		TargetKeyId: aws.String(keyID),
	})
	if err != nil {
		return fmt.Errorf("create alias: %w", err)
	}
	return nil
}

// GetPublicKey returns the DER-encoded SPKI public key bytes.
func (c *Client) GetPublicKey(ctx context.Context, keyID string) ([]byte, error) {
	out, err := c.kms.GetPublicKey(ctx, &kms.GetPublicKeyInput{
		KeyId: aws.String(keyID),
	})
	if err != nil {
		return nil, fmt.Errorf("get public key: %w", err)
	}
	return out.PublicKey, nil
}

// SignDigest signs a pre-hashed digest with ECDSA_SHA_256. Returns the DER-encoded signature.
// The digest should be a 32-byte Keccak256 hash (Hedera uses Keccak256 for ECDSA).
func (c *Client) SignDigest(ctx context.Context, keyID string, digest []byte) ([]byte, error) {
	out, err := c.kms.Sign(ctx, &kms.SignInput{
		KeyId:            aws.String(keyID),
		Message:          digest,
		MessageType:      types.MessageTypeDigest,
		SigningAlgorithm: types.SigningAlgorithmSpecEcdsaSha256,
	})
	if err != nil {
		return nil, fmt.Errorf("sign: %w", err)
	}
	return out.Signature, nil
}

// DescribeKey returns key metadata.
func (c *Client) DescribeKey(ctx context.Context, keyID string) (*types.KeyMetadata, error) {
	out, err := c.kms.DescribeKey(ctx, &kms.DescribeKeyInput{
		KeyId: aws.String(keyID),
	})
	if err != nil {
		return nil, fmt.Errorf("describe key: %w", err)
	}
	return out.KeyMetadata, nil
}
