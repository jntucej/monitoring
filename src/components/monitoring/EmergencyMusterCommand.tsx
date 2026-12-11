"use client";
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface ActiveMuster {
  id: string;
  scope_type: string;
  reason: string;
  total_present_snapshot: number;
  safe_count: number;
  needs_assistance_count: number;
  safe_now: number;
  needs_assist_now: number;
}

interface StartPayload {
  scope_type: "ALL_CAMPUS" | "BUILDING" | "HOSTEL_BLOCK";
  scope_ref?: string;
  reason: string;
}

/**
 * Emergency Muster Command.
 * - When no active muster: 1-click StepUpModal-style start form.
 * - When active: live Accounted/Total ring + SAFE / NEEDS_ASSISTANCE tally.
 */
export function EmergencyMusterCommand() {
  const [active, setActive] = useState<ActiveMuster | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/muster/active", { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      setActive(data?.active ?? null);
    } catch {
      /* keep stale */
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  const start = async (p: StartPayload) => {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/muster/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        setError(b?.error ?? "start failed");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "start failed");
    } finally {
      setStarting(false);
    }
  };

  const close = async () => {
    if (!active) return;
    setError(null);
    const res = await fetch(`/api/muster/${encodeURIComponent(active.id)}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ note: "muster closed from command UI" }),
    });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setError(b?.error ?? "close failed");
    }
    await load();
  };

  if (!active) {
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Start Muster / Lockdown</h3>
        <p className="text-xs text-text-muted">
          Snapshots every PRESENT person (including uncategorized) into a live
          roll. Allowed: principal, admin, supervisor.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget as HTMLFormElement);
            void start({
              scope_type: (fd.get("scope_type") as StartPayload["scope_type"]) ?? "ALL_CAMPUS",
              scope_ref: fd.get("scope_ref") ? String(fd.get("scope_ref")) : undefined,
              reason: String(fd.get("reason") ?? ""),
            });
          }}
          className="grid gap-2 sm:grid-cols-3"
        >
          <select name="scope_type" className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" aria-label="Scope">
            <option value="ALL_CAMPUS">All campus</option>
            <option value="BUILDING">Building</option>
            <option value="HOSTEL_BLOCK">Hostel block</option>
          </select>
          <input name="scope_ref" placeholder="Building / hostel id (optional)" className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" />
          <input name="reason" required placeholder="Reason (required)" className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" />
          <button type="submit" disabled={starting} className="rounded-md bg-action-primary px-3 py-1 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-3">
            {starting ? "Starting…" : "Start muster"}
          </button>
        </form>
        {error && <p className="text-xs text-action-danger">{error}</p>}
      </div>
    );
  }

  const total = active.total_present_snapshot;
  const accounted = Number(active.safe_now ?? 0) + Number(active.needs_assist_now ?? 0);
  const pct = total ? Math.round((accounted / total) * 100) : 0;
  const r = 40;
  const circ = 2 * Math.PI * r;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <svg width="100" height="100" viewBox="0 0 100 100" role="img" aria-label={`${accounted}/${total} accounted`}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
          <circle
            cx="50" cy="50" r={r} fill="none" stroke={pct >= 100 ? "#10b981" : "#f59e0b"} strokeWidth="8"
            strokeDasharray={`${(pct / 100) * circ} ${circ}`} transform="rotate(-90 50 50)"
          />
          <text x="50" y="54" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">
            {accounted}/{total}
          </text>
        </svg>
        <div className="text-sm">
          <div className="font-semibold">Muster active · {active.scope_type}</div>
          <div className="text-xs text-text-muted">{active.reason}</div>
          <div className="mt-1 text-xs">
            SAFE <span className="font-mono text-emerald-400">{active.safe_now}</span> ·
            Needs help <span className="font-mono text-rose-400">{active.needs_assist_now}</span>
          </div>
        </div>
        <button type="button" onClick={() => void close()} className="ml-auto rounded-md border border-rose-400 px-3 py-1 text-sm text-rose-400">
          All clear
        </button>
      </div>
      {error && <p className="text-xs text-action-danger">{error}</p>}
      <p className="text-xs text-text-muted">Polling every 15s. Field check-off lives on /supervisor/muster and /operator.</p>
    </div>
  );
}
