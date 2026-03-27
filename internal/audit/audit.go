package audit

import (
	"encoding/json"
	"fmt"
	"time"

	hiero "github.com/hiero-ledger/hiero-sdk-go/v2/sdk"
)

type EventType string

const (
	EventKeyCreated         EventType = "KEY_CREATED"
	EventAccountCreated     EventType = "ACCOUNT_CREATED"
	EventTransferInitiated  EventType = "TRANSFER_INITIATED"
	EventTransferApproved   EventType = "TRANSFER_APPROVED"
	EventTransferExecuted   EventType = "TRANSFER_EXECUTED"
	EventKeyRotated         EventType = "KEY_ROTATED"
)

type AuditEvent struct {
	Action    EventType         `json:"action"`
	Timestamp string            `json:"timestamp"`
	Details   map[string]string `json:"details"`
}

type Logger struct {
	client  *hiero.Client
	topicID hiero.TopicID
}

func NewLogger(client *hiero.Client, topicID hiero.TopicID) *Logger {
	return &Logger{client: client, topicID: topicID}
}

// CreateAuditTopic creates an HCS topic for audit logging.
func CreateAuditTopic(client *hiero.Client) (hiero.TopicID, error) {
	tx, err := hiero.NewTopicCreateTransaction().
		SetAdminKey(client.GetOperatorPublicKey()).
		SetSubmitKey(client.GetOperatorPublicKey()).
		SetTopicMemo("vault-audit-log").
		Execute(client)
	if err != nil {
		return hiero.TopicID{}, fmt.Errorf("execute topic create tx: %w", err)
	}

	receipt, err := tx.GetReceipt(client)
	if err != nil {
		return hiero.TopicID{}, fmt.Errorf("get topic create receipt: %w", err)
	}

	return *receipt.TopicID, nil
}

// LogEvent publishes an audit event to the HCS topic.
func (l *Logger) LogEvent(action EventType, details map[string]string) error {
	event := AuditEvent{
		Action:    action,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Details:   details,
	}

	data, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("marshal audit event: %w", err)
	}

	resp, err := hiero.NewTopicMessageSubmitTransaction().
		SetTopicID(l.topicID).
		SetMessage(data).
		Execute(l.client)
	if err != nil {
		return fmt.Errorf("submit audit message: %w", err)
	}

	_, err = resp.GetReceipt(l.client)
	if err != nil {
		return fmt.Errorf("get audit message receipt: %w", err)
	}

	return nil
}
