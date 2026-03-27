package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	hiero "github.com/hiero-ledger/hiero-sdk-go/v2/sdk"

	"github.com/Gmin2/vault/internal/audit"
	"github.com/Gmin2/vault/internal/config"
	"github.com/Gmin2/vault/internal/hedera"
	vaultkms "github.com/Gmin2/vault/internal/kms"
	"github.com/Gmin2/vault/internal/signer"
)

type Server struct {
	cfg       *config.Config
	kms       *vaultkms.Client
	hedera    *hedera.Client
	mux       *http.ServeMux
	frontendDir string
}

func NewServer(cfg *config.Config, kmsClient *vaultkms.Client, hClient *hedera.Client, frontendDir string) *Server {
	s := &Server{
		cfg:         cfg,
		kms:         kmsClient,
		hedera:      hClient,
		mux:         http.NewServeMux(),
		frontendDir: frontendDir,
	}
	s.routes()
	return s
}

func (s *Server) Handler() http.Handler {
	return s.mux
}

func (s *Server) routes() {
	s.mux.HandleFunc("GET /api/status", s.handleStatus)
	s.mux.HandleFunc("GET /api/keys", s.handleKeys)
	s.mux.HandleFunc("POST /api/keys/rotate", s.handleRotate)
	s.mux.HandleFunc("POST /api/transfer", s.handleTransfer)
	s.mux.HandleFunc("POST /api/approve", s.handleApprove)
	s.mux.HandleFunc("GET /api/transfers", s.handleTransfers)
	s.mux.HandleFunc("GET /api/audit", s.handleAudit)

	// Serve frontend static files
	if s.frontendDir != "" {
		fs := http.FileServer(spaHandler{dir: http.Dir(s.frontendDir)})
		s.mux.Handle("/", fs)
	}
}

// spaHandler serves index.html for any path that doesn't match a real file (SPA routing).
type spaHandler struct {
	dir http.Dir
}

func (h spaHandler) Open(name string) (http.File, error) {
	f, err := h.dir.Open(name)
	if err != nil {
		// Fall back to index.html for SPA client-side routing
		return h.dir.Open("/index.html")
	}
	return f, nil
}

// ─── GET /api/status ─────────────────────────────────────────────────────────

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	balance := "0"
	if s.cfg.VaultAccountID != "" {
		accID, err := hiero.AccountIDFromString(s.cfg.VaultAccountID)
		if err == nil {
			hbar, err := s.hedera.GetAccountBalance(accID)
			if err == nil {
				balance = fmt.Sprintf("%.2f", hbar.As(hiero.HbarUnits.Hbar))
			}
		}
	}

	// Count active keys
	activeKeys := 0
	for _, keyID := range []string{s.cfg.KMSKeyCFO, s.cfg.KMSKeyCTO, s.cfg.KMSKeyCompliance} {
		if keyID != "" {
			meta, err := s.kms.DescribeKey(ctx, keyID)
			if err == nil && string(meta.KeyState) == "Enabled" {
				activeKeys++
			}
		}
	}

	writeJSON(w, map[string]any{
		"balance":       balance,
		"pending_count": 0, // TODO: track pending schedules in state
		"active_keys":   activeKeys,
		"vault_account": s.cfg.VaultAccountID,
		"network":       s.cfg.HederaNetwork,
	})
}

// ─── GET /api/keys ───────────────────────────────────────────────────────────

func (s *Server) handleKeys(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	roles := []struct {
		name  string
		keyID string
	}{
		{"cfo", s.cfg.KMSKeyCFO},
		{"cto", s.cfg.KMSKeyCTO},
		{"compliance", s.cfg.KMSKeyCompliance},
	}

	var keys []map[string]string
	for _, role := range roles {
		if role.keyID == "" {
			continue
		}
		meta, err := s.kms.DescribeKey(ctx, role.keyID)
		if err != nil {
			keys = append(keys, map[string]string{
				"role": role.name, "key_id": role.keyID, "state": "Error", "spec": "", "created": "", "public_key": "",
			})
			continue
		}

		pubKey := ""
		sig, err := signer.NewKMSSigner(ctx, s.kms, role.keyID, role.name)
		if err == nil {
			pubKey = sig.PublicKey.String()
		}

		keys = append(keys, map[string]string{
			"role":       role.name,
			"key_id":     *meta.KeyId,
			"state":      string(meta.KeyState),
			"spec":       string(meta.KeySpec),
			"created":    meta.CreationDate.Format(time.RFC3339),
			"public_key": pubKey,
		})
	}

	writeJSON(w, keys)
}

// ─── POST /api/keys/rotate ──────────────────────────────────────────────────

func (s *Server) handleRotate(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	var req struct {
		Role string `json:"role"`
	}
	if err := readJSON(r, &req); err != nil {
		httpErr(w, "invalid request body", 400)
		return
	}

	role := strings.ToLower(req.Role)

	// Create new KMS key
	newKeyID, err := s.kms.CreateSigningKey(ctx, fmt.Sprintf("Vault %s signing key (rotated)", role))
	if err != nil {
		httpErr(w, fmt.Sprintf("create key: %v", err), 500)
		return
	}

	// Build all signers (old keys)
	oldSigners, err := hedera.BuildSigners(ctx, s.kms, s.cfg.KMSKeyCFO, s.cfg.KMSKeyCTO, s.cfg.KMSKeyCompliance)
	if err != nil {
		httpErr(w, fmt.Sprintf("build old signers: %v", err), 500)
		return
	}

	// Build new key list
	newKeyCFO, newKeyCTO, newKeyCompliance := s.cfg.KMSKeyCFO, s.cfg.KMSKeyCTO, s.cfg.KMSKeyCompliance
	switch role {
	case "cfo":
		newKeyCFO = newKeyID
	case "cto":
		newKeyCTO = newKeyID
	case "compliance":
		newKeyCompliance = newKeyID
	default:
		httpErr(w, "invalid role", 400)
		return
	}

	newSignersList, err := hedera.BuildSigners(ctx, s.kms, newKeyCFO, newKeyCTO, newKeyCompliance)
	if err != nil {
		httpErr(w, fmt.Sprintf("build new signers: %v", err), 500)
		return
	}

	newPubKeys := make([]hiero.PublicKey, 3)
	for i, sg := range newSignersList {
		newPubKeys[i] = sg.PublicKey
	}
	newKeyList := hiero.KeyListWithThreshold(2).AddAllPublicKeys(newPubKeys)

	accountID, _ := hiero.AccountIDFromString(s.cfg.VaultAccountID)

	var oldSignerSlice []*signer.KMSSigner
	for _, sg := range oldSigners {
		if sg != nil {
			oldSignerSlice = append(oldSignerSlice, sg)
		}
	}

	newSigner, err := signer.NewKMSSigner(ctx, s.kms, newKeyID, role)
	if err != nil {
		httpErr(w, fmt.Sprintf("create new signer: %v", err), 500)
		return
	}

	err = s.hedera.UpdateAccountKey(accountID, newKeyList, oldSignerSlice, []*signer.KMSSigner{newSigner})
	if err != nil {
		httpErr(w, fmt.Sprintf("update account key: %v", err), 500)
		return
	}

	// Save to .env
	_ = config.SaveSetupResult(newKeyCFO, newKeyCTO, newKeyCompliance, s.cfg.VaultAccountID, s.cfg.AuditTopicID)
	// Update in-memory config
	s.cfg.KMSKeyCFO = newKeyCFO
	s.cfg.KMSKeyCTO = newKeyCTO
	s.cfg.KMSKeyCompliance = newKeyCompliance

	// Audit
	if s.cfg.AuditTopicID != "" {
		topicID, _ := hiero.TopicIDFromString(s.cfg.AuditTopicID)
		logger := audit.NewLogger(s.hedera.SDK, topicID)
		_ = logger.LogEvent(audit.EventKeyRotated, map[string]string{
			"role": role, "new_key_id": newKeyID,
		})
	}

	writeJSON(w, map[string]string{
		"new_key_id": newKeyID,
		"message":    fmt.Sprintf("%s key rotated successfully", strings.ToUpper(role)),
	})
}

// ─── POST /api/transfer ─────────────────────────────────────────────────────

func (s *Server) handleTransfer(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	var req struct {
		Amount float64 `json:"amount"`
		To     string  `json:"to"`
		Signer string  `json:"signer"`
	}
	if err := readJSON(r, &req); err != nil {
		httpErr(w, "invalid request body", 400)
		return
	}

	keyID, err := s.cfg.RoleKeyID(req.Signer)
	if err != nil || keyID == "" {
		httpErr(w, fmt.Sprintf("invalid signer: %s", req.Signer), 400)
		return
	}

	initiator, err := signer.NewKMSSigner(ctx, s.kms, keyID, req.Signer)
	if err != nil {
		httpErr(w, fmt.Sprintf("create signer: %v", err), 500)
		return
	}

	fromID, _ := hiero.AccountIDFromString(s.cfg.VaultAccountID)
	toID, err := hiero.AccountIDFromString(req.To)
	if err != nil {
		httpErr(w, fmt.Sprintf("invalid recipient: %v", err), 400)
		return
	}

	scheduleID, err := s.hedera.CreateScheduledTransfer(
		fromID, toID,
		hiero.HbarFrom(req.Amount, hiero.HbarUnits.Hbar),
		initiator,
	)
	if err != nil {
		httpErr(w, fmt.Sprintf("create scheduled transfer: %v", err), 500)
		return
	}

	// Audit
	if s.cfg.AuditTopicID != "" {
		topicID, _ := hiero.TopicIDFromString(s.cfg.AuditTopicID)
		logger := audit.NewLogger(s.hedera.SDK, topicID)
		_ = logger.LogEvent(audit.EventTransferInitiated, map[string]string{
			"signer": req.Signer, "from": fromID.String(), "to": toID.String(),
			"amount_hbar": fmt.Sprintf("%.2f", req.Amount), "schedule_id": scheduleID.String(),
		})
	}

	writeJSON(w, map[string]string{
		"schedule_id": scheduleID.String(),
		"message":     "Transfer scheduled",
	})
}

// ─── POST /api/approve ──────────────────────────────────────────────────────

func (s *Server) handleApprove(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	var req struct {
		ScheduleID string `json:"schedule_id"`
		Signer     string `json:"signer"`
	}
	if err := readJSON(r, &req); err != nil {
		httpErr(w, "invalid request body", 400)
		return
	}

	keyID, err := s.cfg.RoleKeyID(req.Signer)
	if err != nil || keyID == "" {
		httpErr(w, fmt.Sprintf("invalid signer: %s", req.Signer), 400)
		return
	}

	approver, err := signer.NewKMSSigner(ctx, s.kms, keyID, req.Signer)
	if err != nil {
		httpErr(w, fmt.Sprintf("create signer: %v", err), 500)
		return
	}

	scheduleID, err := hiero.ScheduleIDFromString(req.ScheduleID)
	if err != nil {
		httpErr(w, fmt.Sprintf("invalid schedule ID: %v", err), 400)
		return
	}

	executed, err := s.hedera.ApproveScheduled(scheduleID, approver)
	if err != nil {
		httpErr(w, fmt.Sprintf("approve: %v", err), 500)
		return
	}

	// Audit
	if s.cfg.AuditTopicID != "" {
		topicID, _ := hiero.TopicIDFromString(s.cfg.AuditTopicID)
		logger := audit.NewLogger(s.hedera.SDK, topicID)
		_ = logger.LogEvent(audit.EventTransferApproved, map[string]string{
			"signer": req.Signer, "schedule_id": req.ScheduleID,
		})
		if executed {
			_ = logger.LogEvent(audit.EventTransferExecuted, map[string]string{
				"schedule_id": req.ScheduleID,
			})
		}
	}

	msg := "Signature added. Waiting for more approvals."
	if executed {
		msg = "Threshold met! Transaction executed."
	}
	writeJSON(w, map[string]any{
		"executed": executed,
		"message":  msg,
	})
}

// ─── GET /api/transfers ─────────────────────────────────────────────────────

func (s *Server) handleTransfers(w http.ResponseWriter, _ *http.Request) {
	// For now return empty — tracking pending/history requires persistent state
	// which we can add with a simple JSON file store later
	writeJSON(w, map[string]any{
		"pending": []any{},
		"history": []any{},
	})
}

// ─── GET /api/audit ─────────────────────────────────────────────────────────

func (s *Server) handleAudit(w http.ResponseWriter, r *http.Request) {
	if s.cfg.AuditTopicID == "" {
		writeJSON(w, map[string]any{"events": []any{}})
		return
	}

	limit := 50
	if l := r.URL.Query().Get("limit"); l != "" {
		if n, err := strconv.Atoi(l); err == nil && n > 0 {
			limit = n
		}
	}
	filterType := r.URL.Query().Get("type")

	// Fetch from Hedera Mirror Node
	url := fmt.Sprintf("https://testnet.mirrornode.hedera.com/api/v1/topics/%s/messages?limit=%d&order=desc",
		s.cfg.AuditTopicID, limit)

	resp, err := http.Get(url)
	if err != nil {
		httpErr(w, fmt.Sprintf("mirror node request: %v", err), 502)
		return
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	var mirrorResp struct {
		Messages []struct {
			Message          string `json:"message"`
			ConsensusTimestamp string `json:"consensus_timestamp"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(body, &mirrorResp); err != nil {
		httpErr(w, fmt.Sprintf("parse mirror response: %v", err), 502)
		return
	}

	var events []map[string]any
	for _, msg := range mirrorResp.Messages {
		decoded, err := base64.StdEncoding.DecodeString(msg.Message)
		if err != nil {
			continue
		}
		var event map[string]any
		if err := json.Unmarshal(decoded, &event); err != nil {
			continue
		}

		// Apply filter
		if filterType != "" {
			if action, ok := event["action"].(string); !ok || action != filterType {
				continue
			}
		}

		events = append(events, event)
	}

	if events == nil {
		events = []map[string]any{}
	}

	writeJSON(w, map[string]any{"events": events})
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func readJSON(r *http.Request, v any) error {
	return json.NewDecoder(r.Body).Decode(v)
}

func httpErr(w http.ResponseWriter, msg string, code int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

// Unused import guard
var _ = context.Background
var _ = log.Println
