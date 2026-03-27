import { useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleDot,
  KeyRound,
  Plus,
  RotateCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { BellIcon, DollerIcon, LockSourceButton } from "@/components/animated-icons";
import type { AuditEvent, KeyInfo, VaultStatus } from "../lib/types";

/* ── Helpers ──────────────────────────────────────────────── */

const ease = [0.23, 1, 0.32, 1] as const;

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

function roleLabel(r: string) {
  return r === "cto" ? "CTO" : r === "cfo" ? "CFO" : "Compliance";
}

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function describeEvent(e: AuditEvent): string {
  const d = e.details;
  switch (e.action) {
    case "TRANSFER_INITIATED":
      return `${d.signer?.toUpperCase()} initiated ${d.amount_hbar} HBAR → ${d.to}`;
    case "TRANSFER_APPROVED":
      return `${d.signer?.toUpperCase()} approved schedule ${d.schedule_id}`;
    case "TRANSFER_EXECUTED":
      return `Transfer ${d.schedule_id} executed`;
    case "KEY_CREATED":
      return `${d.role} signing key created`;
    case "KEY_ROTATED":
      return `${d.role?.toUpperCase()} key rotated`;
    case "ACCOUNT_CREATED":
      return `Vault ${d.account_id} created (${d.threshold})`;
    default:
      return e.action;
  }
}

/* ── Chart data ───────────────────────────────────────────── */

const balanceHistory = [
  { time: "09:00", balance: 10.0 },
  { time: "09:05", balance: 10.0 },
  { time: "09:10", balance: 9.5 },
  { time: "09:15", balance: 9.5 },
  { time: "09:20", balance: 9.0 },
  { time: "09:22", balance: 8.5 },
  { time: "09:25", balance: 8.5 },
  { time: "09:30", balance: 8.5 },
  { time: "Now", balance: 8.5 },
];

const sigActivity = [
  { hour: "06", cfo: 0, cto: 0, compliance: 0 },
  { hour: "07", cfo: 1, cto: 0, compliance: 0 },
  { hour: "08", cfo: 0, cto: 1, compliance: 0 },
  { hour: "09", cfo: 3, cto: 2, compliance: 2 },
  { hour: "10", cfo: 1, cto: 0, compliance: 1 },
  { hour: "11", cfo: 0, cto: 1, compliance: 0 },
  { hour: "12", cfo: 1, cto: 1, compliance: 1 },
];

/* ── Mock data ────────────────────────────────────────────── */

const status: VaultStatus = {
  balance: "8.50",
  pending_count: 1,
  active_keys: 3,
  vault_account: "0.0.8326935",
  network: "testnet",
};

const keys: KeyInfo[] = [
  { role: "cfo", key_id: "63d4e05a-0457-4eed-b119-444b5ac3a6b1", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:00Z", public_key: "03d5192fa37c72d07c2e2e4a685e6dc5b9d7620e49819573c399eb663ef66451cc" },
  { role: "cto", key_id: "93420d9e-4229-4ffe-8bec-f4c2df547411", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:03Z", public_key: "0314b76b6f832a852137ef4d0ce1c0939dd557921f96f418bbe48447ce8d559bb9" },
  { role: "compliance", key_id: "82305622-ffab-48db-923f-ccb8fcbbe946", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:06Z", public_key: "03d0e6830abe269dee4645a8ed74899a872c61d9c030e94a3ad7ac2998fa6f4214" },
];

const events: AuditEvent[] = [
  { action: "TRANSFER_EXECUTED", timestamp: new Date(Date.now() - 2 * 60000).toISOString(), details: { schedule_id: "0.0.8326973" } },
  { action: "TRANSFER_APPROVED", timestamp: new Date(Date.now() - 3 * 60000).toISOString(), details: { signer: "compliance", schedule_id: "0.0.8326973" } },
  { action: "TRANSFER_INITIATED", timestamp: new Date(Date.now() - 5 * 60000).toISOString(), details: { signer: "cfo", amount_hbar: "0.50", to: "0.0.8326295", schedule_id: "0.0.8326973" } },
  { action: "KEY_ROTATED", timestamp: new Date(Date.now() - 10 * 60000).toISOString(), details: { role: "cfo", old_key_id: "50cd6462", new_key_id: "63d4e05a" } },
  { action: "TRANSFER_EXECUTED", timestamp: new Date(Date.now() - 15 * 60000).toISOString(), details: { schedule_id: "0.0.8326958" } },
  { action: "TRANSFER_APPROVED", timestamp: new Date(Date.now() - 16 * 60000).toISOString(), details: { signer: "cto", schedule_id: "0.0.8326958" } },
  { action: "ACCOUNT_CREATED", timestamp: new Date(Date.now() - 30 * 60000).toISOString(), details: { account_id: "0.0.8326935", threshold: "2-of-3" } },
  { action: "KEY_CREATED", timestamp: new Date(Date.now() - 31 * 60000).toISOString(), details: { role: "CFO", key_id: "50cd6462-b636-4b34-8cb1-55aa228ae3b6" } },
];

/* ── Custom tooltip ───────────────────────────────────────── */

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; name: string; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-edge bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-t2">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-t1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="font-semibold tabular-nums">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ── Component ────────────────────────────────────────────── */

export default function Dashboard() {
  const [_status] = useState(status);
  const s = _status;

  return (
    <div className="space-y-8">
      {/* ── Header ────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-t1">
              Vault Control
            </h1>
            <p className="text-sm text-t3">
              Multi-signature treasury operations console
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded border border-edge bg-panel px-2.5 py-1 font-mono text-xs text-t2">
              {s.vault_account}
            </span>
            <span className="rounded border border-em-dim bg-em-dim px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-em">
              {s.network}
            </span>
            <div className="size-8 text-t2">
              <BellIcon />
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Hero: Balance + Chart ─────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.04 }}
        className="rounded-xl border border-edge bg-panel"
      >
        <div className="flex flex-col gap-6 p-6 lg:flex-row lg:items-start lg:justify-between">
          {/* Left: balance */}
          <div className="flex items-end gap-4">
            <div className="size-12 text-em">
              <DollerIcon />
            </div>
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
                Vault Balance
              </p>
              <div className="flex items-baseline gap-3">
                <span className="text-5xl font-bold tabular-nums tracking-tight text-t1 sm:text-6xl">
                  {s.balance}
                </span>
                <span className="text-lg font-medium text-t3">HBAR</span>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-em">
                <TrendingUp className="h-3 w-3" />
                <span className="font-medium">Stable</span>
                <span className="text-t3">last 30 min</span>
              </div>
            </div>
          </div>

          {/* Right: metrics */}
          <div className="flex gap-4">
            {[
              { label: "Pending", value: s.pending_count, accent: s.pending_count > 0 },
              { label: "Active Keys", value: `${s.active_keys} / 3` },
              { label: "Threshold", value: "2-of-3" },
            ].map((m, i) => (
              <div
                key={m.label}
                className={`min-w-[110px] rounded-lg border px-4 py-3 ${
                  i === 0 && m.accent
                    ? "border-warn/20 bg-warn/5"
                    : "border-edge bg-raised"
                }`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-t3">
                  {m.label}
                </p>
                <p className={`mt-1 text-xl font-bold tabular-nums ${
                  i === 0 && m.accent ? "text-warn" : "text-t1"
                }`}>
                  {m.value}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Balance chart */}
        <div className="border-t border-edge px-2 pb-2 pt-4">
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={balanceHistory} margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1e1e24" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fill: "#5c5c6e", fontSize: 10, fontFamily: "Space Grotesk" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[7, 11]}
                tick={{ fill: "#5c5c6e", fontSize: 10, fontFamily: "Space Grotesk" }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: "#2a2a32" }} />
              <Area
                type="monotone"
                dataKey="balance"
                name="HBAR"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#balGrad)"
                dot={false}
                activeDot={{ r: 4, fill: "#10b981", stroke: "#0c0c0f", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* ── Signer Activity Bar Chart ─────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.08 }}
        className="rounded-xl border border-edge bg-panel"
      >
        <div className="flex items-center justify-between border-b border-edge px-5 py-4">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
              Signer Activity
            </h2>
            <p className="mt-0.5 text-xs text-t3">Signatures per signer by hour</p>
          </div>
          <div className="flex items-center gap-4 text-[10px] font-medium text-t3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-blue" /> CFO
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-purple" /> CTO
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-orange" /> Compliance
            </span>
          </div>
        </div>
        <div className="px-2 pb-2 pt-4">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={sigActivity} margin={{ top: 4, right: 20, left: 0, bottom: 0 }} barGap={2}>
              <CartesianGrid stroke="#1e1e24" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="hour"
                tick={{ fill: "#5c5c6e", fontSize: 10, fontFamily: "Space Grotesk" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}:00`}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#5c5c6e", fontSize: 10, fontFamily: "Space Grotesk" }}
                axisLine={false}
                tickLine={false}
                width={24}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
              <Bar dataKey="cfo" name="CFO" fill="#3b82f6" radius={[3, 3, 0, 0]} maxBarSize={28} />
              <Bar dataKey="cto" name="CTO" fill="#a78bfa" radius={[3, 3, 0, 0]} maxBarSize={28} />
              <Bar dataKey="compliance" name="Compliance" fill="#f97316" radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* ── Two-column: Keys + Activity ───────────────────── */}
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        {/* Signing Keys */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease, delay: 0.12 }}
          className="rounded-xl border border-edge bg-panel"
        >
          <div className="flex items-center justify-between border-b border-edge px-5 py-4">
            <div className="flex items-center gap-2">
              <div className="size-6 text-t2">
                <LockSourceButton />
              </div>
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
                Signing Quorum
              </h2>
            </div>
            <span className="text-xs font-medium text-t3">
              {keys.filter((k) => k.state === "Enabled").length}/{keys.length} enabled
            </span>
          </div>

          <div className="divide-y divide-edge">
            {keys.map((key, i) => (
              <motion.div
                key={key.role}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease, delay: 0.16 + i * 0.04 }}
                className="flex items-center justify-between px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-t2">
                    <KeyRound className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-t1">
                      {roleLabel(key.role)}
                    </p>
                    <p className="font-mono text-[11px] text-t3">
                      {key.key_id.slice(0, 8)}...{key.key_id.slice(-4)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-t3">
                    {key.spec.replace("ECC_SECG_", "")}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-em">
                    <CircleDot className="h-3 w-3" />
                    {key.state}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Recent Activity */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease, delay: 0.16 }}
          className="rounded-xl border border-edge bg-panel"
        >
          <div className="border-b border-edge px-5 py-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
              Recent Activity
            </h2>
          </div>

          <div className="divide-y divide-edge">
            {events.slice(0, 7).map((event, i) => {
              const Icon = eventIcons[event.action] || ShieldCheck;
              const accent = eventAccent[event.action] || "text-t2";
              return (
                <motion.div
                  key={`${event.timestamp}-${i}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, ease, delay: 0.2 + i * 0.04 }}
                  className="flex items-start gap-3 px-5 py-3"
                >
                  <div className={`mt-0.5 ${accent}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-t1">{describeEvent(event)}</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-t3">
                        {event.action.replaceAll("_", " ")}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-t3">
                    {timeAgo(event.timestamp)}
                  </span>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
