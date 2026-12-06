"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AcademicDayStatus } from "@/components/shared/AcademicDayStatus";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { KpiCard } from "@/components/shared/KpiCard";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { mealDayInspection } from "@/components/approver/wardenConsoleModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { LivePulseStrip } from "@/components/shared/LivePulseStrip";
import { Building2 } from "lucide-react";
import { type GenderBlock } from "@/lib/mess/block-categorization";

interface MessAnalytics {
  declaredPresent: number;
  confirmedPresent: number;
  mealDate: string;
  mealType?: string;
}

interface DashboardBlockRow {
  block: GenderBlock;
  blockLabel: string;
  gender: "male" | "female" | null;
  declared: number;
  confirmed: number;
  attendanceRate: number;
}

function MessDashboardInner() {
  const { inspection, inspect, closeInspection } = useEntityInspector();
  const { data: analyticsRaw } = useApiResource<{ data?: MessAnalytics } | MessAnalytics>(
    "/api/mess/analytics",
    { ttlMs: 30_000 },
  );
  const { data: attendanceRaw } = useApiResource<{
    data?: {
      byHostelBlock: DashboardBlockRow[];
      totals: { declared: number; confirmed: number; attendanceRate: number };
    };
  } | { byHostelBlock: DashboardBlockRow[]; totals: { declared: number; confirmed: number; attendanceRate: number } }>(
    "/api/mess/attendance",
    { ttlMs: 30_000 },
  );

  const d = (analyticsRaw && typeof analyticsRaw === "object" && "data" in (analyticsRaw as { data?: unknown })
    ? (analyticsRaw as { data?: unknown }).data
    : analyticsRaw) as MessAnalytics | undefined;

  const att = (attendanceRaw && typeof attendanceRaw === "object" && "data" in (attendanceRaw as { data?: unknown })
    ? (attendanceRaw as { data?: unknown }).data
    : attendanceRaw) as { byHostelBlock: DashboardBlockRow[]; totals: { declared: number; confirmed: number; attendanceRate: number } } | undefined;

  const declared = att?.totals?.declared ?? d?.declaredPresent ?? 0;
  const confirmed = att?.totals?.confirmed ?? d?.confirmedPresent ?? 0;
  const rate = att?.totals?.attendanceRate ?? (declared > 0 ? Math.round((confirmed / declared) * 100) : 0);
  const mealDate = d?.mealDate ?? "—";
  const blocks: DashboardBlockRow[] = att?.byHostelBlock ?? [];

  const inspectMealDay = () => {
    inspect(
      mealDayInspection({
        messDayId: "today",
        mealDate,
        mealType: d?.mealType ?? "LUNCH",
        isActive: true,
        servedTotal: confirmed,
        viaToken: 0,
        viaManual: confirmed,
        veg: 0,
        nonVeg: 0,
        firstServedAt: null,
        lastServedAt: null,
      }),
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="Mess In-Charge"
        purpose="Direct daily dining service operations, verify meal tokens, and reconcile dining hall attendance"
        contextLabel={`Mess Operations Overview · ${mealDate}`}
        statusSummary={`${confirmed} meals confirmed served out of ${declared} declared present (${rate}% attendance rate).`}
        why="The overview aggregates real-time counter traffic, dietary splits, and serving percentages to keep meal service running smoothly."
        severity="info"
        primaryAction={{ label: "Token Scanner", href: "/mess/scan" }}
        secondaryActions={[
          { label: "Daily Meal Counts", href: "/mess/daily-meal-counts" },
          { label: "Menu Management", href: "/mess/menu-management" },
          { label: "Operational Requests", href: "/mess/operational-requests" },
        ]}
      />
      <AcademicDayStatus />
      <LivePulseStrip
        ariaLabel="Mess service pulse"
        items={[
          {
            id: "served",
            label: "Meals Served",
            valueLabel: `${confirmed} / ${declared}`,
            ratio: declared > 0 ? confirmed / declared : 0,
            tone: rate >= 70 ? "ok" : rate >= 40 ? "warn" : "info",
            benchmark: `${rate}% of declared diners served`,
          },
          {
            id: "remaining",
            label: "Pending Diners",
            valueLabel: `${Math.max(0, declared - confirmed)}`,
            ratio: declared > 0 ? Math.max(0, declared - confirmed) / declared : 0,
            tone: declared - confirmed > 0 ? "warn" : "ok",
            benchmark: declared - confirmed > 0 ? "Tokens still awaiting scan" : "All declared diners served",
          },
          {
            id: "date",
            label: "Service Date",
            valueLabel: mealDate,
            tone: "info",
            benchmark: "Active dining window",
          },
        ]}
      />
      <WidgetBoundary name="MessDashboardKpis" title="Mess Incharge Dashboard">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <KpiCard
            label="Declared present"
            value={declared}
            tone={declared > 0 ? "neutral" : "warn"}
            onClick={inspectMealDay}
            hint="Today's declared attendance"
          />
          <KpiCard
            label="Confirmed present"
            value={confirmed}
            tone="ok"
            onClick={inspectMealDay}
            hint="Confirmed via token / manual"
          />
          <KpiCard
            label="Attendance rate"
            value={`${rate}%`}
            tone={rate >= 80 ? "ok" : rate >= 50 ? "warn" : "danger"}
            onClick={inspectMealDay}
            hint="Confirmed / declared"
          />
          <KpiCard
            label="Meal date"
            value={mealDate}
            tone="info"
            onClick={inspectMealDay}
            hint="Active mess day"
          />
        </div>
      </WidgetBoundary>

      {blocks.length > 0 && (
        <WidgetBoundary name="MessDashboardBlocks" title="Hostel Block Breakdown">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {blocks.map((b) => {
              const gc = b.gender === "female" ? "bg-pink-500/10 border-pink-500/25" : b.gender === "male" ? "bg-blue-500/10 border-blue-500/25" : "bg-zinc-500/10 border-zinc-500/25";
              return (
                <a key={b.block} href={`/mess/token-usage/${b.block}`} className={`surface-card border rounded-lg p-3 ${gc} block hover:bg-white/10 transition-colors`}>
                  <div className="flex items-center gap-2">
                    <Building2 className={`w-4 h-4 ${b.gender === "female" ? "text-pink-400" : b.gender === "male" ? "text-blue-400" : "text-zinc-400"}`} />
                    <span className="text-sm font-semibold text-text truncate flex-1">{b.blockLabel}</span>
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                      b.gender === "female" ? "bg-pink-500/20 text-pink-400" : b.gender === "male" ? "bg-blue-500/20 text-blue-400" : "bg-zinc-500/20 text-zinc-400"
                    }`}>
                      {b.gender === "female" ? "Female" : b.gender === "male" ? "Male" : "Unassigned"}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-xl font-bold text-action-success">{b.confirmed}</span>
                    <span className="text-xs text-text-muted">/ {b.declared} served</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.attendanceRate >= 80 ? "bg-emerald-400" : b.attendanceRate >= 50 ? "bg-amber-400" : "bg-rose-400"
                      }`}
                      style={{ width: `${b.attendanceRate}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-text-muted">{b.attendanceRate}% attendance</p>
                  <p className="mt-2 text-[11px] font-semibold text-action-info">View token records →</p>
                </a>
              );
            })}
          </div>
        </WidgetBoundary>
      )}

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
      <DrillDownNav links={ [
  { href: "/mess/scan", label: "Token Scanner" },
  { href: "/mess/meal-attendance", label: "Attendance" },
  { href: "/mess/token-usage/BH1", label: "Tokens: Boys 1" },
  { href: "/mess/token-usage/BH2", label: "Tokens: Boys 2" },
  { href: "/mess/token-usage/GH1", label: "Tokens: Girls 1" },
  { href: "/mess/token-usage/GH2", label: "Tokens: Girls 2" },
  { href: "/mess/menu-management", label: "Menu" },
  { href: "/mess/special-events", label: "Special Events" },
] } />

    </div>
  );
}

export default function MessPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AuthGuard allowedRoles={["mess_incharge", "admin", "sysadmin"]}>
        <MessDashboardInner />
      </AuthGuard>
    </Suspense>
  );
}
