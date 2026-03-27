import type { VaultStatus, KeyInfo, TransfersResponse, AuditEvent } from "./types";

const BASE = "/api";

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || res.statusText);
  }
  return res.json();
}

export const api = {
  getStatus: () => request<VaultStatus>("/status"),
  getKeys: () => request<KeyInfo[]>("/keys"),
  rotateKey: (role: string) =>
    request<{ new_key_id: string; message: string }>("/keys/rotate", {
      method: "POST",
      body: JSON.stringify({ role }),
    }),
  createTransfer: (amount: number, to: string, signer: string) =>
    request<{ schedule_id: string; message: string }>("/transfer", {
      method: "POST",
      body: JSON.stringify({ amount, to, signer }),
    }),
  approveTransfer: (schedule_id: string, signer: string) =>
    request<{ executed: boolean; message: string }>("/approve", {
      method: "POST",
      body: JSON.stringify({ schedule_id, signer }),
    }),
  getTransfers: () => request<TransfersResponse>("/transfers"),
  getAudit: (limit = 50, type?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (type) params.set("type", type);
    return request<{ events: AuditEvent[] }>(`/audit?${params}`);
  },
};
