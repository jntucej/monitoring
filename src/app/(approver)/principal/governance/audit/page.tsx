"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { formatDateTime } from "@/lib/utils";
import {
  Search,
  Filter,
  ChevronRight,
  ShieldCheck,
  Clock,
  User,
  FileText,
} from "lucide-react";

interface AuditRow {
  event_id: string;
  actor_id: string | null;
  actor_type: string | null;
  role_context: string | null;
  action: string;
  resource: string | null;
  resource_id: string | null;
  ip_address: string | null;
  latency_ms: number | null;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
  actor_name: string | null;
  decision_no: string | null;
  decision_operation: string | null;
  decision_reason: string | null;
}

interface AuditSummary {
  total7d: number;
  byAction: Array<{ action: string; count: number }>;
  topResources: Array<{ resource: string; count: number }>;
  uniqueActors: number;
}

interface AuditResponse {
  decisions: AuditRow[];
  total: number;
  summary: AuditSummary | null;
}

const PERIODS = [
  { key: "24h", label: "24h" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
];

/**
 * /principal/governance/audit — the audit register.
 *
 * Each row links to its own full detail page (/principal/governance/audit/[id])
 * so the forensic record is readable on a dedicated page, not in a drawer.
 */
export default function AuditPage() {
  const [period, setPeriod] = useState("7d");
  const [search, setSearch] = useState("");
  const [resource, setResource] = useState("");
  const [action, setAction] = useState("");

  const query = new URLSearchParams();
  query.set("since", period);
  query.set("summary", "1");
  if (resource) query.set("resource", resource);
  if (action) query.set("action", action);

  const { data, loading } = useApiResource<AuditResponse>(
    `/api/principal/audit?${query.toString()}`,
    { ttlMs: 30_000, enabled: true },
  );

  const rows = data?.decisions ?? [];
  const summary = data?.summary ?? null;

  const filtered = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (r.action ?? "").toLowerCase().includes(q) ||
        (r.resource ?? "").toLowerCase().includes(q) ||
        (r.actor_name ?? "").toLowerCase().includes(q) ||
        (r.decision_no ?? "").toLowerCase().includes(q) ||
        (r.decision_operation ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  const allActions = useMemo(
    () => Array.from(new Set(rows.map((r) => r.action).filter(Boolean))) as string[],
    [rows],
  );
  const allResources = useMemo(
    () => Array.from(new Set(rows.map((r) => r.resource).filter(Boolean))) as string[],
    [rows],
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit Ledger"
        subtitle="Every consequential action, forensically reconstructable — open any event for its full page"
      />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Forensic audit trail of administrative and security actions across the institution"
        why="A complete audit ledger supports regulatory compliance, accountability, and dispute resolution."
        contextLabel="Institutional Audit Register"
        statusSummary={
          summary
            ? `${summary.total7d} events in the last 7 days across ${summary.uniqueActors} actors.`
            : "Loading audit record…"
        }
        primaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
        secondaryAction={{ label: "Governance Reports", href: "/principal/governance/reports" }}
      />

      {/* KPI strip from the 7-day summary */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="surface-card p-3">
            <p className="text-xs text-text-muted">Events · 7 days</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
              {summary.total7d}
            </p>
          </div>
          <div className="surface-card p-3">
            <p className="text-xs text-text-muted">Unique actors · 7 days</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
              {summary.uniqueActors}
            </p>
          </div>
          <div className="surface-card p-3">
            <p className="text-xs text-text-muted">Most active action</p>
            <p className="mt-1 text-sm font-semibold text-text-primary truncate">
              {summary.byAction[0]?.action ?? "—"}
              {summary.byAction[0] && (
                <span className="ml-1.5 text-xs font-normal text-text-muted">
                  ({summary.byAction[0].count})
                </span>
              )}
            </p>
          </div>
          <div className="surface-card p-3">
            <p className="text-xs text-text-muted">Top resource</p>
            <p className="mt-1 text-sm font-semibold text-text-primary truncate">
              {summary.topResources[0]?.resource ?? "—"}
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="surface-card space-y-3 p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, resource, actor, decision no…"
              className="w-full rounded-lg border border-border bg-bg-elevated py-2 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-action-primary focus:outline-none"
            />
          </div>
          <div className="flex gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  period === p.key
                    ? "bg-action-primary text-white"
                    : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="size-3.5 text-text-muted" />
            <select
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              className="rounded-lg border border-border bg-bg-elevated px-2 py-1.5 text-xs text-text-primary"
            >
              <option value="">All resources</option>
              {allResources.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="rounded-lg border border-border bg-bg-elevated px-2 py-1.5 text-xs text-text-primary"
          >
            <option value="">All actions</option>
            {allActions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          {(resource || action) && (
            <button
              type="button"
              onClick={() => {
                setResource("");
                setAction("");
              }}
              className="rounded-lg px-2 py-1.5 text-xs text-text-muted hover:text-text-primary"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Register */}
      {loading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No audit events in this window"
          description="Try a wider period or clear the filters."
        />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[720px] text-xs">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th className="px-3 py-2.5 font-medium">When</th>
                <th className="px-3 py-2.5 font-medium">Action</th>
                <th className="px-3 py-2.5 font-medium">Resource</th>
                <th className="px-3 py-2.5 font-medium">Actor</th>
                <th className="px-3 py-2.5 font-medium">Linked decision</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.event_id}
                  className="border-b border-border-1 last:border-0"
                >
                  <td className="px-3 py-2.5 whitespace-nowrap text-text-muted">
                    <Clock className="mr-1 inline size-3 text-text-muted" />
                    {formatDateTime(r.created_at)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full bg-bg-elevated px-2 py-0.5 font-mono text-[11px] text-text-primary">
                      {r.action}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-text-secondary">
                    {r.resource ?? "—"}
                  </td>
                  <td className="px-3 py-2.5 text-text-secondary">
                    <User className="mr-1 inline size-3 text-text-muted" />
                    {r.actor_name ?? (r.actor_id ? "System" : "Unknown")}
                  </td>
                  <td className="px-3 py-2.5 text-text-muted">
                    {r.decision_no ? (
                      <span className="font-mono text-[11px] text-action-primary">
                        {r.decision_no}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Link
                      href={`/principal/governance/audit/${r.event_id}`}
                      className="inline-flex items-center gap-1 font-semibold text-action-primary hover:underline"
                    >
                      Full record
                      <ChevronRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/governance", label: "Governance" },
          { href: "/principal/decisions", label: "Decision Ledger" },
          { href: "/principal/escalations", label: "Escalations" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
