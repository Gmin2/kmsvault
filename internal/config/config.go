package config

import (
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	// AWS
	AWSRegion string

	// Hedera operator (funds transactions)
	HederaNetwork   string
	OperatorID      string
	OperatorKey     string

	// KMS key IDs (set after `vault setup`)
	KMSKeyCFO        string
	KMSKeyCTO        string
	KMSKeyCompliance string

	// Hedera vault account (set after `vault setup`)
	VaultAccountID string

	// HCS audit topic (set after `vault setup`)
	AuditTopicID string
}

func Load() (*Config, error) {
	_ = godotenv.Load() // ignore error if .env doesn't exist

	cfg := &Config{
		AWSRegion:        getEnv("AWS_REGION", "us-east-1"),
		HederaNetwork:    getEnv("HEDERA_NETWORK", "testnet"),
		OperatorID:       os.Getenv("HEDERA_OPERATOR_ID"),
		OperatorKey:      os.Getenv("HEDERA_OPERATOR_KEY"),
		KMSKeyCFO:        os.Getenv("KMS_KEY_CFO"),
		KMSKeyCTO:        os.Getenv("KMS_KEY_CTO"),
		KMSKeyCompliance: os.Getenv("KMS_KEY_COMPLIANCE"),
		VaultAccountID:   os.Getenv("VAULT_ACCOUNT_ID"),
		AuditTopicID:     os.Getenv("AUDIT_TOPIC_ID"),
	}

	if cfg.OperatorID == "" || cfg.OperatorKey == "" {
		return nil, fmt.Errorf("HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY must be set")
	}

	return cfg, nil
}

// RoleKeyID returns the KMS key ID for a given role name.
func (c *Config) RoleKeyID(role string) (string, error) {
	switch strings.ToLower(role) {
	case "cfo":
		return c.KMSKeyCFO, nil
	case "cto":
		return c.KMSKeyCTO, nil
	case "compliance":
		return c.KMSKeyCompliance, nil
	default:
		return "", fmt.Errorf("unknown role: %s (valid: cfo, cto, compliance)", role)
	}
}

// SaveSetupResult writes generated IDs back to .env file.
func SaveSetupResult(kmsKeyCFO, kmsKeyCTO, kmsKeyCompliance, vaultAccountID, auditTopicID string) error {
	envMap, _ := godotenv.Read(".env")
	if envMap == nil {
		envMap = make(map[string]string)
	}

	envMap["KMS_KEY_CFO"] = kmsKeyCFO
	envMap["KMS_KEY_CTO"] = kmsKeyCTO
	envMap["KMS_KEY_COMPLIANCE"] = kmsKeyCompliance
	envMap["VAULT_ACCOUNT_ID"] = vaultAccountID
	envMap["AUDIT_TOPIC_ID"] = auditTopicID

	return godotenv.Write(envMap, ".env")
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
