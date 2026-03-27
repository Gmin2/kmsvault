export interface VaultStatus {
  balance: string;
  pending_count: number;
  active_keys: number;
  vault_account: string;
  network: string;
}

export interface KeyInfo {
  role: string;
  key_id: string;
  state: string;
  spec: string;
  created: string;
  public_key: string;
}

export interface TransferRequest {
  amount: number;
  to: string;
  signer: string;
}

export interface ApproveRequest {
  schedule_id: string;
  signer: string;
}

export interface PendingTransfer {
  schedule_id: string;
  amount: string;
  to: string;
  initiator: string;
  signers: string[];
  created_at: string;
}

export interface HistoryTransfer {
  schedule_id: string;
  amount: string;
  to: string;
  status: string;
  signers: string[];
  executed_at: string;
}

export interface TransfersResponse {
  pending: PendingTransfer[];
  history: HistoryTransfer[];
}

export interface AuditEvent {
  action: string;
  timestamp: string;
  details: Record<string, string>;
}

export type EventType =
  | "KEY_CREATED"
  | "ACCOUNT_CREATED"
  | "TRANSFER_INITIATED"
  | "TRANSFER_APPROVED"
  | "TRANSFER_EXECUTED"
  | "KEY_ROTATED";
