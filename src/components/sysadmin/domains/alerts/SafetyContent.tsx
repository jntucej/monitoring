"use client";
// Safety — the cockpit sysadmin page body.
//
// Renders:
//   1. Four circular status arcs (one per gate_state, SVG, color by state)
//   2. An incident timeline (vertical list, newest first, open flagged)


import { useMemo, useState } from "react";
import { Search, CheckCircle2, ShieldAlert, ShieldCheck, ShieldX, RefreshCw } from "lucide-react";
import { VIZ_THEME } from "@/components/sysadmin/kit/viz";
import type { SafetyData, SafetyGateState } from "@/components/sysadmin/domains/alerts/types";
import { getAuthHeaders } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

// ── status → css var ─────────────────────────────────────────────────────────

const GATE_COLORS: Record<SafetyGateState, string> = {
  secure: "var(--action-primary)",
  elevated: "var(--action-warning)",
  critical: "var(--action-danger)",
};

// ── circular status arc (SVG) ────────────────────────────────────────────────

/** A ring whose fill fraction encodes the gate state:
 *   secure   → full ring
 *   elevated → three-quarter ring
 *   critical → half ring
 * The stroke color reflects the state. */
function GateArc({
  code,
  state,
  incidentCount = 0,
}: {
  code: string;
  state: SafetyGateState;
  incidentCount?: number;
}) {
  const size = 96;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  // Fraction of the ring drawn, by state.
  const fraction = state === "secure" ? 1 : state === "elevated" ? 0.75 : 0.5;
  const offset = c * (1 - fraction);

  const color = GATE_COLORS[state];
  const stateLabel =
    state === "secure" ? "Secure" : state === "elevated" ? "Elevated" : "Critical";

  return (
    <div
      className="surface-card group flex flex-col items-center p-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
      style={{
        borderColor: "var(--border)",
        background: "var(--bg-surface)",
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Gate ${code} — ${stateLabel}`}
        style={{ transform: "rotate(-90deg)" }}
      >
        {/* background ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        {/* state ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <p className="mt-2 text-xs font-semibold" style={{ color }}>
        {stateLabel}
      </p>
      <p className="text-xs font-mono" style={{ color: VIZ_THEME.muted }}>
        {code}
      </p>
      {incidentCount > 0 && (
        <span
          className="mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold"
          style={{ background: "color-mix(in srgb, var(--action-danger) 18%, transparent)", color: "var(--action-danger)" }}
        >
          {incidentCount} open
        </span>
      )}
    </div>
  );
}

// ── incident timeline item ───────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function IncidentRow({
  incident,
  onResolve,
  busy,
}: {
  incident: SafetyData["incidents"][number];
  onResolve?: (id: string) => void;
  busy?: boolean;
}) {
  const sev = incident.severity.toLowerCase();
  const sevColor =
    sev === "critical"
      ? "var(--action-danger)"
      : sev === "high"
        ? "var(--action-warning)"
        : sev === "medium"
          ? "var(--action-info)"
          : "var(--text-muted)";

  return (
    <li className="group relative pl-5 rounded-lg -mx-2 px-2 py-1.5 transition-colors hover:bg-zinc-500/5">
      {/* timeline dot */}
      <span
        className="absolute left-0 top-2.5 size-2 rounded-full"
        style={{
          background: incident.resolved ? "var(--text-muted)" : sevColor,
          opacity: incident.resolved ? 0.5 : 1,
        }}
        aria-hidden
      />
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span
          className="text-sm font-medium"
          style={{ color: incident.resolved ? "var(--text-muted)" : "var(--text-primary)" }}
        >
          {incident.title}
        </span>
        <span
          className="surface-card px-1 text-xs font-medium"
          style={{ background: "var(--bg-surface)", color: sevColor, border: "1px solid var(--border)" }}
        >
          {sev}
        </span>
        <span className="text-xs" style={{ color: "var(--text-muted)" }} title={new Date(incident.created_at).toLocaleString()}>
          {relativeTime(incident.created_at)}
        </span>
        {!incident.resolved && onResolve && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onResolve(incident.id)}
            className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border border-emerald-500/40 text-emerald-500 hover:bg-emerald-500/10 disabled:opacity-50 transition-colors"
          >
            <CheckCircle2 className="size-3" /> {busy ? "Resolving…" : "Resolve"}
          </button>
        )}
      </div>
    </li>
  );
}

// ── main export ──────────────────────────────────────────────────────────────

export interface SafetyContentProps {
  data: SafetyData;
  onRefresh?: () => void | Promise<void>;
}

type SevFilter = "all" | "critical" | "high";

export function SafetyContent({ data, onRefresh }: SafetyContentProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const addToast = useUIStore((s) => s.addToast);
  const [filter, setFilter] = useState<SevFilter>("all");
  const [query, setQuery] = useState("");
  const [resolving, setResolving] = useState<string | null>(null);

  const sortedIncidents = useMemo(
    () =>
      [...data.incidents].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
    [data.incidents],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortedIncidents.filter((i) => {
      if (filter !== "all" && i.severity.toLowerCase() !== filter) return false;
      if (q && !i.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sortedIncidents, filter, query]);

  const critical = data.by_severity?.critical ?? 0;
  const high = data.by_severity?.high ?? 0;
  const resolvedToday = data.resolved_today ?? 0;
  const secureGates = data.gate_states.filter((g) => g.state === "secure").length;
  const totalGates = data.gate_states.length || 1;
  const totalOpen = critical + high || data.open_incidents || 0;

  const resolveIncident = async (id: string) => {
    if (!userId) {
      addToast({ message: "No user context to resolve incidents.", variant: "error" });
      return;
    }
    setResolving(id);
    try {
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": userId, ...getAuthHeaders() },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      }
      addToast({ message: "Incident resolved", variant: "success" });
      await onRefresh?.();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Failed to resolve", variant: "error" });
    } finally {
      setResolving(null);
    }
  };

  const kpis = [
    { label: "Open incidents", value: data.open_incidents, icon: ShieldAlert, color: "var(--action-danger)" },
    { label: "Critical", value: critical, icon: ShieldX, color: "var(--action-danger)" },
    { label: "High", value: high, icon: ShieldAlert, color: "var(--action-warning)" },
    { label: "Gates secure", value: `${secureGates}/${data.gate_states.length}`, icon: ShieldCheck, color: "var(--action-success)" },
    { label: "Resolved · 24h", value: resolvedToday, icon: CheckCircle2, color: "var(--action-primary)" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="surface-card p-3.5 flex flex-col gap-1 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
            style={{ borderLeft: `3px solid ${k.color}` }}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: VIZ_THEME.muted }}>
              <k.icon className="size-3.5" style={{ color: k.color }} /> {k.label}
            </div>
            <div className="text-2xl font-bold tabular-nums" style={{ color: VIZ_THEME.text }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Severity distribution bar */}
      <div className="surface-card p-4" style={{ borderColor: "var(--border)", background: "var(--bg-surface)" }}>
        <div className="mb-2 flex items-center justify-between text-xs" style={{ color: VIZ_THEME.muted }}>
          <span className="font-semibold">Open severity mix</span>
          <span className="font-mono">{totalOpen} open</span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-500/10">
          {totalOpen > 0 ? (
            <>
              <span style={{ width: `${(critical / totalOpen) * 100}%`, background: "var(--action-danger)" }} />
              <span style={{ width: `${(high / totalOpen) * 100}%`, background: "var(--action-warning)" }} />
            </>
          ) : (
            <span style={{ width: "100%", background: "var(--action-success)" }} />
          )}
        </div>
      </div>

      {/* Gate posture arcs */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold" style={{ color: VIZ_THEME.text }}>
            Gate posture
          </p>
          <button
            type="button"
            onClick={() => onRefresh?.()}
            className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border hover:bg-zinc-500/10 transition-colors"
            style={{ borderColor: "var(--border)", color: VIZ_THEME.muted }}
          >
            <RefreshCw className="size-3" /> Refresh
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {data.gate_states.map((g) => (
            <GateArc key={g.location_code} code={g.location_code} state={g.state} incidentCount={g.incidentCount} />
          ))}
        </div>
      </div>

      {/* Incident timeline */}
      <div
        className="surface-card p-4"
        style={{ borderColor: "var(--border)", background: "var(--bg-surface)" }}
      >
        <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-sm font-semibold" style={{ color: VIZ_THEME.text }}>
            Incident timeline
          </p>
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              {(["all", "critical", "high"] as SevFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                    filter === f ? "bg-emerald-500/15 text-action-success border border-emerald-500/30" : "text-zinc-500 border border-transparent hover:bg-zinc-500/10"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5" style={{ color: VIZ_THEME.muted }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search incidents…"
                className="surface-card w-44 pl-7 pr-2 py-1 bg-bg-elevated text-xs rounded-md"
                style={{ borderColor: "var(--border)" }}
              />
            </div>
          </div>
        </div>
        {visible.length === 0 ? (
          <p className="text-xs py-4" style={{ color: VIZ_THEME.muted }}>
            No incidents match.
          </p>
        ) : (
          <ul className="surface-card space-y-2 pl-4" style={{ borderLeft: "1px solid var(--border)" }}>
            {visible.map((inc) => (
              <IncidentRow key={inc.id} incident={inc} onResolve={resolveIncident} busy={resolving === inc.id} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
