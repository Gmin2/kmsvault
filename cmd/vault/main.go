package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"

	hiero "github.com/hiero-ledger/hiero-sdk-go/v2/sdk"
	"github.com/spf13/cobra"

	"github.com/Gmin2/vault/internal/api"
	"github.com/Gmin2/vault/internal/audit"
	"github.com/Gmin2/vault/internal/config"
	"github.com/Gmin2/vault/internal/hedera"
	vaultkms "github.com/Gmin2/vault/internal/kms"
	"github.com/Gmin2/vault/internal/signer"
)

func main() {
	root := &cobra.Command{
		Use:   "vault",
		Short: "Multi-Sig Treasury Vault — AWS KMS + Hedera",
	}

	root.AddCommand(
		setupCmd(),
		keysCmd(),
		transferCmd(),
		approveCmd(),
		statusCmd(),
		rotateCmd(),
		auditCmd(),
		serveCmd(),
	)

	if err := root.Execute(); err != nil {
		os.Exit(1)
	}
}

// ─── setup ───────────────────────────────────────────────────────────────────

func setupCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "setup",
		Short: "Create 3 KMS keys, Hedera threshold account, and HCS audit topic",
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := context.Background()

			cfg, err := config.Load()
			if err != nil {
				return err
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			roles := []struct {
				name  string
				alias string
			}{
				{"CFO", "alias/vault-cfo"},
				{"CTO", "alias/vault-cto"},
				{"Compliance", "alias/vault-compliance"},
			}

			keyIDs := make([]string, 3)

			fmt.Println("Creating KMS signing keys...")
			for i, r := range roles {
				keyID, err := kmsClient.CreateSigningKey(ctx, fmt.Sprintf("Vault %s signing key", r.name))
				if err != nil {
					return fmt.Errorf("create %s key: %w", r.name, err)
				}
				keyIDs[i] = keyID

				if err := kmsClient.CreateAlias(ctx, r.alias, keyID); err != nil {
					fmt.Printf("  warning: alias creation failed (may already exist): %v\n", err)
				}

				fmt.Printf("  [+] %s key: %s\n", r.name, keyID)
			}

			// Build signers from the new keys
			signers, err := hedera.BuildSigners(ctx, kmsClient, keyIDs[0], keyIDs[1], keyIDs[2])
			if err != nil {
				return fmt.Errorf("build signers: %w", err)
			}

			fmt.Println("\nPublic keys:")
			for i, s := range signers {
				fmt.Printf("  %s: %s\n", roles[i].name, s.PublicKey.String())
			}

			// Create Hedera client
			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			// Create threshold account (2-of-3)
			fmt.Println("\nCreating Hedera threshold account (2-of-3)...")
			accountID, err := hClient.CreateThresholdAccount(signers, 10)
			if err != nil {
				return fmt.Errorf("create threshold account: %w", err)
			}
			fmt.Printf("  [+] Vault account: %s\n", accountID.String())

			// Create HCS audit topic
			fmt.Println("\nCreating HCS audit topic...")
			topicID, err := audit.CreateAuditTopic(hClient.SDK)
			if err != nil {
				return fmt.Errorf("create audit topic: %w", err)
			}
			fmt.Printf("  [+] Audit topic: %s\n", topicID.String())

			// Save to .env
			err = config.SaveSetupResult(keyIDs[0], keyIDs[1], keyIDs[2], accountID.String(), topicID.String())
			if err != nil {
				return fmt.Errorf("save config: %w", err)
			}
			fmt.Println("\nConfig saved to .env")

			// Log setup events to HCS
			logger := audit.NewLogger(hClient.SDK, topicID)
			for i, r := range roles {
				_ = logger.LogEvent(audit.EventKeyCreated, map[string]string{
					"role":   r.name,
					"key_id": keyIDs[i],
				})
			}
			_ = logger.LogEvent(audit.EventAccountCreated, map[string]string{
				"account_id": accountID.String(),
				"threshold":  "2-of-3",
			})

			fmt.Println("\nSetup complete! You can now use `vault transfer` to initiate transactions.")
			return nil
		},
	}
}

// ─── keys ────────────────────────────────────────────────────────────────────

func keysCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "keys",
		Short: "List all vault signing keys and their status",
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := context.Background()
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			roles := []struct {
				name  string
				keyID string
			}{
				{"CFO", cfg.KMSKeyCFO},
				{"CTO", cfg.KMSKeyCTO},
				{"Compliance", cfg.KMSKeyCompliance},
			}

			fmt.Println("Vault Signing Keys")
			fmt.Println(strings.Repeat("─", 60))

			for _, r := range roles {
				if r.keyID == "" {
					fmt.Printf("  %-12s [not configured]\n", r.name)
					continue
				}

				meta, err := kmsClient.DescribeKey(ctx, r.keyID)
				if err != nil {
					fmt.Printf("  %-12s [error: %v]\n", r.name, err)
					continue
				}

				fmt.Printf("  %-12s KeyID: %s\n", r.name, *meta.KeyId)
				fmt.Printf("  %-12s State: %s  Spec: %s\n", "", meta.KeyState, meta.KeySpec)

				// Get public key
				s, err := signer.NewKMSSigner(ctx, kmsClient, r.keyID, r.name)
				if err == nil {
					pubStr := s.PublicKey.String()
					if len(pubStr) > 20 {
						pubStr = pubStr[:20] + "..."
					}
					fmt.Printf("  %-12s PubKey: %s\n", "", pubStr)
				}
				fmt.Println()
			}

			if cfg.VaultAccountID != "" {
				fmt.Printf("Vault Account: %s\n", cfg.VaultAccountID)
			}
			if cfg.AuditTopicID != "" {
				fmt.Printf("Audit Topic:   %s\n", cfg.AuditTopicID)
			}

			return nil
		},
	}
}

// ─── transfer ────────────────────────────────────────────────────────────────

func transferCmd() *cobra.Command {
	var amount float64
	var to string
	var role string

	cmd := &cobra.Command{
		Use:   "transfer",
		Short: "Initiate a scheduled HBAR transfer (needs 2-of-3 approval)",
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := context.Background()
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			if cfg.VaultAccountID == "" {
				return fmt.Errorf("vault not set up. Run `vault setup` first")
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			keyID, err := cfg.RoleKeyID(role)
			if err != nil {
				return err
			}
			if keyID == "" {
				return fmt.Errorf("KMS key for role %q not configured", role)
			}

			initiator, err := signer.NewKMSSigner(ctx, kmsClient, keyID, role)
			if err != nil {
				return err
			}

			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			fromID, _ := hiero.AccountIDFromString(cfg.VaultAccountID)
			toID, err := hiero.AccountIDFromString(to)
			if err != nil {
				return fmt.Errorf("invalid recipient: %w", err)
			}

			fmt.Printf("Initiating transfer: %.2f HBAR from %s to %s\n", amount, fromID, toID)
			fmt.Printf("Signer: %s\n\n", strings.ToUpper(role))

			scheduleID, err := hClient.CreateScheduledTransfer(
				fromID, toID,
				hiero.HbarFrom(amount, hiero.HbarUnits.Hbar),
				initiator,
			)
			if err != nil {
				return fmt.Errorf("create scheduled transfer: %w", err)
			}

			fmt.Printf("[+] Transfer scheduled!\n")
			fmt.Printf("    Schedule ID: %s\n", scheduleID.String())
			fmt.Printf("    Needs 1 more approval. Run:\n")
			fmt.Printf("    vault approve --schedule %s --signer <cto|compliance>\n", scheduleID.String())

			// Audit log
			if cfg.AuditTopicID != "" {
				topicID, _ := hiero.TopicIDFromString(cfg.AuditTopicID)
				logger := audit.NewLogger(hClient.SDK, topicID)
				_ = logger.LogEvent(audit.EventTransferInitiated, map[string]string{
					"signer":      role,
					"from":        fromID.String(),
					"to":          toID.String(),
					"amount_hbar": fmt.Sprintf("%.2f", amount),
					"schedule_id": scheduleID.String(),
				})
			}

			return nil
		},
	}

	cmd.Flags().Float64Var(&amount, "amount", 0, "Amount of HBAR to transfer")
	cmd.Flags().StringVar(&to, "to", "", "Recipient account ID (e.g., 0.0.12345)")
	cmd.Flags().StringVar(&role, "signer", "", "Signing role: cfo, cto, or compliance")
	cmd.MarkFlagRequired("amount")
	cmd.MarkFlagRequired("to")
	cmd.MarkFlagRequired("signer")

	return cmd
}

// ─── approve ─────────────────────────────────────────────────────────────────

func approveCmd() *cobra.Command {
	var scheduleIDStr string
	var role string

	cmd := &cobra.Command{
		Use:   "approve",
		Short: "Approve a pending scheduled transaction",
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := context.Background()
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			keyID, err := cfg.RoleKeyID(role)
			if err != nil {
				return err
			}
			if keyID == "" {
				return fmt.Errorf("KMS key for role %q not configured", role)
			}

			approver, err := signer.NewKMSSigner(ctx, kmsClient, keyID, role)
			if err != nil {
				return err
			}

			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			scheduleID, err := hiero.ScheduleIDFromString(scheduleIDStr)
			if err != nil {
				return fmt.Errorf("invalid schedule ID: %w", err)
			}

			fmt.Printf("Approving schedule %s as %s...\n", scheduleID, strings.ToUpper(role))

			executed, err := hClient.ApproveScheduled(scheduleID, approver)
			if err != nil {
				return fmt.Errorf("approve scheduled tx: %w", err)
			}

			if executed {
				fmt.Println("[+] Threshold met! Transaction executed.")
			} else {
				fmt.Println("[+] Signature added. Waiting for more approvals.")
			}

			// Audit log
			if cfg.AuditTopicID != "" {
				topicID, _ := hiero.TopicIDFromString(cfg.AuditTopicID)
				logger := audit.NewLogger(hClient.SDK, topicID)
				_ = logger.LogEvent(audit.EventTransferApproved, map[string]string{
					"signer":      role,
					"schedule_id": scheduleIDStr,
				})
				if executed {
					_ = logger.LogEvent(audit.EventTransferExecuted, map[string]string{
						"schedule_id": scheduleIDStr,
					})
				}
			}

			return nil
		},
	}

	cmd.Flags().StringVar(&scheduleIDStr, "schedule", "", "Schedule ID to approve")
	cmd.Flags().StringVar(&role, "signer", "", "Signing role: cfo, cto, or compliance")
	cmd.MarkFlagRequired("schedule")
	cmd.MarkFlagRequired("signer")

	return cmd
}

// ─── status ──────────────────────────────────────────────────────────────────

func statusCmd() *cobra.Command {
	var scheduleIDStr string

	cmd := &cobra.Command{
		Use:   "status",
		Short: "Check the status of a scheduled transaction",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			scheduleID, err := hiero.ScheduleIDFromString(scheduleIDStr)
			if err != nil {
				return fmt.Errorf("invalid schedule ID: %w", err)
			}

			info, err := hClient.GetScheduleInfo(scheduleID)
			if err != nil {
				return fmt.Errorf("get schedule info: %w", err)
			}

			fmt.Printf("Schedule:    %s\n", scheduleID)
			fmt.Printf("Memo:        %s\n", info.Memo)

			if info.ExecutedAt != nil && !info.ExecutedAt.IsZero() {
				fmt.Printf("Status:      EXECUTED at %s\n", info.ExecutedAt.String())
			} else if info.DeletedAt != nil && !info.DeletedAt.IsZero() {
				fmt.Printf("Status:      DELETED at %s\n", info.DeletedAt.String())
			} else {
				fmt.Printf("Status:      PENDING\n")
				fmt.Printf("Expires:     %s\n", info.ExpirationTime.String())
			}

			if info.Signatories != nil {
				fmt.Printf("Signatories: %s\n", info.Signatories.String())
			}

			return nil
		},
	}

	cmd.Flags().StringVar(&scheduleIDStr, "schedule", "", "Schedule ID to check")
	cmd.MarkFlagRequired("schedule")

	return cmd
}

// ─── rotate ──────────────────────────────────────────────────────────────────

func rotateCmd() *cobra.Command {
	var role string

	cmd := &cobra.Command{
		Use:   "rotate",
		Short: "Rotate a KMS signing key for a role",
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := context.Background()
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			if cfg.VaultAccountID == "" {
				return fmt.Errorf("vault not set up. Run `vault setup` first")
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			// Create new KMS key
			fmt.Printf("Rotating %s key...\n", strings.ToUpper(role))
			newKeyID, err := kmsClient.CreateSigningKey(ctx, fmt.Sprintf("Vault %s signing key (rotated)", role))
			if err != nil {
				return fmt.Errorf("create new key: %w", err)
			}
			fmt.Printf("  [+] New key: %s\n", newKeyID)

			// Build all signers (old keys)
			oldSigners, err := hedera.BuildSigners(ctx, kmsClient, cfg.KMSKeyCFO, cfg.KMSKeyCTO, cfg.KMSKeyCompliance)
			if err != nil {
				return fmt.Errorf("build old signers: %w", err)
			}

			// Build new key list with the rotated key
			newKeyCFO, newKeyCTO, newKeyCompliance := cfg.KMSKeyCFO, cfg.KMSKeyCTO, cfg.KMSKeyCompliance
			switch strings.ToLower(role) {
			case "cfo":
				newKeyCFO = newKeyID
			case "cto":
				newKeyCTO = newKeyID
			case "compliance":
				newKeyCompliance = newKeyID
			}

			newSigners, err := hedera.BuildSigners(ctx, kmsClient, newKeyCFO, newKeyCTO, newKeyCompliance)
			if err != nil {
				return fmt.Errorf("build new signers: %w", err)
			}

			newPubKeys := make([]hiero.PublicKey, 3)
			for i, s := range newSigners {
				newPubKeys[i] = s.PublicKey
			}

			newKeyList := hiero.KeyListWithThreshold(2).
				AddAllPublicKeys(newPubKeys)

			// Update Hedera account key
			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			accountID, _ := hiero.AccountIDFromString(cfg.VaultAccountID)

			// Need old signers (at least 2) + new signer for the rotated role
			var oldSignerSlice []*signer.KMSSigner
			for _, s := range oldSigners {
				if s != nil {
					oldSignerSlice = append(oldSignerSlice, s)
				}
			}

			newSigner, err := signer.NewKMSSigner(ctx, kmsClient, newKeyID, role)
			if err != nil {
				return fmt.Errorf("create new signer: %w", err)
			}

			fmt.Println("  Updating Hedera account key...")
			err = hClient.UpdateAccountKey(accountID, newKeyList, oldSignerSlice, []*signer.KMSSigner{newSigner})
			if err != nil {
				return fmt.Errorf("update account key: %w", err)
			}

			// Save new key ID to .env
			err = config.SaveSetupResult(newKeyCFO, newKeyCTO, newKeyCompliance, cfg.VaultAccountID, cfg.AuditTopicID)
			if err != nil {
				return fmt.Errorf("save config: %w", err)
			}

			fmt.Printf("  [+] Key rotated and account updated.\n")

			// Audit log
			if cfg.AuditTopicID != "" {
				topicID, _ := hiero.TopicIDFromString(cfg.AuditTopicID)
				logger := audit.NewLogger(hClient.SDK, topicID)
				_ = logger.LogEvent(audit.EventKeyRotated, map[string]string{
					"role":       role,
					"old_key_id": func() string { id, _ := cfg.RoleKeyID(role); return id }(),
					"new_key_id": newKeyID,
				})
			}

			return nil
		},
	}

	cmd.Flags().StringVar(&role, "role", "", "Role to rotate: cfo, cto, or compliance")
	cmd.MarkFlagRequired("role")

	return cmd
}

// ─── audit ───────────────────────────────────────────────────────────────────

func auditCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "audit",
		Short: "Show recent audit log entries from HCS",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			if cfg.AuditTopicID == "" {
				return fmt.Errorf("no audit topic configured. Run `vault setup` first")
			}

			fmt.Printf("Audit Topic: %s\n", cfg.AuditTopicID)
			fmt.Printf("View full audit log on HashScan:\n")
			fmt.Printf("  https://hashscan.io/testnet/topic/%s\n", cfg.AuditTopicID)
			fmt.Println("\nNote: HCS messages can be queried via the Hedera Mirror Node REST API:")
			fmt.Printf("  https://testnet.mirrornode.hedera.com/api/v1/topics/%s/messages\n", cfg.AuditTopicID)

			return nil
		},
	}
}

// ─── serve ───────────────────────────────────────────────────────────────────

func serveCmd() *cobra.Command {
	var port int
	var frontendDir string

	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Start the API server (serves frontend + REST API)",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfg, err := config.Load()
			if err != nil {
				return err
			}

			kmsClient, err := vaultkms.NewClient(cfg.AWSRegion)
			if err != nil {
				return err
			}

			hClient, err := hedera.NewClient(cfg.HederaNetwork, cfg.OperatorID, cfg.OperatorKey, kmsClient)
			if err != nil {
				return err
			}

			srv := api.NewServer(cfg, kmsClient, hClient, frontendDir)

			addr := fmt.Sprintf(":%d", port)
			fmt.Printf("Vault server running at http://localhost%s\n", addr)
			fmt.Printf("  API:      http://localhost%s/api/status\n", addr)
			if frontendDir != "" {
				fmt.Printf("  Frontend: http://localhost%s\n", addr)
			}

			return http.ListenAndServe(addr, srv.Handler())
		},
	}

	cmd.Flags().IntVar(&port, "port", 3000, "Port to listen on")
	cmd.Flags().StringVar(&frontendDir, "frontend", "./frontend/dist", "Path to frontend build directory")

	return cmd
}
