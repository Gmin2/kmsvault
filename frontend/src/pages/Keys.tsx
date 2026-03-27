import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound,
  RotateCw,
  CircleDot,
  X,
  ShieldCheck,
  Lock,
  FileText,
  RefreshCw,
} from "lucide-react";
import { CopyIcon, LockSourceButton } from "@/components/animated-icons";
import type { KeyInfo } from "../lib/types";

const ease = [0.23, 1, 0.32, 1] as const;

const roleAccents: Record<string, string> = {
  cfo: "text-blue",
  cto: "text-purple",
  compliance: "text-orange",
};

function roleLabel(r: string) {
  return r === "cto" ? "CTO" : r === "cfo" ? "CFO" : "Compliance";
}

const mockKeys: KeyInfo[] = [
  { role: "cfo", key_id: "63d4e05a-0457-4eed-b119-444b5ac3a6b1", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:00Z", public_key: "03d5192fa37c72d07c2e2e4a685e6dc5b9d7620e49819573c399eb663ef66451cc" },
  { role: "cto", key_id: "93420d9e-4229-4ffe-8bec-f4c2df547411", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:03Z", public_key: "0314b76b6f832a852137ef4d0ce1c0939dd557921f96f418bbe48447ce8d559bb9" },
  { role: "compliance", key_id: "82305622-ffab-48db-923f-ccb8fcbbe946", state: "Enabled", spec: "ECC_SECG_P256K1", created: "2026-03-22T09:20:06Z", public_key: "03d0e6830abe269dee4645a8ed74899a872c61d9c030e94a3ad7ac2998fa6f4214" },
];

export default function Keys() {
  const [keys, setKeys] = useState<KeyInfo[]>(mockKeys);
  const [rotating, setRotating] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmRotate) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setConfirmRotate(null); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [confirmRotate]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleRotate = async (role: string) => {
    setRotating(role);
    setConfirmRotate(null);
    await new Promise((r) => setTimeout(r, 1000));
    const newId = `${Math.random().toString(36).slice(2, 10)}-rotated`;
    setKeys((p) => p.map((k) => (k.role === role ? { ...k, key_id: newId } : k)));
    setToast(`${roleLabel(role)} key rotated → ${newId}`);
    setRotating(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease }}
      >
        <h1 className="text-2xl font-bold tracking-tight text-t1">
          Key Management
        </h1>
        <p className="text-sm text-t3">
          AWS KMS signing keys for vault operations
        </p>
      </motion.div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15, ease }}
            className="flex items-center justify-between rounded-lg border border-em/20 bg-em-dim px-4 py-2.5 text-sm text-em"
          >
            <span>{toast}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="p-1">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Key cards */}
      <div className="space-y-4">
        {keys.map((key, i) => {
          const accent = roleAccents[key.role] || "text-t2";
          return (
            <motion.div
              key={key.key_id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease, delay: 0.04 + i * 0.04 }}
              className="rounded-xl border border-edge bg-panel"
            >
              {/* Card header */}
              <div className="flex items-center justify-between border-b border-edge px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg bg-raised ${accent}`}>
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-t1">
                      {roleLabel(key.role)} Key
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <CircleDot className={`h-2.5 w-2.5 ${key.state === "Enabled" ? "text-em" : "text-danger"}`} />
                      <span className="text-[10px] font-medium text-t3">{key.state}</span>
                    </div>
                  </div>
                </div>
                <button
                  disabled={rotating === key.role}
                  onClick={() => setConfirmRotate(key.role)}
                  className="flex items-center gap-1.5 rounded-md border border-edge bg-raised px-3 py-1.5 text-[11px] font-semibold text-t2 transition-all duration-150 hover:border-edge-lit hover:text-t1 active:scale-[0.97] disabled:opacity-40"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${rotating === key.role ? "animate-spin" : ""}`} />
                  {rotating === key.role ? "Rotating..." : "Rotate"}
                </button>
              </div>

              {/* Key details */}
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-t3">
                    Key ID
                  </span>
                  <div className="mt-1 flex items-center gap-1.5">
                    <code className="rounded bg-raised px-2 py-1 font-mono text-xs text-t2">
                      {key.key_id}
                    </code>
                    <div className="size-6 text-t3 hover:text-t1">
                      <CopyIcon copyText={key.key_id} />
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-t3">
                    Spec
                  </span>
                  <p className="mt-1">
                    <code className="rounded bg-raised px-2 py-1 font-mono text-xs text-t2">
                      {key.spec}
                    </code>
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-t3">
                    Public Key
                  </span>
                  <div className="mt-1 flex items-center gap-1.5">
                    <code className="max-w-[480px] truncate rounded bg-raised px-2 py-1 font-mono text-xs text-t2">
                      {key.public_key}
                    </code>
                    <div className="size-6 shrink-0 text-t3 hover:text-t1">
                      <CopyIcon copyText={key.public_key} />
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Security Properties */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease, delay: 0.16 }}
        className="rounded-xl border border-edge bg-panel p-5"
      >
        <div className="mb-4 flex items-center gap-2">
          <div className="size-6 text-em">
            <LockSourceButton />
          </div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-t3">
            Security Properties
          </h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { icon: Lock, text: "Private keys never leave AWS KMS HSM" },
            { icon: ShieldCheck, text: "FIPS 140-2 Level 3 certified hardware" },
            { icon: FileText, text: "All signing operations logged to CloudTrail" },
            { icon: RefreshCw, text: "Key rotation with zero downtime" },
          ].map((item) => (
            <div key={item.text} className="flex items-start gap-2.5 rounded-lg border border-edge bg-raised px-4 py-3">
              <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-em" />
              <span className="text-xs leading-relaxed text-t2">{item.text}</span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Rotate Confirmation */}
      <AnimatePresence>
        {confirmRotate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
            onClick={() => setConfirmRotate(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Confirm rotation"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2, ease }}
              className="w-full max-w-sm rounded-xl border border-edge bg-panel p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="mb-2 text-lg font-bold text-t1">Rotate Key</h3>
              <p className="text-sm text-t2">
                Create a new KMS key for{" "}
                <span className="font-semibold uppercase text-t1">
                  {roleLabel(confirmRotate)}
                </span>{" "}
                and update the Hedera vault account.
              </p>
              <p className="mt-2 text-xs text-t3">
                Requires 2-of-3 existing signers. The old key will no longer be
                part of the threshold.
              </p>
              <div className="mt-5 flex gap-3">
                <button
                  onClick={() => setConfirmRotate(null)}
                  className="flex-1 rounded-lg border border-edge bg-raised px-4 py-2.5 text-sm font-medium text-t2 transition-colors hover:text-t1 active:scale-[0.97]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleRotate(confirmRotate)}
                  className="flex-1 rounded-lg bg-em px-4 py-2.5 text-sm font-semibold text-base transition-transform duration-150 active:scale-[0.97]"
                >
                  Rotate
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
