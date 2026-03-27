package hedera

import (
	"context"
	"fmt"
	"time"

	hiero "github.com/hiero-ledger/hiero-sdk-go/v2/sdk"

	vaultkms "github.com/Gmin2/vault/internal/kms"
	"github.com/Gmin2/vault/internal/signer"
)

type Client struct {
	SDK    *hiero.Client
	KMS    *vaultkms.Client
}

func NewClient(network, operatorID, operatorKey string, kmsClient *vaultkms.Client) (*Client, error) {
	sdk, err := hiero.ClientForName(network)
	if err != nil {
		return nil, fmt.Errorf("create Hedera client: %w", err)
	}

	accID, err := hiero.AccountIDFromString(operatorID)
	if err != nil {
		return nil, fmt.Errorf("parse operator ID: %w", err)
	}

	// Try ECDSA first (handles 0x prefix), then fall back to generic
	privKey, err := hiero.PrivateKeyFromStringECDSA(operatorKey)
	if err != nil {
		privKey, err = hiero.PrivateKeyFromString(operatorKey)
		if err != nil {
			return nil, fmt.Errorf("parse operator key: %w", err)
		}
	}

	sdk.SetOperator(accID, privKey)

	return &Client{SDK: sdk, KMS: kmsClient}, nil
}

// CreateThresholdAccount creates a Hedera account with a 2-of-3 threshold key.
func (c *Client) CreateThresholdAccount(signers [3]*signer.KMSSigner, initialBalance float64) (hiero.AccountID, error) {
	pubKeys := make([]hiero.PublicKey, 3)
	for i, s := range signers {
		pubKeys[i] = s.PublicKey
	}

	keyList := hiero.KeyListWithThreshold(2).
		AddAllPublicKeys(pubKeys)

	tx, err := hiero.NewAccountCreateTransaction().
		SetKeyWithoutAlias(keyList).
		SetInitialBalance(hiero.HbarFrom(initialBalance, hiero.HbarUnits.Hbar)).
		SetTransactionMemo("vault: threshold account (2-of-3)").
		FreezeWith(c.SDK)
	if err != nil {
		return hiero.AccountID{}, fmt.Errorf("freeze account create tx: %w", err)
	}

	resp, err := tx.Execute(c.SDK)
	if err != nil {
		return hiero.AccountID{}, fmt.Errorf("execute account create tx: %w", err)
	}

	receipt, err := resp.GetReceipt(c.SDK)
	if err != nil {
		return hiero.AccountID{}, fmt.Errorf("get account create receipt: %w", err)
	}

	return *receipt.AccountID, nil
}

// CreateScheduledTransfer creates a scheduled HBAR transfer that needs 2-of-3 signatures.
// The initiating signer's signature is included in the schedule creation.
func (c *Client) CreateScheduledTransfer(
	from, to hiero.AccountID,
	amount hiero.Hbar,
	initiator *signer.KMSSigner,
) (*hiero.ScheduleID, error) {
	// Build the inner transfer transaction
	transfer := hiero.NewTransferTransaction().
		AddHbarTransfer(from, amount.Negated()).
		AddHbarTransfer(to, amount)

	transfer, err := transfer.FreezeWith(c.SDK)
	if err != nil {
		return nil, fmt.Errorf("freeze transfer tx: %w", err)
	}

	// Sign with the initiator's KMS key
	transfer = transfer.SignWith(initiator.PublicKey, initiator.SignFunc)

	// Wrap in a scheduled transaction
	scheduleTx, err := hiero.NewScheduleCreateTransaction().
		SetScheduledTransaction(transfer)
	if err != nil {
		return nil, fmt.Errorf("set scheduled transaction: %w", err)
	}

	scheduleTx = scheduleTx.
		SetPayerAccountID(from).
		SetExpirationTime(time.Now().Add(24 * time.Hour)).
		SetWaitForExpiry(false).
		SetScheduleMemo("vault: scheduled transfer")

	resp, err := scheduleTx.Execute(c.SDK)
	if err != nil {
		return nil, fmt.Errorf("execute schedule create tx: %w", err)
	}

	receipt, err := resp.GetReceipt(c.SDK)
	if err != nil {
		return nil, fmt.Errorf("get schedule create receipt: %w", err)
	}

	return receipt.ScheduleID, nil
}

// ApproveScheduled adds a signature to a pending scheduled transaction.
func (c *Client) ApproveScheduled(
	scheduleID hiero.ScheduleID,
	approver *signer.KMSSigner,
) (executed bool, err error) {
	tx, err := hiero.NewScheduleSignTransaction().
		SetScheduleID(scheduleID).
		FreezeWith(c.SDK)
	if err != nil {
		return false, fmt.Errorf("freeze schedule sign tx: %w", err)
	}

	tx = tx.SignWith(approver.PublicKey, approver.SignFunc)

	resp, err := tx.Execute(c.SDK)
	if err != nil {
		return false, fmt.Errorf("execute schedule sign tx: %w", err)
	}

	receipt, err := resp.GetReceipt(c.SDK)
	if err != nil {
		// If already executed, that's success
		if err.Error() == "exceptional receipt status: SCHEDULE_ALREADY_EXECUTED" {
			return true, nil
		}
		return false, fmt.Errorf("get schedule sign receipt: %w", err)
	}

	// Check if the scheduled tx got executed
	if receipt.ScheduledTransactionID != nil {
		return true, nil
	}

	return false, nil
}

// GetScheduleInfo queries the status of a scheduled transaction.
func (c *Client) GetScheduleInfo(scheduleID hiero.ScheduleID) (*hiero.ScheduleInfo, error) {
	info, err := hiero.NewScheduleInfoQuery().
		SetScheduleID(scheduleID).
		Execute(c.SDK)
	if err != nil {
		return nil, fmt.Errorf("query schedule info: %w", err)
	}
	return &info, nil
}

// UpdateAccountKey updates the account key to a new threshold key list.
// Both old signers (2-of-3) and new signers must sign.
func (c *Client) UpdateAccountKey(
	accountID hiero.AccountID,
	newKeyList *hiero.KeyList,
	oldSigners []*signer.KMSSigner,
	newSigners []*signer.KMSSigner,
) error {
	tx, err := hiero.NewAccountUpdateTransaction().
		SetAccountID(accountID).
		SetKey(newKeyList).
		FreezeWith(c.SDK)
	if err != nil {
		return fmt.Errorf("freeze account update tx: %w", err)
	}

	// Sign with old signers (need 2-of-3)
	for _, s := range oldSigners {
		tx = tx.SignWith(s.PublicKey, s.SignFunc)
	}

	// Sign with new signers
	for _, s := range newSigners {
		tx = tx.SignWith(s.PublicKey, s.SignFunc)
	}

	resp, err := tx.Execute(c.SDK)
	if err != nil {
		return fmt.Errorf("execute account update tx: %w", err)
	}

	_, err = resp.GetReceipt(c.SDK)
	if err != nil {
		return fmt.Errorf("get account update receipt: %w", err)
	}

	return nil
}

// GetAccountBalance queries the HBAR balance of an account.
func (c *Client) GetAccountBalance(accountID hiero.AccountID) (hiero.Hbar, error) {
	balance, err := hiero.NewAccountBalanceQuery().
		SetAccountID(accountID).
		Execute(c.SDK)
	if err != nil {
		return hiero.Hbar{}, fmt.Errorf("query account balance: %w", err)
	}
	return balance.Hbars, nil
}

// BuildSigners creates KMS signers for all 3 roles.
func BuildSigners(ctx context.Context, kmsClient *vaultkms.Client, keyCFO, keyCTO, keyCompliance string) ([3]*signer.KMSSigner, error) {
	roles := [3]struct {
		keyID string
		name  string
	}{
		{keyCFO, "cfo"},
		{keyCTO, "cto"},
		{keyCompliance, "compliance"},
	}

	var signers [3]*signer.KMSSigner
	for i, r := range roles {
		if r.keyID == "" {
			continue
		}
		s, err := signer.NewKMSSigner(ctx, kmsClient, r.keyID, r.name)
		if err != nil {
			return signers, fmt.Errorf("create signer for %s: %w", r.name, err)
		}
		signers[i] = s
	}

	return signers, nil
}

// Unused import guard
var _ = context.Background
