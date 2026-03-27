import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeftRight,
  KeyRound,
  LayoutDashboard,
  ScrollText,
  Shield,
  CircleDot,
} from "lucide-react";
import { ThemeToggle } from "./theme-toggle";

const ease = [0.23, 1, 0.32, 1] as const;

const nav = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard", desc: "Overview & charts" },
  { to: "/transfers", icon: ArrowLeftRight, label: "Transfers", desc: "Send & approve" },
  { to: "/keys", icon: KeyRound, label: "Keys", desc: "KMS management" },
  { to: "/audit", icon: ScrollText, label: "Audit", desc: "Event trail" },
];

function isActive(to: string, pathname: string) {
  return to === "/" ? pathname === "/" : pathname.startsWith(to);
}

export default function Layout() {
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-base font-sans">
      {/* ── Sidebar: collapsed rail + expand on hover ────── */}
      <motion.aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        initial={false}
        animate={{ width: expanded ? 220 : 56 }}
        transition={{ duration: 0.25, ease }}
        className="relative z-20 flex shrink-0 flex-col justify-between border-r border-edge bg-surface py-4 overflow-hidden"
      >
        {/* Top: logo + nav */}
        <div className="flex flex-col gap-6">
          {/* Logo */}
          <div className="flex items-center gap-3 px-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-em text-base shadow-[0_0_20px_rgba(16,185,129,0.2)]">
              <Shield className="h-4 w-4" strokeWidth={2.5} />
            </div>
            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.15, ease }}
                  className="overflow-hidden whitespace-nowrap"
                >
                  <p className="text-sm font-bold tracking-tight text-t1">Vault</p>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-t3">Treasury</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Separator */}
          <div className="mx-3 h-px bg-edge" />

          {/* Nav items */}
          <nav aria-label="Main" className="flex flex-col gap-1 px-2">
            {nav.map((item) => {
              const active = isActive(item.to, pathname);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className="group relative flex items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors duration-150"
                >
                  {/* Active bg */}
                  {active && (
                    <motion.div
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-lg bg-em/10 ring-1 ring-inset ring-em/15"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}

                  {/* Icon */}
                  <div className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                    active ? "text-em" : "text-t3 group-hover:text-t2"
                  }`}>
                    <item.icon className="h-[17px] w-[17px]" strokeWidth={active ? 2.2 : 1.7} />
                  </div>

                  {/* Label — only when expanded */}
                  <AnimatePresence>
                    {expanded && (
                      <motion.div
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -6 }}
                        transition={{ duration: 0.15, ease }}
                        className="relative z-10 min-w-0 overflow-hidden whitespace-nowrap"
                      >
                        <p className={`text-[13px] font-semibold ${active ? "text-em" : "text-t1"}`}>
                          {item.label}
                        </p>
                        <p className="text-[10px] text-t3">{item.desc}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom: network status */}
        <div className="flex flex-col gap-3 px-2">
          <div className="mx-1 h-px bg-edge" />
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-em opacity-40" />
                <span className="inline-flex h-2 w-2 rounded-full bg-em" />
              </span>
            </div>
            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -4 }}
                  transition={{ duration: 0.15, ease }}
                  className="overflow-hidden whitespace-nowrap"
                >
                  <p className="text-[11px] font-semibold text-t1">Hedera Testnet</p>
                  <p className="flex items-center gap-1 text-[10px] text-t3">
                    <CircleDot className="h-2.5 w-2.5 text-em" />
                    Connected
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Vault ID — only expanded */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease }}
                className="overflow-hidden px-2"
              >
                <div className="rounded-lg border border-edge bg-raised px-3 py-2">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-t3">Vault Account</p>
                  <p className="mt-0.5 font-mono text-[11px] text-t2">0.0.8326935</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.aside>

      {/* ── Main ──────────────────────────────────────────── */}
      <main className="relative flex-1 overflow-y-auto">
        {/* Persistent top-right toggle */}
        <div className="sticky top-0 z-10 flex justify-end px-6 pt-5 sm:px-10">
          <ThemeToggle size="md" />
        </div>
        <div className="mx-auto max-w-[1200px] px-6 pb-6 sm:px-10 sm:pb-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
