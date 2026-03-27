# Vault — Multi-Sig Treasury for Onchain Applications

Secure key management solution using **AWS KMS** and **Hedera** that enables developers to safely manage cryptographic keys while maintaining compliance and auditability. A 2-of-3 multi-signature treasury where three roles (CFO, CTO, Compliance) each hold a hardware-backed signing key — private keys never leave the HSM.

## Architecture

```
                        +---------------------+
                        |   React Dashboard   |
                        |  (Dark/Light theme) |
                        +----------+----------+
                                   |
                              REST API (:3000)
                                   |
                        +----------+----------+
                        |    Go Backend       |
                        |  (CLI + API Server) |
                        +----+------+----+----+
                             |      |    |
               +-------------+   +--+    +-------------+
               |                 |                      |
     +---------v--------+  +----v--------+   +----------v---------+
     |    AWS KMS        |  |   Hedera    |   | Hedera Consensus   |
     |                   |  |   Network   |   | Service (HCS)      |
     | 3x ECC_SECG_P256K1| |             |   |                    |
     | SIGN_VERIFY keys  |  | Threshold   |   | Immutable Audit    |
     | (FIPS 140-2 L3)  |  | Account     |   | Trail On-Chain     |
     |                   |  | (2-of-3)    |   |                    |
     | Private keys      |  | Scheduled   |   | KEY_CREATED        |
     | NEVER leave HSM   |  | Transactions|   | TRANSFER_INITIATED |
     +-------------------+  +-------------+   | TRANSFER_APPROVED  |
                                              | TRANSFER_EXECUTED  |
                                              | KEY_ROTATED        |
                                              +--------------------+
```

### Transaction Flow

```
1. CFO initiates transfer     ──>  KMS signs with CFO key
                                        |
                                   ScheduleCreateTransaction
                                   (on-chain, waiting for sigs)
                                        |
2. CTO approves               ──>  KMS signs with CTO key
                                        |
                                   ScheduleSignTransaction
                                        |
3. Threshold met (2-of-3)     ──>  Hedera auto-executes transfer
                                        |
4. Every step audited         ──>  HCS topic message (immutable)
                                   + AWS CloudTrail log
```

## Features

| Requirement | Implementation |
|---|---|
| **AWS KMS key management** | 3 ECC_SECG_P256K1 keys (CFO, CTO, Compliance) — FIPS 140-2 Level 3 HSM |
| **Key generation & storage** | `kms:CreateKey` with SIGN_VERIFY usage, keys stored in AWS HSM hardware |
| **Key rotation** | Create new KMS key + `AccountUpdateTransaction` to swap threshold key list — zero downtime |
| **Submit transaction on Hedera** | Scheduled multi-sig HBAR transfers on testnet |
| **Access controls** | IAM policies per role + Hedera 2-of-3 threshold key |
| **Audit logging** | Dual trail: AWS CloudTrail (every KMS Sign call) + HCS on-chain immutable events |
| **Secure signing** | KMS `Sign` API — app sends Keccak256 digest, gets ECDSA signature back, private key never exposed |

## Tech Stack

**Backend:** Go, AWS SDK v2, Hedera Go SDK (hiero-sdk-go), Cobra CLI

**Frontend:** React 19, TypeScript, Tailwind CSS 4, Framer Motion, Recharts, Lucide Icons

**Infrastructure:** AWS KMS (ECC_SECG_P256K1), Hedera Testnet, HCS (Consensus Service)

## Project Structure

```
vault/
├── cmd/vault/main.go             # CLI (setup, keys, transfer, approve, status, rotate, audit, serve)
├── internal/
│   ├── api/server.go             # REST API (7 endpoints, serves frontend)
│   ├── kms/client.go             # AWS KMS wrapper (CreateKey, SignDigest, GetPublicKey)
│   ├── hedera/client.go          # Hedera ops (threshold account, scheduled tx, key update)
│   ├── signer/signer.go          # KMS→Hedera bridge (SPKI→compressed pubkey, DER→raw sig, Keccak256)
│   ├── audit/audit.go            # HCS topic creation + event logging
│   └── config/config.go          # .env config management
├── frontend/
│   └── src/
│       ├── pages/                # Dashboard, Transfers, Keys, AuditLog
│       ├── components/           # Layout, ThemeToggle, AnimatedIcons
│       └── lib/                  # API client, types, theme provider
├── .env.example
├── Makefile
└── go.mod
```

## Prerequisites

- **Go** 1.25+
- **Node.js** 18+ and **pnpm**
- **AWS Account** with KMS access (`aws configure`)
- **Hedera Testnet Account** from [portal.hedera.com](https://portal.hedera.com)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/Gmin2/vault.git
cd vault

# Backend
go mod tidy

# Frontend
cd frontend && pnpm install && cd ..
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:
```
HEDERA_OPERATOR_ID=0.0.XXXXX
HEDERA_OPERATOR_KEY=0x...your_ecdsa_private_key...
```

AWS credentials via `aws configure` or env vars in `.env`.

### 3. Initialize vault

```bash
go run ./cmd/vault/ setup
```

This creates:
- 3 AWS KMS signing keys (CFO, CTO, Compliance)
- Hedera threshold account (2-of-3)
- HCS audit topic
- Saves all IDs to `.env`

### 4. Run

**CLI mode:**
```bash
# Initiate a transfer
go run ./cmd/vault/ transfer --amount 1 --to 0.0.12345 --signer cfo

# Approve it
go run ./cmd/vault/ approve --schedule 0.0.XXXXX --signer cto

# Check keys
go run ./cmd/vault/ keys

# Rotate a key
go run ./cmd/vault/ rotate --role cfo
```

**Dashboard mode:**
```bash
# Build frontend
cd frontend && pnpm build && cd ..

# Start server (API + frontend on :3000)
go run ./cmd/vault/ serve
```

Open [http://localhost:3000](http://localhost:3000).

## CLI Commands

| Command | Description |
|---|---|
| `vault setup` | Create 3 KMS keys + Hedera threshold account + HCS topic |
| `vault keys` | List all signing keys with status |
| `vault transfer --amount N --to 0.0.X --signer ROLE` | Initiate scheduled transfer |
| `vault approve --schedule 0.0.X --signer ROLE` | Approve pending transfer |
| `vault status --schedule 0.0.X` | Check schedule status |
| `vault rotate --role ROLE` | Rotate a signing key |
| `vault audit` | Show audit log links |
| `vault serve [--port 3000]` | Start API server + dashboard |

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/status` | Vault balance, pending count, active keys |
| `GET` | `/api/keys` | All 3 keys with metadata from KMS |
| `POST` | `/api/keys/rotate` | Rotate a role's signing key |
| `POST` | `/api/transfer` | Create scheduled HBAR transfer |
| `POST` | `/api/approve` | Approve pending scheduled transaction |
| `GET` | `/api/transfers` | Pending + history transfers |
| `GET` | `/api/audit` | Audit events from HCS Mirror Node |

## Security Design

### Threat Model

| Threat | Mitigation |
|---|---|
| **Server compromised** | Private keys are in KMS HSM — attacker cannot extract them |
| **Rogue signer** | 2-of-3 threshold prevents unilateral action |
| **Audit tampering** | HCS messages are immutable on Hedera ledger |
| **Key compromise** | `vault rotate` swaps key without downtime |
| **Replay attacks** | Hedera transaction IDs are unique + time-bounded |

### Key Security Properties

- Private keys **never leave** AWS KMS FIPS 140-2 Level 3 hardware
- Application only receives **signatures**, never key material
- **Keccak256** hashing done locally, only 32-byte digest sent to KMS
- **DER→raw** signature conversion for Hedera ECDSA compatibility
- **SPKI→compressed** public key parsing for secp256k1
- All KMS operations logged in **AWS CloudTrail**
- All vault actions logged on-chain via **HCS** (tamper-proof)

### Signature Flow

```
Transaction Body Bytes
        |
   Keccak256 hash (local)
        |
   32-byte digest
        |
   AWS KMS SignDigest (ECDSA_SHA_256, MessageType: DIGEST)
        |
   DER-encoded signature
        |
   Convert to raw 64-byte (r || s)
        |
   Hedera SDK AddSignature
```

## Demo Flow

1. **Setup** — `vault setup` creates 3 KMS keys, threshold account, audit topic
2. **Transfer** — CFO initiates 1 HBAR transfer → schedule created
3. **Approve** — CTO approves → 2-of-3 threshold met → auto-executed
4. **Audit** — All events visible on HCS topic via HashScan
5. **Rotate** — Rotate CFO key → new key works immediately
6. **Dashboard** — Visual overview of keys, transfers, audit trail

## Verified On Testnet

- Vault Account: `0.0.8326935`
- HCS Audit Topic: `0.0.8326938`
- [View audit trail on HashScan](https://hashscan.io/testnet/topic/0.0.8326938)
- [Mirror Node API](https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.8326938/messages)

## License

MIT
