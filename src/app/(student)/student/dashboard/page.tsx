// src/app/(student)/student/dashboard/page.tsx
//
// Fresh student dashboard. One BFF call (/api/hub/student) plus the
// catalog (thresholds are data, not constants). No hardcoded institutional
// rules, no fabricated numbers: every widget renders an explicit
// no-data state when the API returns null/empty.
//
// Replaces the legacy catalog-driven shell. The legacy component stays
// on disk (unused).
"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AcademicDayStatus } from "@/components/shared/AcademicDayStatus";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Activity,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Megaphone,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import { RingStat, DonutStat, BarList } from "@/components/shared/infographics";
import { PageLoading, Spinner } from "@/components/shared/LoadingStates";
import { StudentLiveAttendancePrompt } from "@/components/student/StudentLiveAttendancePrompt";
import { useApiResource } from "@/hooks/useApiResource";
import type { Catalog } from "@/hooks/useCatalog";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";

// ── Live dashboard payload (mirrors /api/student/dashboard) ─────────────────
interface NextClass {
  periodNo: number;
  start: string;
  end: string;
  hall: string;
  faculty: string;
  subject: string | null;
}
// ── Facilities config slice (mirrors /api/config/catalog facilitiesConfig) ─
interface FacilitiesConfig {
  curfewTime: string | null;
  gateMode: string;
}
interface DashboardData {
  curfew: {
    today: { score: number; onTime: number; late: number; violations: number };
    thirtyDayAvg: number;
    thirtyDayLate: number;
    trend: "up" | "down" | "flat";
  };
  monthly: {
    yearMonth: string;
    total: number;
    daily: number;
    home: number;
    daypass: number;
    night: number;
    minutesOut: number;
  };
  activePasses: {
    id: string;
    reason: string;
    from: string;
    to: string;
    status: string;
    qrCode: string;
  }[];
  lastScan: {
    direction: "IN" | "OUT";
    gateName: string;
    reason: string | null;
    timestamp: string;
  } | null;
  attendance: {
    pct: number;
    total: number;
    present: number;
    absent: number;
    unmarked: number;
    lastMonthPct: number | null;
    delta: number | null;
    upcoming: {
      date: string;
      subject: string;
      faculty: string;
      timeIn: string;
      timeOut: string;
    }[];
    activeLeave: { count: number; statuses: Record<string, number> } | null;
    condonation: { status: string; grounds: string; submittedPct: number } | null;
  };
}

// ── Types (mirror /api/hub/student response) ─────────────────────────────
interface HubData {
  persona: "hosteller" | "day_scholar";
  profile: {
    roll: string | null;
    year: number | null;
    section: string | null;
  } | null;
  attendance: { present: number; total: number };
  recentPasses: {
    ticket: string;
    reason: string;
    status: string;
    expected_return_at: string | null;
  }[];
  assignments: {
    title: string;
    due_at: string | null;
    status: string;
  }[];
  activeLockdowns: {
    scope_type: string;
    direction: string | null;
    public_message: string | null;
    expires_at: string | null;
  }[];
  partialErrors: string[];
}

// ── Helpers ───────────────────────────────────────────────────────────────
function fmtDate(v: string | null | undefined): string {
  if (!v) return "—";
  try {
    return new Date(v).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function emptyState(label: string): ReactNode {
  return (
    <p className="text-xs text-text-muted py-4 text-center">{label}</p>
  );
}

/** Minutes until "HH:MM" (today). Negative if already past. */
function minsUntil(hhmm: string): number {
  const target = new Date();
  const [h, m] = hhmm.split(":").map(Number);
  target.setHours(h, m, 0, 0);
  return Math.round((target.getTime() - Date.now()) / 60_000);
}

// ── Page ──────────────────────────────────────────────────────────────────
export default function StudentDashboardPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DashboardBody />
    </Suspense>
  );
}

function DashboardBody() {
  const { data: hubEn, loading, error, refresh } = useApiResource<{ data: HubData }>(
    "/api/hub/student",
    { ttlMs: 5 * 60_000 }
  );
  // Live gate/curfew/outing snapshot. Degrades gracefully: when this is null
  // (error / not loaded yet) the live strip renders a "no data" state, and
  // the primary identity/attendance still come from the hub above.
  const { data: dashEn, error: dashErr } = useApiResource<{ data: DashboardData }>(
    "/api/student/dashboard",
    { ttlMs: 5 * 60_000 }
  );
  const dash = dashEn?.data ?? null;
  // Next classes today (the "Active pass" card is replaced by this). One call;
  // the dashboard shows the next 3 with a countdown; the "see all" CTA deep-
  // links to /student/attendance where the full timetable + status colors live.
  const { data: attEn } = useApiResource<{
    data?: { nextClasses?: NextClass[]; flexibleToday?: NextClass[] };
  }>("/api/student/attendance/overview", { ttlMs: 5 * 60_000 });
  const nextClasses = (attEn?.data?.nextClasses ?? []).slice(0, 3);
  const flexibleToday = attEn?.data?.flexibleToday ?? [];
  const { data: catalogEn } = useApiResource<{
    data?: Catalog & { facilitiesConfig?: FacilitiesConfig };
  }>("/api/config/catalog", { ttlMs: 60 * 60_000 });
  // Real fee dues (self-scoped /api/student/fees) — drives the fees KPI + the
  // dues-breakdown infographic. No fabrication: null/empty renders a no-data state.
  const { data: feesEn, loading: feesLoading } = useApiResource<{
    data?: FeesShape;
  }>("/api/student/fees", { ttlMs: 5 * 60_000 });
  const fees = feesEn?.data ?? null;
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<"all" | "academics" | "campus" | "fees">(
    "all"
  );

  const hub = hubEn?.data;

  if (loading && !hub) {
    return (
      <div className="flex justify-center py-20">
        <Spinner size={28} />
      </div>
    );
  }

  if (error && !hub) {
    return (
      <div className="px-4 py-6 md:px-6 space-y-4">
        <AlertBanner
          title="Dashboard unavailable"
          body="We could not load your live status. Check your connection and retry — your data has not been lost."
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }

  const persona = hub?.persona ?? "day_scholar";
  const roll = hub?.profile?.roll ?? user?.uniqueId ?? null;
  const section = hub?.profile?.section;
  const year = hub?.profile?.year;

  const attTotal = hub?.attendance?.total ?? 0;
  const attPresent = hub?.attendance?.present ?? 0;
  const attPct = attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : null;
  const minPct = catalogEn?.data?.examEligibility?.eligibleMinPct ?? null;
  const attRisk =
    attPct !== null && minPct !== null && attPct < minPct ? "risk" : "ok";

  const lockdowns = (hub?.activeLockdowns ?? []).filter((l) =>
    l.public_message
  );
  const dueAssignments = (hub?.assignments ?? [])
    .filter((a) => a.status !== "DONE" && a.status !== "SUBMITTED")
    .slice(0, 5);
  const hasPartialErrors = (hub?.partialErrors?.length ?? 0) > 0;

  // ── Infographic inputs (read-only, derived from the same BFF payload) ──
  const allAssignments = hub?.assignments ?? [];
  const doneAssignments = allAssignments.filter((a) =>
    ["SUBMITTED", "GRADED", "DONE"].includes(a.status.toUpperCase()),
  ).length;
  const pendingAssignments = allAssignments.length - doneAssignments;
  const passes = hub?.recentPasses ?? [];
  const approvedPasses = passes.filter((p) =>
    p.status.toUpperCase().startsWith("APPROVED"),
  ).length;
  const movementBars = dash?.monthly
    ? [
        { label: "Home visits", value: dash.monthly.home, tone: "info" as const },
        { label: "Day passes", value: dash.monthly.daypass, tone: "warn" as const },
        { label: "Night outs", value: dash.monthly.night, tone: "danger" as const },
      ]
    : [];

  // ── KPI strip ──────────────────────────────────────────────────────────
  const kpis: {
    key: string;
    label: string;
    value: ReactNode;
    sub: string;
    tone: "ok" | "warn" | "critical" | "muted";
    group: "all" | "academics" | "campus" | "fees";
  }[] = [
    {
      key: "attendance",
      label: "Attendance",
      value: attPct !== null ? `${attPct}%` : "—",
      sub:
        attPct !== null && minPct !== null
          ? `${attPresent}/${attTotal} · minimum ${minPct}% for hall ticket`
          : attPct !== null
            ? `${attPresent}/${attTotal} sessions`
            : "No attendance sessions recorded yet",
      tone: attRisk === "risk" ? "critical" : "ok",
      group: "academics",
    },
    {
      key: "active-leave",
      label: "Active leave",
      value: dash?.attendance?.activeLeave?.count ? `${dash.attendance.activeLeave.count}` : "0",
      sub: dash?.attendance?.activeLeave?.count
        ? Object.entries(dash.attendance.activeLeave.statuses)
            .map(([k, v]) => `${k.replace(/_/g, " ").toLowerCase()}: ${v}`)
            .join(" · ")
        : "No pending hostel leave",
      tone: dash?.attendance?.activeLeave?.count ? "warn" : "muted",
      group: "campus",
    },
    {
      key: "condonation",
      label: "Condonation",
      value: dash?.attendance?.condonation ? dash.attendance.condonation.status.replace(/_/g, " ") : "None",
      sub: dash?.attendance?.condonation
        ? `${dash.attendance.condonation.grounds.toLowerCase()} · ${dash.attendance.condonation.submittedPct}%`
        : "No condonation filed",
      tone: dash?.attendance?.condonation
        ? dash.attendance.condonation.status === "APPROVED"
          ? "ok"
          : dash.attendance.condonation.status === "REJECTED"
            ? "critical"
            : "warn"
        : "muted",
      group: "academics",
    },
    {
      key: "due-today",
      label: "Due today",
      value: dueAssignments.length ? `${dueAssignments.length}` : "0",
      sub:
        dueAssignments.length
          ? `Top: ${dueAssignments[0].title}`
          : "No pending assignments",
      tone: dueAssignments.length ? "warn" : "muted",
      group: "academics",
    },
    {
      key: "next-class",
      label: "Next class",
      value: nextClasses.length ? `${nextClasses[0].subject ?? "P" + nextClasses[0].periodNo}` : "—",
      sub: nextClasses.length
        ? `in ${minsUntil(nextClasses[0].start)} min · ${nextClasses[0].start}`
        : "No classes scheduled today",
      tone: nextClasses.length ? "ok" : "muted",
      group: "academics",
    },
    {
      key: "lockdown",
      label: "Campus notice",
      value: lockdowns.length ? `${lockdowns.length}` : "None",
      sub:
        lockdowns[0]?.public_message?.slice(0, 60) || "No active lockdown notices",
      tone: lockdowns.length ? "critical" : "muted",
      group: "campus",
    },
    {
      key: "fees-due",
      label: "Fees due",
      value: fees && fees.netDue != null ? `₹${fees.netDue.toLocaleString("en-IN")}` : "—",
      sub: fees
        ? fees.netDue === 0
          ? "All dues cleared"
          : `Net of ₹${(fees.totalAid ?? 0).toLocaleString("en-IN")} aid`
        : "No fee data yet",
      tone: fees && fees.netDue && fees.netDue > 0 ? "warn" : "ok",
      group: "fees",
    },
  ];

  const visibleKpis = kpis.filter(
    (k) => tab === "all" || k.group === tab
  );

  return (
    <div className="px-4 py-6 md:px-6 space-y-6 min-w-0">
      {/* Identity strip */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            {user?.name ?? "Student"}
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            {roll ?? "No roll number linked"}
            {section ? ` · ${section}` : ""}
            {year ? ` · Year ${year}` : ""}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <AcademicDayStatus />
          <Badge variant={attRisk === "risk" ? "error" : "success"}>
            {attRisk === "risk" ? "Hall ticket at risk" : "Academic status clear"}
          </Badge>
        </div>
      </div>

      {/* Live attendance — faculty session check-in + post-session results.
          Self-contained: renders nothing when there is no open session and
          nothing unacknowledged. */}
      <StudentLiveAttendancePrompt />

      {/* Live presence strip — gate/curfew snapshot. Degrades gracefully: when
          the dashboard BFF has not resolved yet or errors, the strip is simply
          not rendered; the primary identity/attendance content above is never
          blocked. */}
      {dash && <LivePresenceStrip dash={dash} />}

      {/* Today at a Glance — correlates live gate scans with attendance + next
          class. The single most decision-relevant infographic: "where am I vs.
          where I should be." Every tile drills into the owning register. */}
      <TodayGlance
        lastScan={dash?.lastScan ?? null}
        attPct={attPct}
        nextClass={nextClasses[0] ?? null}
        minPct={minPct}
      />
      {!dash && dashErr && (
        <AlertBanner
          title="Live status unavailable"
          body="Your gate/curfew snapshot could not load. The rest of your dashboard is still showing real data."
          onRetry={() => window.location.reload()}
        />
      )}

      {/* Lockdown banner — critical, always on top */}
      {lockdowns.length > 0 && (
        <div className="rounded-md border border-action-warning/40 bg-action-warning/10 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-action-warning shrink-0" />
            <span className="text-sm font-medium text-text-primary">
              Campus notice active
            </span>
          </div>
          <ul className="space-y-1">
            {lockdowns.map((l, i) => (
              <li key={i} className="text-xs text-text-secondary">
                {l.public_message}
                {l.expires_at && (
                  <span className="text-text-muted">
                    {" "}· until {fmtDate(l.expires_at)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasPartialErrors && (
        <AlertBanner
          title="Partial data"
          body="Some sections could not load and are showing as 'no data'. Retry to refresh."
          onRetry={() => window.location.reload()}
        />
      )}

      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleKpis.map((k) => {
          const href =
            k.key === "attendance"
              ? "/student/attendance"
              : k.key === "due-today"
                ? "/student/today-class"
                : k.key === "next-class"
                  ? "/student/today-class"
                  : k.key === "lockdown"
                    ? "/student/notifications"
                    : k.key === "fees-due"
                      ? "/student/fees"
                      : null;

          const handleKpiClick = async () => {
            // Mark campus notices as seen when the Campus notice card is opened.
            if (k.key === "lockdown") {
              await fetch("/api/notifications/read-all", {
                method: "POST",
                headers: { ...getAuthHeaders() },
              }).catch(() => {});
            }
          };

          const inner = (
            <Card
              className="min-w-0 cursor-pointer transition-shadow hover:shadow-md"
              onClick={() => void handleKpiClick()}
            >
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-text-muted">
                  {k.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className={
                    k.tone === "critical"
                      ? "text-2xl font-bold text-action-danger"
                      : k.tone === "warn"
                        ? "text-2xl font-bold text-action-warning"
                        : "text-2xl font-bold text-text-primary"
                  }
                >
                  {k.value}
                </div>
                <p className="mt-1 text-xs text-text-muted">{k.sub}</p>
              </CardContent>
            </Card>
          );
          return href ? (
            <Link
              key={k.key}
              href={href}
              className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
              aria-label={k.label}
            >
              {inner}
            </Link>
          ) : (
            <div key={k.key}>{inner}</div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto -mx-1 px-1">
        {(
          [
            ["all", "All"],
            ["academics", "Academics"],
            ["campus", "Campus"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              "rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors " +
              (tab === key
                ? "bg-action-primary text-white"
                : "bg-surface-2 text-text-secondary hover:bg-surface-3")
            }
            aria-pressed={tab === key}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {(tab === "all" || tab === "academics") && (
          <>
            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-action-primary" />
                  Assignment deadline
                </CardTitle>
                <Link href="/student/assignments" className="text-xs text-action-primary hover:underline">
                  View all
                </Link>
              </CardHeader>
              <CardContent>
                {dueAssignments.length ? (
                  <ul className="space-y-2">
                    {dueAssignments.map((a, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <FileText className="w-4 h-4 text-text-muted shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="truncate text-text-primary">
                            {a.title}
                          </p>
                          <p className="text-xs text-text-muted">
                            {a.status === "SUBMITTED"
                              ? "Submitted"
                              : "Pending"}{" "}
                            · due {fmtDate(a.due_at)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  emptyState("No pending assignments.")
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <BookOpenCheck className="w-4 h-4 text-action-primary" />
                  Next exam
                </CardTitle>
                <Link href="/student/exams" className="text-xs text-action-primary hover:underline">
                  Exam centre
                </Link>
              </CardHeader>
              <CardContent>
                <NextExamInline />
              </CardContent>
            </Card>
          </>
        )}

        {(tab === "all" || tab === "campus") && (
          <>
            <Link
              href="/student/today-class"
              className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
              aria-label="View today's classes with topics, faculty and status colors"
            >
              <Card className="min-w-0 min-h-full">
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-action-primary" />
                    Next classes
                  </CardTitle>
                  <span className="text-xs text-action-primary inline-flex items-center gap-1">
                    Full schedule <ChevronRight className="w-3 h-3" />
                  </span>
                </CardHeader>
                <CardContent>
                  {nextClasses.length === 0 ? (
                    <div className="py-2 text-center">
                      <p className="text-xs text-text-muted">
                        {flexibleToday.length
                          ? "No regular classes — see flexible overrides below."
                          : "No classes or holiday today."}
                      </p>
                      {flexibleToday.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          {flexibleToday.map((f, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-2 rounded border border-border bg-bg-base px-2.5 py-1.5 text-xs"
                            >
                              <span className="text-action-warning font-medium">
                                {f.subject ?? "Flexible"}
                              </span>
                              <span className="text-text-muted">
                                {f.start}–{f.end} · {f.hall || "TBA"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {nextClasses.map((c, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2.5 rounded-lg border border-border bg-bg-base p-2.5"
                        >
                          <div
                            className={
                              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold " +
                              (i === 0
                                ? "bg-action-primary/15 text-action-primary"
                                : "bg-bg-surface text-text-secondary")
                            }
                          >
                            P{c.periodNo}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium text-text-primary truncate">
                                {c.subject ?? "Class"}
                              </p>
                              {i === 0 && minsUntil(c.start) > 0 && (
                                <span className="text-[10px] font-semibold text-action-primary shrink-0">
                                  in {minsUntil(c.start)} min
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-text-muted">
                              {c.start}–{c.end} · {c.hall || "TBA"} · {c.faculty}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>

            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-action-primary" />
                  Notices
                </CardTitle>
                <Link href="/student/notifications" className="text-xs text-action-primary hover:underline">
                  All notices
                </Link>
              </CardHeader>
              <CardContent>
                {lockdowns.length ? (
                  <ul className="space-y-2">
                    {lockdowns.map((l, i) => (
                      <li key={i} className="text-xs text-text-secondary">
                        {l.public_message}
                        {l.expires_at && (
                          <span className="text-text-muted">
                            {" "}· until {fmtDate(l.expires_at)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  emptyState("No campus notices right now.")
                )}
              </CardContent>
            </Card>
          </>
        )}

        {/* Fees — real dues infographic (no hardcoded amounts). Every bar drills
            into the /student/fees register that owns the number. */}
        {(tab === "all" || tab === "fees") && (
          <FeesDuesInfographic fees={fees} loading={feesLoading} />
        )}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        <QuickAction href="/student/attendance" label="Attendance">
          <CalendarDays className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/marks" label="Marks">
          <GraduationCap className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/session-overview" label="Session overview">
          <BookOpenCheck className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/session-distribution" label="Session distribution">
          <BarChart3 className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/attendance/dispute" label="File dispute">
          <AlertTriangle className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/permissions/new" label="Apply for leave">
          <FileText className="w-3.5 h-3.5" />
        </QuickAction>
        <QuickAction href="/student/profile" label="Profile & settings">
          <FileText className="w-3.5 h-3.5" />
        </QuickAction>
        <button
          onClick={() => {
            const auth = useAuthStore.getState();
            const roll = auth?.user?.uniqueId;
            if (roll) window.open(`/api/persons/${encodeURIComponent(roll)}/history/csv`, "_blank");
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-2 py-1.5 text-xs text-text-secondary hover:bg-surface-2 transition-colors"
        >
          <FileText className="w-3.5 h-3.5" />
          Export gate history CSV
        </button>
      </div>

      {/* Campus pulse — read-only infographics; every tile drills into the
          register that owns the number, so no chart is a dead end. */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          Campus pulse
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RingStat
            value={attPct ?? 0}
            label="Attendance"
            gatePct={minPct ?? undefined}
            tone={attRisk === "risk" ? "danger" : "ok"}
            href="/student/attendance"
            sub={
              attPct !== null
                ? `${attPresent}/${attTotal} sessions${minPct !== null ? ` · gate ${minPct}%` : ""}`
                : "No sessions recorded yet"
            }
          />
          <DonutStat
            label="Assignments"
            centerTop={allAssignments.length}
            centerBottom="tasks"
            href="/student/assignments"
            segments={[
              { label: "Done", value: doneAssignments, hex: "var(--action-success, #10b981)" },
              { label: "Pending", value: pendingAssignments, hex: "var(--action-warning, #f59e0b)" },
            ]}
            sub={
              allAssignments.length
                ? `${pendingAssignments} still to submit`
                : "No assignments posted"
            }
          />
          <DonutStat
            label="Gate passes"
            centerTop={passes.length}
            centerBottom="recent"
            href="/student/passes"
            segments={[
              { label: "Approved", value: approvedPasses, hex: "var(--action-success, #10b981)" },
              { label: "Other", value: passes.length - approvedPasses, hex: "var(--action-info, #6366f1)" },
            ]}
            sub={
              passes.length
                ? `${approvedPasses} active right now`
                : "No passes in your wallet"
            }
          />
          <BarList
            label="Campus movement · this month"
            href="/student/history"
            items={movementBars}
            emptyLabel="No gate movement recorded this month."
          />
        </div>
      </section>

      <DrillDownNav
        title="Keep going"
        links={[
          { href: "/student/academics", label: "Academics", desc: "Marks, attendance and exam readiness" },
          { href: "/student/today-class", label: "Today's classes", desc: "Periods, faculty and status" },
          { href: "/student/history", label: "Gate history", desc: "Every scan in and out" },
          { href: "/student/passes", label: "Gate passes", desc: "Active passes and QR" },
          { href: "/student/fees", label: "Fees & dues", desc: "Balances and receipts" },
          { href: "/student/notifications", label: "Notices", desc: "Campus announcements" },
        ]}
      />
    </div>
  );
}

// ── Live presence strip (gate + curfew snapshot, from /api/student/dashboard) ─
function LivePresenceStrip({ dash }: { dash: DashboardData }) {
  const inCampus = dash.lastScan ? dash.lastScan.direction === "IN" : null;
  const lastGate = dash.lastScan?.gateName ?? "—";
  const lastAt = dash.lastScan
    ? new Date(dash.lastScan.timestamp).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
  const curfew = dash.curfew?.today?.score ?? null;
  const trend = dash.curfew?.trend ?? "flat";

  return (
    <div className="flex flex-wrap gap-3 rounded-md border border-border bg-bg-surface p-3 text-xs">
      <div className="flex items-center gap-2">
        <span
          className={
            "inline-block h-2.5 w-2.5 rounded-full " +
            (inCampus === true
              ? "bg-action-success"
              : inCampus === false
                ? "bg-action-warning"
                : "bg-bg-surface")
          }
        />
        <span className="text-text-secondary">
          {inCampus === null
            ? "Gate status unknown"
            : inCampus
              ? "On campus"
              : "Off campus"}
        </span>
        <span className="text-text-muted">
          · last scan {lastGate} {lastAt}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 text-text-muted" />
        <span className="text-text-secondary">
          Curfew {curfew !== null ? `${curfew}/100` : "no data"}
        </span>
        {trend === "down" && (
          <span className="text-action-warning">· trending down</span>
        )}
      </div>
      <div className="ml-auto">
        <Link
          href="/student/today-class"
          className="text-action-primary hover:underline"
        >
          See today&apos;s classes →
        </Link>
      </div>
    </div>
  );
}

// ── Inline widgets (second fetch, lazy-rendered) ─────────────────────────
function NextExamInline() {
  const { data, loading } = useApiResource<{
    data: { date: string; label: string; subject: string | null } | null;
  }>("/api/student/next-exam", { ttlMs: 10 * 60_000 });

  if (loading && !data) return <Spinner size={16} />;
  const exam = data?.data;
  if (!exam) return emptyState("No exam scheduled in the current window.");
  return (
    <div className="space-y-1">
      <p className="text-lg font-semibold text-text-primary">
        {exam.label}
      </p>
      <p className="text-xs text-text-muted">
        {exam.subject ? `${exam.subject} · ` : ""}
        {fmtDate(exam.date)}
      </p>
    </div>
  );
}



interface FeesShape {
  totalDue: number | null;
  netDue: number | null;
  totalAid?: number;
  items?: {
    feeType: string;
    amount: number | null;
    paid: number | null;
    status: string;
    dueDate?: string | null;
    receiptNo?: string | null;
  }[];
  aid?: { scheme: string; amount: number; status: string }[];
}

function FeesDuesInfographic({
  fees,
  loading,
}: {
  fees: FeesShape | null;
  loading: boolean;
}) {
  // Per-fee-type outstanding dues (amount - paid, floored at 0) for unpaid rows.
  const data = (fees?.items ?? [])
    .filter((i) => i.status !== "PAID" && i.status !== "WAIVED")
    .map((i) => ({
      name: i.feeType,
      due: Math.max(0, (i.amount ?? 0) - (i.paid ?? 0)),
      total: i.amount ?? 0,
    }))
    .filter((d) => d.due > 0 || d.total > 0);

  const inr = (n: number | null | undefined) =>
    n == null ? "—" : `₹${n.toLocaleString("en-IN")}`;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Wallet className="w-4 h-4 text-action-primary" />
          Fee dues
        </CardTitle>
        <Link
          href="/student/fees"
          className="text-xs text-action-primary hover:underline"
        >
          Manage dues
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Headline numbers */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md border border-border bg-bg-base p-2">
            <div className="text-lg font-bold text-text-primary">
              {inr(fees?.totalDue)}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-text-muted">
              Total due
            </div>
          </div>
          <div className="rounded-md border border-border bg-bg-base p-2">
            <div className="text-lg font-bold text-emerald-600">
              {inr(fees?.totalAid)}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-text-muted">
              Aid applied
            </div>
          </div>
          <div className="rounded-md border border-border bg-bg-base p-2">
            <div
              className={
                "text-lg font-bold " +
                (fees?.netDue && fees.netDue > 0
                  ? "text-action-warning"
                  : "text-emerald-600")
              }
            >
              {inr(fees?.netDue)}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-text-muted">
              Net to pay
            </div>
          </div>
        </div>

        {/* Dues-by-type bar chart (real recharts, responsive) */}
        {loading ? (
          <div className="flex h-32 items-center justify-center text-xs text-text-muted">
            <Spinner size={14} /> <span className="ml-2">Loading dues…</span>
          </div>
        ) : data.length > 0 ? (
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
              >
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "var(--text-muted, #94a3b8)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--text-muted, #94a3b8)" }}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                  tickFormatter={(v: number) => `₹${(v / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148,163,184,0.08)" }}
                  contentStyle={{
                    fontSize: 11,
                    borderRadius: 8,
                    border: "1px solid var(--border, #e2e8f0)",
                    background: "var(--bg-surface, #fff)",
                    color: "var(--text-primary, #0f172a)",
                  }}
                />
                <Bar dataKey="due" radius={[4, 4, 0, 0]} maxBarSize={38}>
                  {data.map((d, i) => (
                    <Cell
                      key={i}
                      fill={d.due > 0 ? "var(--action-primary, #4f46e5)" : "#22c55e"}
                      opacity={d.due > 0 ? 1 : 0.5}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="rounded-md border border-border bg-bg-base p-4 text-center">
            <p className="text-xs text-text-muted">
              {fees && fees.netDue === 0
                ? "All fee dues are cleared. 🎉"
                : "No pending fee items."}
            </p>
          </div>
        )}

        {/* Aid schemes, if any */}
        {fees?.aid && fees.aid.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Aid / scholarship schemes
            </p>
            {fees.aid.map((a, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-md border border-border bg-bg-base px-2.5 py-1.5 text-xs"
              >
                <span className="text-text-primary">{a.scheme}</span>
                <span className="flex items-center gap-2">
                  <span className="text-text-secondary">{inr(a.amount)}</span>
                  <Badge variant={a.status === "APPROVED" ? "success" : "error"}>
                    {a.status}
                  </Badge>
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TodayGlance({
  lastScan,
  attPct,
  nextClass,
  minPct,
}: {
  lastScan: DashboardData["lastScan"];
  attPct: number | null;
  nextClass: NextClass | null;
  minPct: number | null;
}) {
  // Derive a "presence state" from the last gate scan direction.
  const presence: "IN" | "OUT" | "UNKNOWN" = lastScan
    ? lastScan.direction === "IN"
      ? "IN"
      : "OUT"
    : "UNKNOWN";

  const tiles = [
    {
      key: "presence",
      label: "On campus now",
      value:
        presence === "UNKNOWN" ? "Unknown" : presence === "IN" ? "Yes" : "No",
      sub:
        lastScan
          ? `Last ${lastScan.direction} · ${lastScan.gateName} · ${new Date(lastScan.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
          : "No recent gate scan",
      tone: presence === "UNKNOWN" ? "muted" : presence === "IN" ? "ok" : "warn",
      href: "/student/history",
      linkLabel: "Gate history",
    },
    {
      key: "attendance",
      label: "Attendance",
      value: attPct != null ? `${attPct}%` : "—",
      sub:
        minPct != null
          ? attPct != null && attPct < minPct
            ? `Below ${minPct}% hall-ticket gate`
            : `Above ${minPct}% gate`
          : "No threshold set",
      tone: attPct != null && minPct != null && attPct < minPct ? "critical" : "ok",
      href: "/student/attendance",
      linkLabel: "Attendance",
    },
    {
      key: "next-class",
      label: "Next class",
      value: nextClass ? (nextClass.subject ?? "P" + nextClass.periodNo) : "None",
      sub: nextClass
        ? `${nextClass.start} · ${nextClass.hall || "TBA"}`
        : "No class scheduled",
      tone: nextClass ? "ok" : "muted",
      href: "/student/today-class",
      linkLabel: "Today's classes",
    },
  ] as const;

  return (
    <section className="space-y-2" aria-label="Today at a glance">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-muted">
          Today at a glance
        </h2>
        <span className="text-[10px] text-text-muted">
          Gate ↔ attendance, live
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className="group block rounded-lg border border-border bg-bg-elevated p-3 transition-colors hover:border-action-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                {t.label}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-text-muted opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <div
              className={
                "mt-1 text-2xl font-bold " +
                (t.tone === "critical"
                  ? "text-action-danger"
                  : t.tone === "warn"
                    ? "text-action-warning"
                    : t.tone === "ok"
                      ? "text-text-primary"
                      : "text-text-muted")
              }
            >
              {t.value}
            </div>
            <p className="mt-0.5 truncate text-xs text-text-muted">{t.sub}</p>
            <p className="mt-1 text-[11px] font-medium text-action-primary">
              {t.linkLabel} →
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

function QuickAction({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
    >
      {children}
      {label}
    </Link>
  );
}

function AlertBanner({
  title,
  body,
  onRetry,
}: {
  title: string;
  body: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-action-danger mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text-primary">{title}</p>
          <p className="text-xs text-text-secondary mt-0.5">{body}</p>
          {onRetry && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={onRetry}
            >
              Retry
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
