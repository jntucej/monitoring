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
  messDailyRateInr: number;
  messRebateMinConsecutiveDays: number;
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
  };
}

// ── Types (mirror /api/hub/student response) ─────────────────────────────
interface HubData {
  persona: "hosteller" | "day_scholar";
  profile: {
    roll: string | null;
    hostelBlock: string | null;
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
  const hostelBlock = hub?.profile?.hostelBlock;
  const isHosteller = persona === "hosteller";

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

  // ── Hosteller-only derived values (day scholars render nothing extra) ──
  const curfewScore = dash?.curfew?.today?.score ?? null;
  const curfewLate = dash?.curfew?.today?.late ?? 0;
  const curfewTime = catalogEn?.data?.facilitiesConfig?.curfewTime ?? null;
  const messRate = catalogEn?.data?.facilitiesConfig?.messDailyRateInr ?? null;
  const messRebateDays =
    catalogEn?.data?.facilitiesConfig?.messRebateMinConsecutiveDays ?? null;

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
            {isHosteller
              ? ` · Hosteller${hostelBlock ? ` (${hostelBlock})` : ""}`
              : " · Day scholar"}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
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
      {!dash && dashErr && (
        <AlertBanner
          title="Live status unavailable"
          body="Your gate/curfew snapshot could not load. The rest of your dashboard is still showing real data."
          onRetry={() => window.location.reload()}
        />
      )}

      {/* Hosteller-only section: curfew compliance + mess status. Day
          scholars have no hostel/mess, so this block is conditionally
          rendered (no fake empty cards for them). */}
      {isHosteller && (
        <HostellerSection
          curfewScore={curfewScore}
          curfewLate={curfewLate}
          curfewTime={curfewTime}
          messRate={messRate}
          messRebateDays={messRebateDays}
          lastScan={dash?.lastScan}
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
            ["fees", "Fees"],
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

        {(tab === "all" || tab === "fees") && (
          <Card className="min-w-0">
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Wallet className="w-4 h-4 text-action-primary" />
                Fees &amp; aid
              </CardTitle>
              <Link href="/student/fees" className="text-xs text-action-primary hover:underline">
                Full statement
              </Link>
            </CardHeader>
            <CardContent>
              <FeesInline />
            </CardContent>
          </Card>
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
          <Wallet className="w-3.5 h-3.5" />
        </QuickAction>
      </div>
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

// ── Hosteller-only section: curfew + mess + outing summary ────────────────
function HostellerSection({
  curfewScore,
  curfewLate,
  curfewTime,
  messRate,
  messRebateDays,
  lastScan,
}: {
  curfewScore: number | null;
  curfewLate: number;
  curfewTime: string | null;
  messRate: number | null;
  messRebateDays: number | null;
  lastScan: DashboardData["lastScan"] | null | undefined;
}) {
  // Curfew tone: >=90 ok, 75–89 warn, <75 critical. "No data" when null.
  const curfewTone =
    curfewScore === null
      ? "muted"
      : curfewScore >= 90
        ? "ok"
        : curfewScore >= 75
          ? "warn"
          : "critical";

  const messBill = useApiResource<{
    data: { month: string; mealRateInr: number; totalServed: number; totalAmount: number };
  }>("/api/student/mess-bill", { ttlMs: 10 * 60_000 });
  const bill = messBill.data?.data;

  return (
    <section aria-label="Hostel & mess" className="rounded-lg border border-border bg-bg-surface p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-text-primary">Hostel &amp; Mess</h2>
        <Link
          href="/student/hostel-mess"
          className="text-xs text-action-primary hover:underline"
        >
          Open hostel dashboard →
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {/* Curfew compliance */}
        <div className="rounded-md border border-border bg-bg-base p-3">
          <p className="text-[11px] font-medium text-text-muted">Curfew</p>
          <p
            className={
              "text-xl font-bold " +
              (curfewTone === "critical"
                ? "text-action-danger"
                : curfewTone === "warn"
                  ? "text-action-warning"
                  : "text-text-primary")
            }
          >
            {curfewScore !== null ? `${curfewScore}/100` : "—"}
          </p>
          <p className="text-xs text-text-muted mt-0.5">
            {curfewLate > 0 ? `${curfewLate} late return${curfewLate === 1 ? "" : "s"}` : "On time"}
            {curfewTime ? ` · limit ${curfewTime}` : ""}
          </p>
        </div>

        {/* Mess bill */}
        <div className="rounded-md border border-border bg-bg-base p-3">
          <p className="text-[11px] font-medium text-text-muted">Mess bill</p>
          {bill ? (
            <>
              <p className="text-xl font-bold text-text-primary">
                ₹{bill.totalAmount.toLocaleString("en-IN")}
              </p>
              <p className="text-xs text-text-muted mt-0.5">
                {bill.totalServed} meals served · {bill.month}
                {messRate !== null ? ` · ₹${messRate}/meal` : ""}
              </p>
            </>
          ) : (
            <p className="text-sm text-text-muted py-2">No mess records yet.</p>
          )}
          {messRebateDays != null && (
            <Link
              href="/student/mess-bill"
              className="mt-1 inline-block text-[11px] text-action-primary hover:underline"
            >
              Rebate after {messRebateDays} consecutive days →
            </Link>
          )}
        </div>

        {/* Last gate scan */}
        <div className="rounded-md border border-border bg-bg-base p-3">
          <p className="text-[11px] font-medium text-text-muted">Last gate scan</p>
          {lastScan ? (
            <>
              <p className="text-lg font-semibold text-text-primary">
                {lastScan.direction === "IN" ? "In" : "Out"}
              </p>
              <p className="text-xs text-text-muted mt-0.5">
                {lastScan.gateName} ·{" "}
                {new Date(lastScan.timestamp).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </>
          ) : (
            <p className="text-sm text-text-muted py-2">No scan recorded.</p>
          )}
        </div>
      </div>
    </section>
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

function FeesInline() {
  const { data, loading } = useApiResource<{ data: FeesShape }>(
    "/api/student/fees",
    { ttlMs: 10 * 60_000 }
  );

  if (loading && !data) return <Spinner size={16} />;
  const fees = data?.data;
  if (!fees) return emptyState("No fee records yet.");
  const inr = (n: number) => `₹${(n ?? 0).toLocaleString("en-IN")}`;
  const netDue = fees.netDue ?? 0;
  const totalDue = fees.totalDue ?? 0;
  const open = (fees.items ?? []).filter(
    (i) => i.status !== "PAID" && i.status !== "WAIVED"
  );
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <div>
          <p className="text-xs text-text-muted">Outstanding</p>
          <p
            className={
              "text-lg font-semibold " +
              (netDue > 0 ? "text-action-danger" : "text-text-primary")
            }
          >
            {inr(netDue)}
          </p>
        </div>
        {totalDue === 0 && netDue === 0 && (
          <Badge variant="success">All clear</Badge>
        )}
      </div>
      {open.length ? (
        <ul className="space-y-1.5">
          {open.slice(0, 4).map((i, idx) => (
            <li key={idx} className="flex justify-between text-xs">
              <span className="text-text-secondary">
                {i.feeType} ·{" "}
                {i.status === "PARTIAL" ? "partly paid" : "due"}
              </span>
              <span className="text-text-primary">
                {inr(Math.max(0, (i.amount ?? 0) - (i.paid ?? 0)))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        emptyState("Nothing outstanding.")
      )}
    </div>
  );
}

interface FeesShape {
  totalDue: number | null;
  netDue: number | null;
  items?: { feeType: string; amount: number | null; paid: number | null; status: string }[];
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
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
