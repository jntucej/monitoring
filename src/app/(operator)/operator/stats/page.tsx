"use client";

import { Suspense, useCallback, useMemo, lazy } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ListOrdered,
  Loader2,
} from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  OperatorStatCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { shiftInspection, useRoleInspectorHost } from "@/components/shared/roleInspectors";

interface TransactionRow {
  id: string;
  roll: string | null;
  name: string | null;
  person_type: string | null;
  direction: string;
  timestamp: string;
  location_name: string | null;
}

interface StatsResponse {
  success: boolean;
  data: {
    transactions: TransactionRow[];
    counts: { total: number; entries: number; exits: number };
    gateScoped: boolean;
  };
}

function OperatorStatsInner() {
  const user = useAuthStore((s) => s.user);
  const { inspection, inspect, closeInspection, role } = useRoleInspectorHost();

  const { data, loading, error, refresh } = useApiResource<StatsResponse>(
    "/api/operator/transactions",
    { ttlMs: 30_000 }
  );

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const rows = data?.data?.transactions ?? [];
  const counts = data?.data?.counts;
  const busy = loading && !data;

  // Top-5 frequent students today
  const topStudents = useMemo(() => {
    const freq: Record<string, { name: string; roll: string; count: number }> = {};
    for (const r of rows) {
      const key = r.roll || r.name || r.id;
      if (!freq[key]) freq[key] = { name: r.name || "—", roll: r.roll || "—", count: 0 };
      freq[key].count += 1;
    }
    return Object.values(freq)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [rows]);

  const openShiftInspector = () => {
    inspect(
      shiftInspection(
        {
          startedAt: null,
          endsAt: null,
          unresolvedIncidents: counts?.total ?? 0,
        },
        role
      )
    );
  };

  const entryPercent = counts && counts.total > 0 ? (counts.entries / counts.total) * 100 : 0;
  const exitPercent = counts && counts.total > 0 ? (counts.exits / counts.total) * 100 : 0;

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="My Stats"
        subtitle={
          <>
            {data?.data?.gateScoped
              ? "Scoped to your assigned gate · Asia/Kolkata day"
              : "All active gates · Asia/Kolkata day"}
            {" · "}
            {counts ? `${counts.total} records` : "loading"}
          </>
        }
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void refreshAll()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Track shift scanning metrics, hourly throughput volumes, and entry versus exit splits"
        contextLabel="Shift Analytics"
        statusSummary="Live scan volume and transit velocity metrics for your active duty window."
        why="Monitoring hourly throughput helps identify peak transit congestion hours and ensures balanced lane utilization."
        primaryAction={{ label: "View Transactions", href: "/operator/transactions" }}
        secondaryAction={{ label: "Open Gate Desk", href: "/operator" }}
      />

      {error && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          Stats unavailable: {error}
        </OperatorAlert>
      )}

      {/* Summary cards — the KPI tiles are the shift's movement record: tap
          to inspect the shift (counts, split, top movers) before drilling
          into the full transaction log. */}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            {
              label: "Total Scans",
              value: counts?.total ?? 0,
              tone: "default" as const,
              icon: ListOrdered,
            },
            {
              label: "Entries",
              value: counts?.entries ?? 0,
              tone: "success" as const,
              icon: ArrowDownLeft,
            },
            {
              label: "Exits",
              value: counts?.exits ?? 0,
              tone: "danger" as const,
              icon: ArrowUpRight,
            },
          ]
        ).map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={openShiftInspector}
            aria-label={`Inspect shift: ${s.label}`}
            className="min-w-0 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <OperatorStatCard
              label={s.label}
              value={s.value}
              icon={s.icon}
              tone={s.tone}
              loading={busy}
              helper="Tap to inspect shift"
            />
          </button>
        ))}
      </div>

      {/* IN/OUT split visual */}
      <OperatorCard title="Today's split" description="Entry versus exit share of today's scans">
        {counts && counts.total > 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted">
                <span>Entries</span>
                <span className="tabular-nums">
                  {counts.entries} ({Math.round(entryPercent)}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className="h-full rounded-full bg-action-success transition-all"
                  style={{ width: `${entryPercent}%` }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted">
                <span>Exits</span>
                <span className="tabular-nums">
                  {counts.exits} ({Math.round(exitPercent)}%)
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className="h-full rounded-full bg-action-danger transition-all"
                  style={{ width: `${exitPercent}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="py-4 text-center text-sm text-text-muted">No scans recorded yet today.</p>
        )}
      </OperatorCard>

      {/* Top-5 frequent students */}
      <OperatorCard title="Top 5 frequent students today" flush>
        {busy ? (
          <div
            className="flex items-center gap-2 px-4 py-6 text-sm text-text-muted"
            role="status"
            aria-busy="true"
          >
            <Loader2
              className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Loading…
          </div>
        ) : topStudents.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm text-text-muted">
              No student activity recorded yet today.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {topStudents.map((s, i) => (
              <li
                key={s.roll || s.name || i}
                className="flex min-w-0 items-center gap-3 px-4 py-3 sm:px-5"
              >
                <span className="w-5 shrink-0 text-center text-xs font-bold text-text-muted">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-primary">{s.name}</p>
                  <p className="truncate font-mono text-xs text-text-muted">{s.roll}</p>
                </div>
                <span className="shrink-0 rounded-full border border-action-primary/25 bg-action-primary/10 px-2.5 py-1 text-xs font-bold text-action-primary">
                  {s.count}x
                </span>
              </li>
            ))}
          </ul>
        )}
      </OperatorCard>

      {/* Weekly shift stats */}
      <Suspense fallback={null}>
        <OperatorWeeklyStats />
      </Suspense>

      {/* Recent scans shift summary — entries/exits per hour & gate */}
      <Suspense fallback={null}>
        <RecentScansShiftSummary />
      </Suspense>

      <EntityInspector inspection={inspection} onClose={closeInspection} />

      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/gate", label: "Gate" },
          { href: "/operator/pass-verification", label: "Pass Verification" },
          { href: "/operator/lookup", label: "Lookup" },
          { href: "/operator/transactions", label: "Transactions" },
        ]}
      />
    </div>
  );
}

const OperatorWeeklyStats = lazy(() => import("@/components/operator/OperatorWeeklyStats"));
const RecentScansShiftSummary = lazy(
  () => import("@/components/operator/RecentScansShiftSummary")
);

export default function OperatorStatsPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorStatsInner />
    </Suspense>
  );
}
