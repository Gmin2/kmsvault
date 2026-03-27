import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  Plus,
  RotateCw,
  KeyRound,
  ExternalLink,
} from "lucide-react";
import type { AuditEvent, EventType } from "../lib/types";

const ease = [0.23, 1, 0.32, 1] as const;

const eventTypes: EventType[] = [
  "KEY_CREATED",
  "ACCOUNT_CREATED",
  "TRANSFER_INITIATED",
  "TRANSFER_APPROVED",
  "TRANSFER_EXECUTED",
  "KEY_ROTATED",
];

const eventIcons: Record<string, typeof ArrowUpRight> = {
  TRANSFER_INITIATED: ArrowUpRight,
  TRANSFER_APPROVED: ShieldCheck,
  TRANSFER_EXECUTED: ArrowDownLeft,
  KEY_CREATED: Plus,
  KEY_ROTATED: RotateCw,
  ACCOUNT_CREATED: KeyRound,
};

const eventAccent: Record<string, string> = {
  TRANSFER_INITIATED: "text-blue",
  TRANSFER_APPROVED: "text-warn",
  TRANSFER_EXECUTED: "text-em",
  KEY_CREATED: "text-purple",
  KEY_ROTATED: "text-orange",
  ACCOUNT_CREATED: "text-cyan",
};

const badgeBg: Record<string, string> = {
  TRANSFER_INITIATED: "border-blue/20 bg-blue/8 text-blue",
  TRANSFER_APPROVED: "border-warn/20 bg-warn/8 text-warn",
  TRANSFER_EXECUTED: "border-em/20 bg-em-dim text-em",
  KEY_CREATED: "border-purple/20 bg-purple/8 text-purple",
  KEY_ROTATED: "border-orange/20 bg-orange/8 text-orange",
  ACCOUNT_CREATED: "border-cyan/20 bg-cyan/8 text-cyan",
};

const mockEvents: AuditEvent[] = [
  { action: "TRANSFER_EXECUTED", timestamp: "2026-03-22T09:25:29Z", details: { schedule_id: "0.0.8326973" } },
  { action: "TRANSFER_APPROVED", timestamp: "2026-03-22T09:25:26Z", details: { signer: "compliance", schedule_id: "0.0.8326973" } },
  { action: "TRANSFER_INITIATED", timestamp: "2026-03-22T09:24:59Z", details: { signer: "cfo", amount_hbar: "0.50", from: "0.0.8326935", to: "0.0.8326295", schedule_id: "0.0.8326973" } },
  { action: "KEY_ROTATED", timestamp: "2026-03-22T09:21:58Z", details: { role: "CFO", old_key_id: "50cd6462", new_key_id: "63d4e05a" } },
  { action: "TRANSFER_EXECUTED", timestamp: "2026-03-22T09:21:55Z", details: { schedule_id: "0.0.8326958" } },
  { action: "TRANSFER_APPROVED", timestamp: "2026-03-22T09:21:53Z", details: { signer: "cto", schedule_id: "0.0.8326958" } },
  { action: "TRANSFER_INITIATED", timestamp: "2026-03-22T09:21:50Z", details: { signer: "cfo", amount_hbar: "1.00", from: "0.0.8326935", to: "0.0.8326295", schedule_id: "0.0.8326958" } },
  { action: "ACCOUNT_CREATED", timestamp: "2026-03-22T09:22:02Z", details: { account_id: "0.0.8326935", threshold: "2-of-3" } },
  { action: "KEY_CREATED", timestamp: "2026-03-22T09:21:58Z", details: { role: "Compliance", key_id: "82305622-ffab-48db-923f-ccb8fcbbe946" } },
  { action: "KEY_CREATED", timestamp: "2026-03-22T09:21:53Z", details: { role: "CTO", key_id: "93420d9e-4229-4ffe-8bec-f4c2df547411" } },
  { action: "KEY_CREATED", timestamp: "2026-03-22T09:21:50Z", details: { role: "CFO", key_id: "50cd6462-b636-4b34-8cb1-55aa228ae3b6" } },
];

const topicId = "0.0.8326938";

export default function AuditLog() {
  const [filter, setFilter] = useState<string>("all");

  const filtered = useMemo(
    () => (filter === "all" ? mockEvents : mockEvents.filter((e) => e.action === filter)),
    [filter]
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease }}
      >
        <h1 className="text-2xl font-bold tracking-tight text-t1">
          Audit Log
        </h1>
        <p className="text-sm text-t3">
          Immutable event trail on Hedera Consensus Service
        </p>
      </motion.div>

      {/* Filter pills */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.04 }}
        className="-mx-6 overflow-x-auto px-6 sm:mx-0 sm:px-0"
      >
        <div className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap">
          <button
            onClick={() => setFilter("all")}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
              filter === "all"
                ? "bg-t1 text-base"
                : "bg-raised text-t3 hover:text-t2"
            }`}
          >
            All
          </button>
          {eventTypes.map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
                filter === type
                  ? "bg-t1 text-base"
                  : "bg-raised text-t3 hover:text-t2"
              }`}
            >
              {type.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Event list */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.08 }}
        className="overflow-hidden rounded-xl border border-edge bg-panel"
      >
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-t3">
            No events match this filter
          </div>
        ) : (
          <div className="divide-y divide-edge">
            {filtered.map((event, i) => {
              const Icon = eventIcons[event.action] || ShieldCheck;
              const accent = eventAccent[event.action] || "text-t2";
              const badge = badgeBg[event.action] || "border-edge bg-raised text-t2";
              return (
                <motion.div
                  key={`${event.timestamp}-${i}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15, ease, delay: i * 0.03 }}
                  className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-raised/40"
                >
                  <div className={`mt-0.5 ${accent}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] ${badge}`}>
                        {event.action.replace(/_/g, " ")}
                      </span>
                      <span className="font-mono text-[11px] text-t3">
                        {new Date(event.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      {Object.entries(event.details).map(([k, v]) => (
                        <div key={k} className="flex items-center gap-1">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-t3">
                            {k}:
                          </span>
                          <span className="font-mono text-xs text-t2">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* On-chain verification */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.12 }}
        className="rounded-xl border border-edge bg-panel p-5"
      >
        <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
          Verify On-Chain
        </h3>
        <p className="mb-4 text-sm text-t3">
          All events are immutably stored on Hedera Consensus Service.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={`https://hashscan.io/testnet/topic/${topicId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-md border border-edge bg-raised px-3.5 py-2 text-sm font-medium text-t2 transition-all duration-150 hover:border-edge-lit hover:text-t1"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            HashScan Explorer
          </a>
          <a
            href={`https://testnet.mirrornode.hedera.com/api/v1/topics/${topicId}/messages`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-md border border-edge bg-raised px-3.5 py-2 text-sm font-medium text-t2 transition-all duration-150 hover:border-edge-lit hover:text-t1"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mirror Node API
          </a>
        </div>
      </motion.div>
    </div>
  );
}
