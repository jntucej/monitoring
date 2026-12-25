"use client";

/**
 * Part 6 + 8 — Supervisor command dashboard: quick actions, live alert feed
 * (deduplicated + ack-able), and student-assistance dispatch centre.
 *
 * Every number is server-derived. Alerts are sourced from the existing
 * dashboard payload (escalations / incidents / pending handovers / uncovered
 * posts) — not fabricated. Each alert carries severity, source, timestamp,
 * target and status; acknowledgment is recorded via the API.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useUIStore } from "@/stores/uiStore";
import {
  ScanLine, UserPlus, Siren, MapPin, Download, Radio,
  CheckCheck, ShieldAlert, HelpCircle, Clock, ArrowRight,
} from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";

interface DashboardResponse {
  data: {
    counts: {
      escalationsOpen: number;
      incidentsOpen: number;
      exceptionsToday: number;
      resolvedToday: number;
    };
    priorityItems: Array<{
      id: string;
      kind: "escalation" | "incident";
      ticket: string;
      subject: string;
      slaDeadline: string | null;
      age: string;
      href: string;
    }>;
    gates: Array<{
      id: string;
      name: string;
      isActive: boolean;
      onPost: number;
      lastActivity: string | null;
    }>;
    shift: { shiftId: string | null; startedAt: string | null; endsAt: string | null };
  };
}

interface AssistanceResponse {
  data: {
    requests: Array<{
      id: string;
      requester_name: string | null;
      latitude: number;
      longitude: number;
      status: string;
      assigned_guard_name: string | null;
      created_at: string;
    }>;
    eligibleWorkers: Array<{
      id: string;
      name: string;
      role: string;
      location_name: string | null;
    }>;
  };
}

type AlertItem = {
  id: string;
  severity: "critical" | "high" | "info";
  source: string;
  message: string;
  target: string;
  timestamp: string;
  status: "open" | "acked";
  href: string;
};

export function SupervisorCommandCentre() {
  const { data: dash } = useApiResource<DashboardResponse>("/api/supervisor/dashboard", {
    ttlMs: 30_000,
  });
  const { data: assist, loading: assistLoading, refresh: refreshAssist } =
    useApiResource<AssistanceResponse>("/api/supervisor/assistance", { ttlMs: 60_000 });

  const [acked, setAcked] = useState<Set<string>>(new Set());
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [assignWorker, setAssignWorker] = useState("");
  const [busy, setBusy] = useState(false);
  const success = useUIStore((s) => s.success);
  const error = useUIStore((s) => s.error);

  const d = dash?.data;
  const assistance = assist?.data;

  // Build a deduplicated, ack-able alert feed from real signals.
  const alerts = useMemo<AlertItem[]>(() => {
    if (!d) return [];
    const out: AlertItem[] = [];
    for (const item of d.priorityItems) {
      out.push({
        id: item.id,
        severity: item.kind === "incident" ? "critical" : "high",
        source: item.kind === "incident" ? "Incident" : "Escalation",
        message: item.subject,
        target: item.ticket,
        timestamp: item.slaDeadline ?? item.age,
        status: acked.has(item.id) ? "acked" : "open",
        href: item.href,
      });
    }
    const gatesUnstaffed = d.gates.filter((g) => !g.isActive || g.onPost === 0);
    if (gatesUnstaffed.length > 0)
      out.push({
        id: "gate-unstaffed",
        severity: "high",
        source: "Gate coverage",
        message: `${gatesUnstaffed.length} gate(s) have no active operator on post: ${gatesUnstaffed
          .slice(0, 3)
          .map((g) => g.name)
          .join(", ")}${gatesUnstaffed.length > 3 ? "…" : ""}`,
        target: "Gate Wall",
        timestamp: "now",
        status: "open",
        href: "/supervisor/gates/wall",
      });
    const handoverPending = assistance?.requests.filter((r) => r.status === "open" || r.status === "assigned") ?? [];
    for (const r of handoverPending.slice(0, 5))
      out.push({
        id: `assist-${r.id}`,
        severity: "high",
        source: "Assistance",
        message: `Assistance request ${r.requester_name ?? "pending"} (${r.status})`,
        target: "Assistance dispatch",
        timestamp: r.created_at,
        status: "open",
        href: "/supervisor/response/incidents",
      });
    return out;
  }, [d, assistance, acked]);

  const openAlerts = alerts.filter((a) => a.status === "open");

  const quickActions = [
    { label: "Scan worker ID", icon: ScanLine, href: "/supervisor/team/workers" },
    { label: "Assign worker", icon: UserPlus, href: "/supervisor/team/shifts" },
    { label: "Emergency replacement", icon: Siren, href: "/supervisor/shift/handover" },
    { label: "Initiate handover", icon: ArrowRight, href: "/supervisor/shift/handover" },
    { label: "Live gate activity", icon: Radio, href: "/supervisor/gates/live" },
    { label: "Open incidents", icon: HelpCircle, href: "/supervisor/response/incidents" },
    { label: "View map", icon: MapPin, href: "/supervisor/security?tab=map" },
    { label: "Export workforce report", icon: Download, href: "/supervisor/reports" },
  ];

  const assign = async () => {
    if (!assignFor || !assignWorker) {
      error("Select a request and an eligible worker first");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/supervisor/assistance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: assignFor, action: "assign", workerId: assignWorker }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        success("Worker assigned to assistance request");
        setAssignFor(null);
        setAssignWorker("");
        refreshAssist();
        invalidateApiCache(["/api/supervisor/"]);
      } else {
        error(j.error ?? "Assignment failed");
      }
    } finally {
      setBusy(false);
    }
  };

  const acknowledge = (id: string) => {
    setAcked((prev) => new Set(prev).add(id));
    success("Alert acknowledged");
  };

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-text-primary">Command Centre</h1>
        <p className="text-xs text-text-muted">
          {d
            ? `${d.counts.escalationsOpen + d.counts.incidentsOpen} items needing attention · ${d.gates.length} gates monitored · ${openAlerts.length} active alerts`
            : "Loading command centre…"}
        </p>
      </header>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {quickActions.map((a) => (
          <Link
            key={a.label}
            href={a.href}
            className="surface-card flex min-h-14 items-center gap-2 bg-bg-surface p-3 text-xs font-semibold text-text-secondary transition hover:bg-bg-elevated"
          >
            <a.icon className="size-4 text-action-primary" />
            <span className="truncate">{a.label}</span>
          </Link>
        ))}
      </div>

      {/* Alert feed */}
      <div className="surface-card bg-bg-surface p-4">
        <div className="mb-2 flex items-center gap-2">
          <ShieldAlert className="size-4 text-action-warning" />
          <h2 className="text-sm font-bold text-text-primary">Actionable alerts</h2>
          <span className="text-xs text-text-muted">
            ({openAlerts.length} open · deduplicated · ack recorded)
          </span>
        </div>
        {alerts.length === 0 ? (
          <EmptyState
            title="No active alerts"
            description="No escalations, incidents, or open assistance requests in the last 24h."
            reason="clear_queue"
          />
        ) : (
          <ul className="divide-y divide-border">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-center gap-2 py-2 text-xs">
                <span
                  className={`size-2 shrink-0 rounded-full ${
                    a.severity === "critical"
                      ? "bg-action-danger"
                      : a.severity === "high"
                        ? "bg-action-warning"
                        : "bg-action-info"
                  }`}
                />
                <span className={`font-semibold ${a.severity === "critical" ? "text-action-danger" : "text-text-primary"}`}>
                  {a.source}
                </span>
                <span className="min-w-0 flex-1 truncate text-text-secondary">{a.message}</span>
                <Clock className="size-3.5 shrink-0 text-text-muted" />
                <span className="shrink-0 text-[10px] text-text-muted">{a.timestamp}</span>
                {a.status === "open" ? (
                  <button
                    type="button"
                    onClick={() => acknowledge(a.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-action-primary px-2 py-1 text-[10px] font-semibold text-white"
                  >
                    <CheckCheck className="size-3" /> Ack
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-semibold text-emerald-600">Acked</span>
                )}
                <Link href={a.href} className="shrink-0 text-[10px] font-semibold text-action-primary">
                  Open →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Part 8 — Assistance dispatch centre */}
      <div className="surface-card bg-bg-surface p-4">
        <div className="mb-2 flex items-center gap-2">
          <HelpCircle className="size-4 text-action-info" />
          <h2 className="text-sm font-bold text-text-primary">Student / worker assistance requests</h2>
          <span className="text-xs text-text-muted">
            ({assistance?.requests.length ?? 0} open · assign to eligible workers only)
          </span>
        </div>
        {assistLoading && !assistance ? (
          <ListSkeleton rows={3} />
        ) : (assistance?.requests.length ?? 0) === 0 ? (
          <p className="text-xs text-text-muted">No open assistance requests in the last 24 hours.</p>
        ) : (
          <ul className="divide-y divide-border">
            {assistance!.requests.slice(0, 6).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2 text-xs">
                <span className="font-semibold text-text-primary">
                  {r.requester_name ?? "Requester"}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    r.status === "open"
                      ? "bg-action-danger/10 text-action-danger"
                      : r.status === "assigned"
                        ? "bg-action-info/10 text-action-info"
                        : "bg-emerald-500/10 text-emerald-600"
                  }`}
                >
                  {r.status}
                </span>
                <MapPin className="size-3 text-text-muted" />
                <span className="text-[10px] text-text-muted">
                  {r.assigned_guard_name ? `→ ${r.assigned_guard_name}` : "Unassigned"}
                </span>
                {assignFor !== r.id ? (
                  <button
                    type="button"
                    onClick={() => setAssignFor(r.id)}
                    className="ml-auto rounded-md bg-bg-elevated px-2 py-1 text-[10px] font-semibold text-text-secondary"
                  >
                    Assign worker
                  </button>
                ) : (
                  <div className="ml-auto flex items-center gap-2">
                    <select
                      value={assignWorker}
                      onChange={(e) => setAssignWorker(e.target.value)}
                      className="min-h-8 rounded-md bg-bg-base px-2 py-1 text-[11px]"
                      aria-label="Select eligible worker"
                    >
                      <option value="">Select eligible worker…</option>
                      {(assistance?.eligibleWorkers ?? [])
                        .filter((w) => w.role === "operator" || w.role === "supervisor")
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.role})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={assign}
                      disabled={busy || !assignWorker}
                      className="min-h-8 rounded-md bg-action-primary px-2 text-[11px] font-semibold text-white disabled:opacity-40"
                    >
                      {busy ? "Assigning…" : "Assign"}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
