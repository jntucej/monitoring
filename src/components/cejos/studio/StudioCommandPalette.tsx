// src/components/cejos/studio/StudioCommandPalette.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — Studio command palette (Cmd/Ctrl+K).
//
// A keyboard-driven jump palette scoped to the CEJ Studio surfaces. Features:
//   · Cmd/Ctrl+K toggles, Escape closes, ↑/↓ move, Enter navigates.
//   · role="dialog" + focus trap + aria-modal for accessibility.
//   · Permission-aware: every destination declares the roles that may open it;
//     a result is only offered when the current role is permitted.
//   · Deep links: each destination carries an optional `view` query param so
//     the workspace can deep-link to a specific panel (wired into
//     ControlStudio / ArchitectureExplorer via ?view=).
//   · Recent destinations persisted to localStorage (bounded, deduped).
//
// No new backend: this is pure client-side navigation over existing routes.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Clock, CornerDownLeft, X } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";

interface StudioDestination {
  label: string;
  href: string;
  /** Roles permitted to open this destination. Empty = any authenticated. */
  roles: string[];
  keywords?: string;
}

const BASE = "/sysadmin/cejos/studio";

const DESTINATIONS: StudioDestination[] = [
  { label: "Studio Overview", href: BASE, roles: ["sysadmin", "admin"], keywords: "home dashboard" },
  { label: "Brainstorm Canvas", href: `${BASE}/brainstorm`, roles: ["sysadmin", "admin"], keywords: "board nodes canvas" },
  { label: "Architecture Explorer", href: `${BASE}/architecture`, roles: ["sysadmin", "admin"], keywords: "topology planes manifests" },
  { label: "Knowledge Graph", href: `${BASE}/knowledge-graph`, roles: ["sysadmin", "admin"], keywords: "memory gaps confirmed" },
  { label: "Control Studio", href: `${BASE}/control-studio`, roles: ["sysadmin", "admin"], keywords: "topology mesh policy waves" },
  { label: "Control Studio · Agent Mesh", href: `${BASE}/control-studio?view=agent`, roles: ["sysadmin", "admin"], keywords: "agents mesh manifests" },
  { label: "Control Studio · Policy & CI/CD", href: `${BASE}/control-studio?view=policy`, roles: ["sysadmin", "admin"], keywords: "policy verification ci" },
  { label: "Control Studio · Wave Orchestrator", href: `${BASE}/control-studio?view=waves`, roles: ["sysadmin", "admin"], keywords: "waves orchestrator autopilot" },
  { label: "Reliability Center", href: `${BASE}/reliability`, roles: ["sysadmin"], keywords: "health reliability outbox circuit backup" },
  { label: "Activity Timeline", href: `${BASE}/activity`, roles: ["sysadmin", "admin"], keywords: "audit timeline events" },
  { label: "Missions", href: "/sysadmin/cejos/missions", roles: ["sysadmin", "admin"], keywords: "autopilot missions" },
  { label: "Agents", href: "/sysadmin/cejos/agents", roles: ["sysadmin", "admin"], keywords: "agents registry" },
  { label: "Memory", href: "/sysadmin/cejos/memory", roles: ["sysadmin", "admin"], keywords: "memory knowledge" },
  { label: "Approvals", href: "/sysadmin/cejos/approvals", roles: ["sysadmin", "admin"], keywords: "approvals quorum" },
];

const RECENT_KEY = "studio_cmd_recent_v1";
const MAX_RECENT = 5;

export function StudioCommandPalette() {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  // Lazy-init recents from localStorage so the first render already has them
  // (no setState-in-effect). SSR-safe: the guard only runs in the browser.
  const [recent, setRecent] = useState<Array<{ label: string; href: string }>>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      return raw ? (JSON.parse(raw) as Array<{ label: string; href: string }>) : [];
    } catch {
      return [];
    }
  });
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load recents is now lazy-initialised in useState above (no effect needed).

  // Global Cmd/Ctrl+K toggle + Escape close. Also listens for a custom
  // "studio-cmd-open" event so a nav trigger button can open the palette
  // without synthesising keyboard events.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery("");
        setActiveIndex(0);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenRequest = () => {
      setOpen(true);
      setQuery("");
      setActiveIndex(0);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("studio-cmd-open", onOpenRequest);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("studio-cmd-open", onOpenRequest);
    };
  }, []);

  // Focus the input when the palette opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // WCAG 2.2 AA — modal focus containment. While open, Tab / Shift+Tab cycle
  // within the dialog so focus never escapes to the page behind it.
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeEl = document.activeElement;
      if (e.shiftKey && (activeEl === first || !dialogRef.current.contains(activeEl))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const permitted = useMemo(() => {
    if (!role) return [];
    return DESTINATIONS.filter((d) => d.roles.length === 0 || d.roles.includes(role));
  }, [role]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return permitted;
    return permitted.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.href.toLowerCase().includes(q) ||
        (d.keywords ?? "").toLowerCase().includes(q)
    );
  }, [permitted, query]);

  // Effective active index, clamped to the current results at use time —
  // avoids a setState-in-effect sync when the result list shrinks.
  const effectiveIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  const go = useCallback(
    (dest: { label: string; href: string }) => {
      setOpen(false);
      setQuery("");
      router.push(dest.href);
      // Record the visit (bounded, deduped).
      setRecent((prev) => {
        const next = [
          { label: dest.label, href: dest.href },
          ...prev.filter((p) => p.href !== dest.href),
        ].slice(0, MAX_RECENT);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
          } catch {
            // storage full / unavailable — non-fatal
          }
        }
        return next;
      });
    },
    [router]
  );

  const onKeyDownList = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (results.length === 0 ? 0 : (i - 1 + results.length) % results.length));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const dest = results[effectiveIndex];
        if (dest) go(dest);
      }
    },
    [results, effectiveIndex, go]
  );

  // Scroll the active item into view.
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-index="${effectiveIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [effectiveIndex, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-24 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Studio command palette"
        className="studio-surface w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
          <Search className="size-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDownList}
            placeholder="Jump to a Studio surface…"
            aria-label="Search Studio destinations"
            className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-slate-400 transition hover:text-slate-700"
            aria-label="Close command palette"
          >
            <X className="size-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-80 space-y-3 overflow-y-auto p-2">
          {!query && recent.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 font-mono text-[9px] uppercase tracking-wider text-slate-400">Recent</p>
              {recent.map((item) => (
                <button
                  key={`recent-${item.href}`}
                  type="button"
                  onClick={() => go(item)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <Clock className="size-3.5 text-slate-400" />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{item.href}</span>
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <p className="px-2 font-mono text-[9px] uppercase tracking-wider text-slate-400">
              Destinations ({results.length})
            </p>
            {results.length === 0 ? (
              <p className="px-2.5 py-3 text-xs text-slate-400">No matching destinations.</p>
            ) : (
              results.map((dest, i) => (
                <button
                  key={dest.href}
                  type="button"
                  data-index={i}
                  onClick={() => go(dest)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
                    i === effectiveIndex ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{dest.label}</span>
                  <span className={`inline-flex items-center gap-1 font-mono text-[10px] ${i === effectiveIndex ? "text-slate-300" : "text-slate-400"}`}>
                    <span>{dest.href}</span>
                    {i === effectiveIndex && <CornerDownLeft className="size-3" />}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-slate-100 px-3 py-2 font-mono text-[9px] text-slate-400">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
}

export default StudioCommandPalette;
