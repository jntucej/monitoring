"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { KpiCard } from "@/components/principal/_shared/KpiCard";
import { formatDateTime } from "@/lib/utils";
import { ChevronRight, ShieldCheck, Clock, FileText } from "lucide-react";

interface Overview {
  open_cases: number;
  overdue_cases: number;
  created_range: number;
  created_prior: number;
  decisions_range: number;
}

interface Point {
  day: string;
  audit: number;
  decisions: number;
  cases: number;
  resolved: number;
}

interface Breakdown {
  resource?: string;
  department?: string;
  count: number;
}

interface OverdueCase {
  id: string;
  ref: string;
  type: string;
  subject_type: string;
  subject_id: string;
  state: string;
  risk: string;
  sla_due_at: string;
  created_at: string;
}

interface AnalyticsPayload {
  range: string;
  since: string;
  overview: Overview;
  series: { days: number; points: Point[] };
  byResource: Breakdown[];
  byDepartment: Breakdown[];
  overdue: OverdueCase[];
  escalations: Array<Record<string, unknown>>;
}

export default function GovernanceAnalyticsPage() {
  const [range, setRange] = useState<"30d" | "90d">("30d");
  const { data, loading } = useApiResource<AnalyticsPayload>(
    `/api/principal/governance/analytics?range=${range}`,
    { ttlMs: 30_000 },
  );

  const trend =
    data && data.overview.created_prior > 0
      ? Math.round(((data.overview.created_range - data.overview.created_prior) / data.overview.created_prior) * 100)
      : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Governance Analytics"
        subtitle="Audit volume, case flow, decision time, and overdue cases"
      />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Governance analytics across audit, cases, decisions, and escalations"
        why="Trends and overdue dimensions drive accountability and resource allocation."
        contextLabel="Governance Analytics"
        statusSummary={
          data
            ? `${data.overview.open_cases} open cases · ${data.overview.overdue_cases} overdue · ${data.overview.decisions_range} decisions in ${range}.`
            : "Loading governance analytics…"
        }
        primaryAction={{ label: "Audit Ledger", href: "/principal/governance/audit" }}
        secondaryAction={{ label: "Case Register", href: "/principal/cases" }}
      />

      <div className="flex items-center gap-2">
        {(["30d", "90d"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              range === r
                ? "bg-action-primary text-white"
                : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
            }`}
          >
            {r === "30d" ? "Last 30 days" : "Last 90 days"}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <Loading />
      ) : !data ? (
        <EmptyState title="No governance analytics" description="Analytics data could not be loaded." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <KpiCard label="Open cases" value={data.overview.open_cases} tone="info" />
            <KpiCard label="Overdue cases" value={data.overview.overdue_cases} tone={data.overview.overdue_cases > 0 ? "danger" : "ok"} />
            <KpiCard label="Decisions in range" value={data.overview.decisions_range} tone="neutral" />
            <KpiCard
              label="Case volume trend"
              value={`${trend >= 0 ? "+" : ""}${trend}%`}
              tone={trend >= 0 ? "ok" : "warn"}
              sub={`${data.overview.created_range} vs ${data.overview.created_prior} prior period`}
            />
          </div>

          {/* Time series */}
          <section className="surface-card p-4 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Clock className="size-4 text-action-primary" />
              Volume trend · last {range === "30d" ? "30" : "90"} days
            </h2>
            {data.series.points.length === 0 ? (
              <p className="text-xs text-text-muted">No time-series data available.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-xs">
                  <thead>
                    <tr className="border-b border-border text-left text-text-muted">
                      <th className="px-2 py-1.5 font-medium">Day</th>
                      <th className="px-2 py-1.5 font-medium">Audit</th>
                      <th className="px-2 py-1.5 font-medium">Decisions</th>
                      <th className="px-2 py-1.5 font-medium">Cases opened</th>
                      <th className="px-2 py-1.5 font-medium">Cases resolved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.series.points.map((p) => (
                      <tr key={p.day} className="border-b border-border-1 last:border-0">
                        <td className="px-2 py-1.5 text-text-muted">{p.day}</td>
                        <td className="px-2 py-1.5 tabular-nums">{p.audit}</td>
                        <td className="px-2 py-1.5 tabular-nums">{p.decisions}</td>
                        <td className="px-2 py-1.5 tabular-nums">{p.cases}</td>
                        <td className="px-2 py-1.5 tabular-nums">{p.resolved}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="surface-card p-4 space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <ShieldCheck className="size-4 text-action-primary" />
                By resource (audit volume)
              </h2>
              {data.byResource.length === 0 ? (
                <p className="text-xs text-text-muted">No data.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.byResource.map((b) => (
                    <li key={b.resource ?? "unknown"} className="flex items-center justify-between text-xs">
                      <span className="text-text-secondary">{b.resource ?? "unknown"}</span>
                      <span className="tabular-nums font-semibold text-text-primary">{b.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="surface-card p-4 space-y-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <FileText className="size-4 text-action-primary" />
                By department (case volume)
              </h2>
              {data.byDepartment.length === 0 ? (
                <p className="text-xs text-text-muted">No data.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.byDepartment.map((b) => (
                    <li key={b.department ?? "unassigned"} className="flex items-center justify-between text-xs">
                      <span className="text-text-secondary">{b.department ?? "unassigned"}</span>
                      <span className="tabular-nums font-semibold text-text-primary">{b.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Overdue table */}
          <section className="surface-card overflow-x-auto p-4 space-y-2">
            <h2 className="text-sm font-semibold text-text-primary">Overdue cases</h2>
            {data.overdue.length === 0 ? (
              <p className="text-xs text-text-muted">No overdue cases.</p>
            ) : (
              <table className="w-full min-w-[640px] text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-text-muted">
                    <th className="px-2 py-1.5 font-medium">Ref</th>
                    <th className="px-2 py-1.5 font-medium">Type</th>
                    <th className="px-2 py-1.5 font-medium">Subject</th>
                    <th className="px-2 py-1.5 font-medium">Risk</th>
                    <th className="px-2 py-1.5 font-medium">SLA due</th>
                    <th className="px-2 py-1.5" />
                  </tr>
                </thead>
                <tbody>
                  {data.overdue.map((c) => (
                    <tr key={c.id} className="border-b border-border-1 last:border-0">
                      <td className="px-2 py-1.5 font-mono text-[11px]">{c.ref}</td>
                      <td className="px-2 py-1.5">{c.type}</td>
                      <td className="px-2 py-1.5 font-mono text-[11px]">{c.subject_type} · {c.subject_id}</td>
                      <td className="px-2 py-1.5">{c.risk}</td>
                      <td className="px-2 py-1.5 text-rose-600">{formatDateTime(c.sla_due_at)}</td>
                      <td className="px-2 py-1.5 text-right">
                        <a
                          href={`/principal/cases/${c.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-action-primary hover:underline"
                        >
                          Open <ChevronRight className="size-3.5" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/governance", label: "Governance" },
          { href: "/principal/governance/audit", label: "Audit Ledger" },
          { href: "/principal/cases", label: "Case Register" },
          { href: "/principal/escalations", label: "Escalations" },
        ]}
      />
    </div>
  );
}
