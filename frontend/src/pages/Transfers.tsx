import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, Clock, ArrowRight } from "lucide-react";
import { SendIcon } from "@/components/animated-icons";
import type { PendingTransfer, HistoryTransfer } from "../lib/types";

const roles = ["cfo", "cto", "compliance"] as const;
const ease = [0.23, 1, 0.32, 1] as const;

function roleLabel(r: string) {
  return r === "cto" ? "CTO" : r === "cfo" ? "CFO" : "Compliance";
}

const mockPending: PendingTransfer[] = [
  {
    schedule_id: "0.0.8327001",
    amount: "50.00",
    to: "0.0.8326295",
    initiator: "cfo",
    signers: ["cfo"],
    created_at: new Date(Date.now() - 5 * 60000).toISOString(),
  },
];

const mockHistory: HistoryTransfer[] = [
  { schedule_id: "0.0.8326973", amount: "0.50", to: "0.0.8326295", status: "executed", signers: ["cfo", "compliance"], executed_at: "2026-03-22T09:25:29Z" },
  { schedule_id: "0.0.8326958", amount: "1.00", to: "0.0.8326295", status: "executed", signers: ["cfo", "cto"], executed_at: "2026-03-22T09:25:26Z" },
];

export default function Transfers() {
  const [pending, setPending] = useState<PendingTransfer[]>(mockPending);
  const [history] = useState<HistoryTransfer[]>(mockHistory);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  const [signer, setSigner] = useState("cfo");

  useEffect(() => {
    if (!showModal) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setShowModal(false); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [showModal]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await new Promise((r) => setTimeout(r, 800));
    const newId = `0.0.${8327000 + Math.floor(Math.random() * 1000)}`;
    setPending((p) => [
      { schedule_id: newId, amount: parseFloat(amount).toFixed(2), to, initiator: signer, signers: [signer], created_at: new Date().toISOString() },
      ...p,
    ]);
    setToast({ type: "ok", msg: `Scheduled ${newId}` });
    setShowModal(false);
    setAmount("");
    setTo("");
    setSubmitting(false);
  };

  const handleApprove = async (sid: string, role: string) => {
    setApproving(sid);
    await new Promise((r) => setTimeout(r, 800));
    setPending((p) =>
      p.map((tx) =>
        tx.schedule_id === sid ? { ...tx, signers: [...(tx.signers || []), role] } : tx
      )
    );
    const tx = pending.find((t) => t.schedule_id === sid);
    const n = (tx?.signers?.length || 0) + 1;
    setToast({
      type: "ok",
      msg: n >= 2 ? "Threshold met — transaction executed" : "Signature added",
    });
    setApproving(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-t1">
            Transfers
          </h1>
          <p className="text-sm text-t3">
            Initiate and approve multi-sig HBAR transfers
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 rounded-lg bg-em px-4 py-2.5 text-sm font-semibold text-base transition-transform duration-150 active:scale-[0.97]"
        >
          <div className="size-5">
            <SendIcon />
          </div>
          New Transfer
        </button>
      </motion.div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15, ease }}
            className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
              toast.type === "ok"
                ? "border-em/20 bg-em-dim text-em"
                : "border-danger/20 bg-danger/5 text-danger"
            }`}
          >
            <span>{toast.msg}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="p-1">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pending */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.04 }}
      >
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
            Pending Approvals
          </h2>
          {pending.length > 0 && (
            <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded bg-warn/15 px-1 text-[10px] font-bold text-warn">
              {pending.length}
            </span>
          )}
        </div>

        {pending.length === 0 ? (
          <div className="rounded-xl border border-edge bg-panel py-10 text-center text-sm text-t3">
            No pending transfers
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map((tx, i) => (
              <motion.div
                key={tx.schedule_id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease, delay: 0.06 + i * 0.04 }}
                className="rounded-xl border border-edge bg-panel p-5"
              >
                {/* Amount & recipient */}
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-bold tabular-nums text-t1">
                      {tx.amount}
                    </span>
                    <span className="text-sm font-medium text-t3">HBAR</span>
                    <ArrowRight className="h-3.5 w-3.5 text-t3" />
                    <span className="font-mono text-sm text-t2">{tx.to}</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded border border-warn/20 bg-warn/5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-warn">
                    <Clock className="h-3 w-3" />
                    Pending
                  </div>
                </div>

                {/* Signer chips */}
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  {roles.map((role) => {
                    const signed = tx.signers?.includes(role);
                    return (
                      <div
                        key={role}
                        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] ${
                          signed
                            ? "border-em/25 bg-em-dim text-em"
                            : "border-edge bg-raised text-t3"
                        }`}
                      >
                        {signed && <Check className="h-3 w-3" />}
                        {roleLabel(role)}
                      </div>
                    );
                  })}
                </div>

                {/* Progress */}
                <div className="mb-4 h-1 overflow-hidden rounded-full bg-raised">
                  <motion.div
                    className="h-full rounded-full bg-em"
                    initial={{ width: 0 }}
                    animate={{ width: `${((tx.signers?.length || 0) / 2) * 100}%` }}
                    transition={{ duration: 0.4, ease }}
                  />
                </div>

                {/* Approve */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-t3">Approve as:</span>
                  {roles
                    .filter((r) => !tx.signers?.includes(r))
                    .map((role) => (
                      <button
                        key={role}
                        disabled={approving === tx.schedule_id}
                        onClick={() => handleApprove(tx.schedule_id, role)}
                        className="rounded-md border border-edge bg-raised px-3 py-1.5 text-[11px] font-semibold uppercase text-t1 transition-all duration-150 hover:border-em/30 hover:bg-em-dim hover:text-em active:scale-[0.97] disabled:opacity-40"
                      >
                        {approving === tx.schedule_id ? "..." : roleLabel(role)}
                      </button>
                    ))}
                </div>

                <p className="mt-3 font-mono text-[10px] text-t3">
                  Schedule {tx.schedule_id} &middot; Initiated by {roleLabel(tx.initiator)}
                </p>
              </motion.div>
            ))}
          </div>
        )}
      </motion.section>

      {/* History */}
      <motion.section
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.08 }}
      >
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
          History
        </h2>
        <div className="overflow-hidden rounded-xl border border-edge bg-panel">
          {history.length === 0 ? (
            <div className="py-10 text-center text-sm text-t3">
              No completed transfers yet
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-sm">
                <thead>
                  <tr className="border-b border-edge text-left">
                    {["Amount", "Recipient", "Status", "Signers"].map((h) => (
                      <th
                        key={h}
                        className="px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-t3"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge">
                  {history.map((tx) => (
                    <tr key={tx.schedule_id} className="transition-colors hover:bg-raised/50">
                      <td className="px-5 py-3 font-semibold tabular-nums text-t1">
                        {tx.amount} HBAR
                      </td>
                      <td className="px-5 py-3 font-mono text-t2">{tx.to}</td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          tx.status === "executed"
                            ? "border-em/20 bg-em-dim text-em"
                            : "border-danger/20 bg-danger/5 text-danger"
                        }`}>
                          {tx.status === "executed" && <Check className="h-3 w-3" />}
                          {tx.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-t2">
                        {tx.signers?.map(roleLabel).join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </motion.section>

      {/* ── New Transfer Modal ────────────────────────────── */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
            onClick={() => setShowModal(false)}
            role="dialog"
            aria-modal="true"
            aria-label="New Transfer"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2, ease }}
              className="w-full max-w-md rounded-xl border border-edge bg-panel p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-lg font-bold text-t1">New Transfer</h3>
                <button
                  onClick={() => setShowModal(false)}
                  aria-label="Close"
                  className="rounded-md p-1.5 text-t3 transition-colors hover:bg-raised hover:text-t1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="amt" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-t3">
                    Amount (HBAR)
                  </label>
                  <input
                    id="amt"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-edge bg-raised px-3.5 py-2.5 text-sm text-t1 outline-none transition-colors focus:border-em/40"
                  />
                </div>
                <div>
                  <label htmlFor="to" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-t3">
                    Recipient
                  </label>
                  <input
                    id="to"
                    type="text"
                    required
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    placeholder="0.0.12345"
                    className="w-full rounded-lg border border-edge bg-raised px-3.5 py-2.5 font-mono text-sm text-t1 outline-none transition-colors focus:border-em/40"
                  />
                </div>
                <div>
                  <label htmlFor="sig" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.14em] text-t3">
                    Sign As
                  </label>
                  <select
                    id="sig"
                    value={signer}
                    onChange={(e) => setSigner(e.target.value)}
                    className="w-full rounded-lg border border-edge bg-raised px-3.5 py-2.5 text-sm uppercase text-t1 outline-none transition-colors focus:border-em/40"
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>{roleLabel(r)}</option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 rounded-lg border border-edge bg-raised px-4 py-2.5 text-sm font-medium text-t2 transition-colors hover:text-t1 active:scale-[0.97]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-lg bg-em px-4 py-2.5 text-sm font-semibold text-base transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
                  >
                    {submitting ? "Submitting..." : "Submit"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
