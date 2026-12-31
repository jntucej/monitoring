"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Spinner } from "@/components/shared/LoadingStates";
import { StudentLiveAttendancePrompt } from "@/components/student/StudentLiveAttendancePrompt";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";
import { AttendancePanel } from "@/components/student/dashboard/AttendancePanel";
import {
  AttendanceHeatmaps,
  type AttendanceHeatmapData,
} from "@/components/student/dashboard/AttendanceHeatmaps";
import { DashSurface } from "@/components/student/dashboard/DashboardSurface";
import { DeadlinesPanel } from "@/components/student/dashboard/DeadlinesPanel";
import { deriveTimetable, type OverviewSlice } from "@/components/student/dashboard/derive";
import { ExtrasPanel } from "@/components/student/dashboard/ExtrasPanel";
import { FeesPanel } from "@/components/student/dashboard/FeesPanel";
import { DashboardIdTokens } from "@/components/student/dashboard/DashboardIdTokens";
import { CrDeskBanner } from "@/components/student/dashboard/CrDeskBanner";
import { KpiDeck } from "@/components/student/dashboard/KpiDeck";
import { ComplaintQuickFile } from "@/components/student/dashboard/ComplaintQuickFile";
import { LivingPanel } from "@/components/student/dashboard/LivingPanel";
import { MarksPanel } from "@/components/student/dashboard/MarksPanel";
import {
  FatalErrorBanner,
  NoticeBanner,
  PartialDataBanner,
  StudentHero,
} from "@/components/student/dashboard/StudentHero";
import {
  TodayRail,
  TimetablePanel,
} from "@/components/student/dashboard/TodayRail";
import type { ConfirmationState } from "@/app/api/student/class-confirmations/today/route";
import type {
  CatalogData,
  DashboardData,
  FeesData,
  HubData,
  InsightsData,
} from "@/components/student/dashboard/types";

/**
 * Student command centre.
 *
 * Composes six self-scoped endpoints through the shared `useApiResource`
 * cache (single fetch mechanism, automatic auth refresh, TTL + revalidation):
 *   /api/hub/student               identity, persona, lockdowns, passes
 *   /api/student/insights          attendance, marks, deadlines, fees, extras
 *   /api/student/dashboard         gate presence, curfew, leave exposure
 *   /api/student/attendance/overview live timetable overrides
 *   /api/student/fees              fee ledger + aid awards
 *   /api/config/catalog            attendance threshold policy
 *
 * Every data section is isolated in a WidgetBoundary so one failed panel
 * cannot blank the rest of the page. No fabricated values: missing slices
 * render explicit empty states.
 */
export default function StudentDashboardPage() {
  const {
    data: hubEn,
    loading: hubLoading,
    error: hubError,
    refresh: refreshHub,
  } = useApiResource<{ data?: HubData }>("/api/hub/student", {
    ttlMs: 5 * 60_000,
  });
  const {
    data: insightsEn,
    loading: insightsLoading,
    error: insightsError,
    refresh: refreshInsights,
  } = useApiResource<{ data?: InsightsData }>("/api/student/insights", {
    ttlMs: 60_000,
  });
  const {
    data: dashEn,
    error: dashError,
    refresh: refreshDash,
  } = useApiResource<{ data?: DashboardData }>("/api/student/dashboard", {
    ttlMs: 60_000,
  });
  const {
    data: overviewEn,
    error: overviewError,
    refresh: refreshOverview,
  } = useApiResource<{ data?: OverviewSlice }>(
    "/api/student/attendance/overview",
    { ttlMs: 60_000 },
  );
  const {
    data: feesEn,
    error: feesError,
    refresh: refreshFees,
  } = useApiResource<{ data?: FeesData }>("/api/student/fees", {
    ttlMs: 5 * 60_000,
  });
  const {
    data: catalogEn,
    error: catalogError,
    refresh: refreshCatalog,
  } = useApiResource<{ data?: CatalogData }>("/api/config/catalog", {
    ttlMs: 60 * 60_000,
  });
  const {
    data: confEn,
    refresh: refreshConf,
  } = useApiResource<{
    data?: { date: string; periods: Array<{ periodNo: number; state: ConfirmationState; facultyName: string | null }> };
  }>(
    "/api/student/class-confirmations/today",
    { ttlMs: 5 * 60_000 },
  );
  const [heatmapWeeks, setHeatmapWeeks] = useState(26);
  const {
    data: heatmapEn,
    loading: heatmapLoading,
    error: heatmapError,
    refresh: refreshHeatmap,
  } = useApiResource<{ data?: AttendanceHeatmapData }>(
    `/api/student/attendance/heatmap?weeks=${heatmapWeeks}`,
    { ttlMs: 60_000 },
  );
  const confirmations = useMemo(() => {
    const map: Record<number, { state: ConfirmationState; faculty: string | null }> = {};
    for (const p of confEn?.data?.periods ?? []) {
      map[p.periodNo] = { state: p.state, faculty: p.facultyName };
    }
    return map;
  }, [confEn?.data]);
  const user = useAuthStore((s) => s.user);

  const hub = hubEn?.data ?? null;
  const insights = insightsEn?.data ?? null;
  const dash = dashEn?.data ?? null;
  const overview = overviewEn?.data ?? null;
  const fees = feesEn?.data ?? null;
  const catalog = catalogEn?.data ?? null;
  const heatmap = heatmapEn?.data ?? null;

  const refreshAll = useCallback(() => {
    void Promise.all([
      refreshHub(),
      refreshInsights(),
      refreshDash(),
      refreshOverview(),
      refreshFees(),
      refreshCatalog(),
      refreshConf(),
      refreshHeatmap(),
    ]);
  }, [
    refreshCatalog,
    refreshConf,
    refreshDash,
    refreshFees,
    refreshHeatmap,
    refreshHub,
    refreshInsights,
    refreshOverview,
  ]);

  const timetable = useMemo(
    () => deriveTimetable(insights, overview),
    [insights, overview],
  );

  const partialItems = useMemo(() => {
    const items: string[] = [...(hub?.partialErrors ?? [])];
    if (insightsError) items.push("academic insights");
    if (dashError) items.push("live presence");
    if (overviewError) items.push("timetable");
    if (feesError) items.push("fees");
    if (catalogError) items.push("policy catalog");
    if (heatmapError) items.push("attendance heatmaps");
    return items;
  }, [
    catalogError,
    dashError,
    feesError,
    heatmapError,
    hub?.partialErrors,
    insightsError,
    overviewError,
  ]);

  if ((insightsLoading && !insights) || (hubLoading && !hub && !insights)) {
    return (
      <div className="flex min-h-[40dvh] items-center justify-center">
        <Spinner size={28} />
      </div>
    );
  }

  if (!hub && !insights && (hubError || insightsError)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <FatalErrorBanner onRetry={refreshAll} />
      </div>
    );
  }

  const identity = insights?.identity ?? null;
  const persona: "hosteller" | "day_scholar" =
    hub?.persona ??
    (identity?.isResidential ? "hosteller" : "day_scholar");
  const hubAttendancePct =
    hub && hub.attendance.total > 0
      ? Math.round((hub.attendance.present / hub.attendance.total) * 100)
      : null;
  const attendancePct = insights?.academic.attendancePct ?? hubAttendancePct;
  const threshold = catalog?.examEligibility?.eligibleMinPct ?? null;

  const name = identity?.name ?? user?.name ?? "Student";
  const roll = identity?.rollNo ?? hub?.profile?.roll ?? user?.uniqueId ?? null;
  const branch = identity?.branch ?? null;
  const section = identity?.section ?? hub?.profile?.section ?? null;
  const semester = identity?.semester ?? hub?.profile?.year ?? null;
  const regulation = identity?.regulation ?? null;
  const hostelBlock = identity?.hostelBlock ?? hub?.profile?.hostelBlock ?? null;
  const disciplinaryClearance = insights?.academic.disciplinaryClearance ?? null;
  const generatedAt = insights?.generatedAt ?? null;
  const lockdowns = hub?.activeLockdowns ?? [];

  return (
    <div className="mx-auto min-w-0 max-w-[1600px] space-y-5 px-4 py-5 md:px-6">
      <StudentHero
        name={name}
        roll={roll}
        branch={branch}
        section={section}
        semester={semester}
        regulation={regulation}
        hostelBlock={hostelBlock}
        persona={persona}
        threshold={threshold}
        attendancePct={attendancePct}
        disciplinaryClearance={disciplinaryClearance}
        generatedAt={generatedAt}
        onRefresh={refreshAll}
      />

      <WidgetBoundary name="live-attendance-prompt">
        <StudentLiveAttendancePrompt />
      </WidgetBoundary>

      <NoticeBanner lockdowns={lockdowns} />

      <CrDeskBanner />

      {partialItems.length > 0 && (
        <PartialDataBanner items={partialItems} onRetry={refreshAll} />
      )}

      <KpiDeck
        insights={insights}
        hub={hub}
        dash={dash}
        fees={fees}
        periods={timetable.periods}
        threshold={threshold}
      />

      <TodayRail
        insights={insights}
        hub={hub}
        dash={dash}
        periods={timetable.periods}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <WidgetBoundary name="id-tokens" resetKey={roll}>
          <DashboardIdTokens roll={roll} />
        </WidgetBoundary>
        <WidgetBoundary name="attendance-runway" resetKey={attendancePct}>
          <AttendancePanel insights={insights} threshold={threshold} />
        </WidgetBoundary>
        <WidgetBoundary name="academic-performance" resetKey={insights?.generatedAt}>
          <MarksPanel insights={insights} />
        </WidgetBoundary>
        <WidgetBoundary name="deadline-radar" resetKey={insights?.generatedAt}>
          <DeadlinesPanel insights={insights} />
        </WidgetBoundary>
        <WidgetBoundary name="fees-assistance" resetKey={fees?.netDue}>
          <FeesPanel insights={insights} fees={fees} />
        </WidgetBoundary>
        <WidgetBoundary name="campus-living" resetKey={dash?.lastScan?.timestamp}>
          <LivingPanel dash={dash} persona={persona} />
        </WidgetBoundary>
        <WidgetBoundary name="beyond-classroom" resetKey={insights?.generatedAt}>
          <ExtrasPanel insights={insights} dash={dash} />
        </WidgetBoundary>
        <WidgetBoundary name="complaint-quick-file">
          <ComplaintQuickFile />
        </WidgetBoundary>
      </div>

      <WidgetBoundary name="attendance-heatmaps" resetKey={heatmapWeeks}>
        <AttendanceHeatmaps
          data={heatmap}
          loading={heatmapLoading}
          error={heatmapError}
          threshold={threshold}
          weeks={heatmapWeeks}
          onWeeksChange={setHeatmapWeeks}
          onRefresh={refreshHeatmap}
        />
      </WidgetBoundary>

      <WidgetBoundary name="today-timetable" resetKey={timetable.periods.length}>
        <DashSurface
          title="Today's timetable"
          subtitle={
            timetable.periods.length > 0 || timetable.flexible.length > 0
              ? `${timetable.periods.length} period${
                  timetable.periods.length === 1 ? "" : "s"
                } · ${timetable.flexible.length} flexible session${
                  timetable.flexible.length === 1 ? "" : "s"
                }`
              : "No sessions scheduled today"
          }
          icon={CalendarDays}
          action={{ href: "/student/timetable", label: "Weekly timetable" }}
        >
          <TimetablePanel
            periods={timetable.periods}
            flexible={timetable.flexible}
            confirmations={confirmations}
          />
        </DashSurface>
      </WidgetBoundary>

      <DrillDownNav
        title="Keep going"
        links={[
          {
            href: "/student/academics",
            label: "Academics",
            desc: "Marks, attendance and exam readiness",
          },
          {
            href: "/student/today-class",
            label: "Today's classes",
            desc: "Periods, faculty and live status",
          },
          {
            href: "/student/timetable",
            label: "Timetable",
            desc: "Weekly schedule and overrides",
          },
          {
            href: "/student/history",
            label: "Gate history",
            desc: "Every scan in and out",
          },
          {
            href: "/student/passes",
            label: "Gate passes",
            desc: "Active passes and QR",
          },
          {
            href: "/student/sessions",
            label: "Sessions & Distribution",
            desc: "Completed classes and per-session roster",
          },
          {
            href: "/student/attendance/dispute",
            label: "File dispute",
            desc: "Challenge an attendance entry",
          },
          {
            href: "/student/profile",
            label: "Profile & settings",
            desc: "Your details and preferences",
          },
        ]}
      />
    </div>
  );
}
