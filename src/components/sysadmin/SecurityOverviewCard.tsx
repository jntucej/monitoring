"use client";

/**
 * SecurityOverviewCard — security & incidents summary for the /sysadmin
 * command center. Reads the Sentinel incidents queue via
 * GET /api/sysadmin/sentinel/incidents and aggregates by severity/status.
 *
 * No mock data: when the queue is empty or the endpoint is unreachable the
 * card says so explicitly.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, Loader2, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

interface Incident {
  id: string;
  severity: string;
  status: string;
  title: string;
  first_seen_at?: string;
}

interface SentinelResponse {
  incidents?: Incident[];
  total?: number;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { credentials: "include" });
    const body = await res.json().catch(() => null);
    if (!res.ok) return null;
    return (body?.data ?? body) as T;
  } catch {
    return null;
  }
}

const SEVERITY_ORDER: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFO: 4 };

const SEVERITY_COLOR: Record<string, string> = {
  CRITICAL: "bg-red-100 text-red-700",
  HIGH: "bg-orange-100 text-orange-700",
  MEDIUM: "bg-amber-100 text-amber-700",
  LOW: "bg-blue-100 text-blue-700",
  INFO: "bg-gray-100 text-gray-700",
};

export function SecurityOverviewCard() {
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const data = await fetchJson<SentinelResponse>("/api/sysadmin/sentinel/incidents");
    setIncidents(data?.incidents ?? null);
    if (!data) setError("Could not reach sentinel endpoint");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  const open = (incidents ?? []).filter((i) => !["RESOLVED", "CLOSED", "MITIGATED"].includes(i.status));
  const critical = open.filter((i) => i.severity === "CRITICAL").length;
  const high = open.filter((i) => i.severity === "HIGH").length;

  const sorted = [...(incidents ?? [])].sort(
    (a, b) =>
      (SEVERITY_ORDER[a.severity] ?? 5) - (SEVERITY_ORDER[b.severity] ?? 5) ||
      new Date(b.first_seen_at ?? 0).getTime() - new Date(a.first_seen_at ?? 0).getTime(),
  );

  if (loading && !incidents) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <div className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin text-text-muted" />
          <p className="text-sm text-text-muted">Loading security incidents…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldAlert className="size-4 text-action-primary" />
          <h2 className="text-sm font-semibold text-text-primary">Security & Incidents</h2>
        </div>
        <button type="button" onClick={load} className="text-xs text-action-primary hover:underline">
          Refresh
        </button>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-border bg-bg-elevated p-2 text-center">
          <p className="text-lg font-bold text-red-600">{critical}</p>
          <p className="text-xs text-text-muted">Critical open</p>
        </div>
        <div className="rounded-lg border border-border bg-bg-elevated p-2 text-center">
          <p className="text-lg font-bold text-orange-600">{high}</p>
          <p className="text-xs text-text-muted">High open</p>
        </div>
        <div className="rounded-lg border border-border bg-bg-elevated p-2 text-center">
          <p className="text-lg font-bold text-text-primary">{open.length}</p>
          <p className="text-xs text-text-muted">Open total</p>
        </div>
      </div>

      {!error && open.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-600">
          <CheckCircle className="size-3.5" /> No open incidents
        </p>
      )}

      {sorted.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-text-secondary">Recent incidents</p>
          {sorted.slice(0, 5).map((inc) => (
            <div key={inc.id} className="flex items-center gap-2 text-xs">
              <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase", SEVERITY_COLOR[inc.severity] ?? "bg-gray-100")}>
                {inc.severity}
              </span>
              <span className="text-text-primary truncate flex-1">{inc.title}</span>
              <span className="text-text-muted">{inc.status}</span>
            </div>
          ))}
        </div>
      )}

      <Link href="/sysadmin/sentinel" className="inline-flex items-center gap-1 text-xs text-action-primary hover:underline">
        Sentinel console <ExternalLink className="size-3" />
      </Link>
    </div>
  );
}

// Small inline helper (keeps this file self-contained).
function CheckCircle({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.7-9.7a1 1 0 00-1.4-1.4L9 10.6 7.7 9.3a1 1 0 00-1.4 1.4l2 2a1 1 0 001.4 0l4-4z"
        clipRule="evenodd"
      />
    </svg>
  );
}
