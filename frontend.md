# Frontend Specification

## Layout

- Sidebar navigation with 4 items: Dashboard, Transfers, Keys, Audit Log
- Top bar showing: vault account ID, network badge (testnet/mainnet), vault HBAR balance

---

## Page 1: Dashboard

### Stats Row (3 cards)
- **Balance**: HBAR balance of vault account (number)
- **Pending**: count of pending scheduled transfers (number)
- **Active Keys**: count of enabled KMS keys (number, always 3)

### Signing Keys Section (3 cards in a row)
Each card shows:
- Role name (CFO / CTO / Compliance)
- Status indicator (enabled/disabled)
- Truncated Key ID
- Truncated Public Key

### Recent Activity Section (list, max 10 items)
Each item shows:
- Event type badge (KEY_CREATED, TRANSFER_INITIATED, TRANSFER_APPROVED, TRANSFER_EXECUTED, KEY_ROTATED)
- Short description (e.g. "CFO initiated 1.00 HBAR transfer to 0.0.8326295")
- Relative timestamp (e.g. "2m ago")

**Data source**: `GET /api/status`, `GET /api/keys`, `GET /api/audit?limit=10`

---

## Page 2: Transfers

### New Transfer Button
Opens a modal/dialog.

### New Transfer Modal
- Amount input (number, HBAR)
- Recipient input (text, Hedera account ID like 0.0.12345)
- Signer role dropdown (CFO / CTO / Compliance)
- Submit button
- Cancel button

**Action**: `POST /api/transfer` with `{ amount, to, signer }`

### Pending Approvals Section (list)
Each pending transfer shows:
- Amount and recipient
- Schedule ID
- Who initiated it (role name)
- Signature progress bar (e.g. 1/2)
- For each of the 3 roles: signed or not signed
- Approve button with role dropdown (only for unsigned roles)

**Approve action**: `POST /api/approve` with `{ schedule_id, signer }`

### Transfer History Section (table)
Columns:
- Amount (HBAR)
- Recipient (account ID)
- Status (executed / expired / pending)
- Signers (who signed, e.g. "CFO, CTO")
- Timestamp

**Data source**: `GET /api/transfers`

---

## Page 3: Key Management

### Key Cards (3 cards, one per role)
Each card shows:
- Role name
- Key ID (full)
- Key state (Enabled / Disabled)
- Key spec (ECC_SECG_P256K1)
- Creation date
- Public key (hex, truncated with copy button)
- Rotate button

### Rotate Confirmation Dialog
Triggered by rotate button. Shows:
- Warning text: "This will create a new KMS key and update the Hedera account. Requires 2-of-3 existing signers."
- Role name being rotated
- Confirm button
- Cancel button

**Action**: `POST /api/keys/rotate` with `{ role }`

### Security Properties Section (static text)
Bullet list:
- Private keys never leave AWS KMS HSM
- FIPS 140-2 Level 3 certified hardware
- All signing operations logged to CloudTrail
- Key rotation with zero downtime

**Data source**: `GET /api/keys`

---

## Page 4: Audit Log

### Filter Bar
- Event type filter dropdown (All, KEY_CREATED, ACCOUNT_CREATED, TRANSFER_INITIATED, TRANSFER_APPROVED, TRANSFER_EXECUTED, KEY_ROTATED)

### Event List (chronological, newest first)
Each event shows:
- Timestamp (absolute, e.g. "2026-03-22 14:55:29 UTC")
- Event type badge
- All detail fields from the event JSON (key-value pairs, e.g. signer: cfo, amount: 1.00)

### External Links Section (static)
- Link to HashScan topic page: `https://hashscan.io/testnet/topic/{topic_id}`
- Link to Mirror Node API: `https://testnet.mirrornode.hedera.com/api/v1/topics/{topic_id}/messages`

**Data source**: `GET /api/audit`

---

## API Endpoints (backend provides these)

```
GET  /api/status
Response: { balance: "8.50", pending_count: 1, active_keys: 3, vault_account: "0.0.8326935", network: "testnet" }

GET  /api/keys
Response: [ { role: "cfo", key_id: "...", state: "Enabled", spec: "ECC_SECG_P256K1", created: "...", public_key: "..." }, ... ]

POST /api/keys/rotate
Body: { role: "cfo" }
Response: { new_key_id: "...", message: "Key rotated successfully" }

POST /api/transfer
Body: { amount: 1.0, to: "0.0.12345", signer: "cfo" }
Response: { schedule_id: "0.0.8326958", message: "Transfer scheduled" }

POST /api/approve
Body: { schedule_id: "0.0.8326958", signer: "cto" }
Response: { executed: true, message: "Threshold met! Transaction executed." }

GET  /api/transfers
Response: { pending: [ { schedule_id, amount, to, initiator, signers: ["cfo"], created_at } ], history: [ { schedule_id, amount, to, status, signers, executed_at } ] }

GET  /api/audit?limit=50&type=TRANSFER_INITIATED
Response: { events: [ { action: "TRANSFER_INITIATED", timestamp: "...", details: { ... } } ] }
```
