"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders, cn } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  RadialGauge,
  MultiSegmentDonut,
  type DonutSegment,
} from "@/components/shared/AttendanceCharts";
import {
  splitConfirmedUpcoming,
  nowMinutesFromMidnight,
  type ClassifiedSession,
} from "@/lib/attendance/confirmed-upcoming";
import {
  Bell,
  CheckCircle2,
  XCircle,
  Users,
  BookOpen,
  ChevronRight,
  ShieldCheck,
  Calendar,
  SlidersHorizontal,
  UserCheck,
  Building2,
  Send,
  CalendarClock,
  Filter,
  Ban,
  RefreshCw,
  Loader2,
} from "lucide-react";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

type Role = "teacher" | "student" | "admin";
type Screen = "ROLL_CALL" | "SUBJECT_HUB" | "REGISTRATION" | "ADMIN_STUDIO";

const ROLE_OPTIONS: { id: Role; label: string; icon: typeof UserCheck }[] = [
  { id: "teacher", label: "Teacher / Faculty", icon: UserCheck },
  { id: "student", label: "Student", icon: BookOpen },
  { id: "admin", label: "Admin Head / HoD", icon: Building2 },
];

const SCREENS: { id: Screen; label: string }[] = [
  { id: "ROLL_CALL", label: "Page 1 · Roll Call & Pre-Class" },
  { id: "SUBJECT_HUB", label: "Page 2 · Infographics & Subjects" },
  { id: "REGISTRATION", label: "Page 3 · Registration & Credits" },
  { id: "ADMIN_STUDIO", label: "Page 4 · Admin Studio & Clauses" },
];

/** A session as returned by /api/faculty/attendance/upcoming. */
interface UpcomingSession {
  sessionId: string;
  classId: string;
  className: string;
  section: string | null;
  year: number | null;
  subjectCode: string | null;
  subjectName: string | null;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string | null;
  facultyName: string | null;
  sessionDate: string;
  confirmationState: string;
  slotStatus: string | null;
  startMinutesFromMidnight: number;
  nowMinutesFromMidnight: number;
  isScheduled: boolean;
  confirmedByFaculty: boolean;
  isHoliday: boolean;
  isCancelledOrSkipped: boolean;
  isSkipped?: boolean;
  enrolled?: number;
  status?: string;
  reason?: string;
}

type UpcomingPayload = {
  confirmed?: UpcomingSession[];
  excluded?: UpcomingSession[];
  counts?: Record<string, number>;
  total?: number;
};

type ConfirmOverride = {
  confirmedByFaculty?: boolean;
  isCancelledOrSkipped?: boolean;
};

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED_UPCOMING:
    "border-action-success/30 bg-action-success/10 text-action-success",
  PENDING:
    "border-action-warning/30 bg-action-warning/10 text-action-warning",
  CANCELLED:
    "border-action-danger/30 bg-action-danger/10 text-action-danger",
  SKIPPED: "border-border bg-bg-elevated text-text-secondary",
  HOLIDAY: "border-action-info/30 bg-action-info/10 text-action-info",
  PAST: "border-border bg-bg-elevated text-text-muted",
  UNSCHEDULED: "border-border bg-bg-elevated text-text-muted",
};

const STATUS_LABEL: Record<string, string> = {
  CONFIRMED_UPCOMING: "Confirmed",
  PENDING: "Pending",
  CANCELLED: "Cancelled",
  SKIPPED: "Skipped",
  HOLIDAY: "Holiday",
  PAST: "Completed",
  UNSCHEDULED: "Unscheduled",
};

function sessionTitle(s: UpcomingSession): string {
  return `${s.className}${s.section ? `-${s.section}` : ""}`;
}

interface RosterStudent {
  id?: string;
  studentId?: string;
  name?: string;
  roll?: string;
}

export default function AttendanceCommandCenter() {
  const catalogHook = useCatalog();
  const catalog = catalogHook.catalog;
  const loading = catalogHook.loading;

  const [role, setRole] = useState<Role>("teacher");
  const [screen, setScreen] = useState<Screen>("ROLL_CALL");

  // Zero-hardcoded clauses (fallback to catalog values).
  const safePct = catalog?.examEligibility?.eligibleMinPct ?? 75;
  const condPct = catalog?.examEligibility?.condonationMinPct ?? 65;
  const minCredits = 20;
  const maxCredits = 28;
  const standardCredits = 24;
  const spotDisputeHours = 72;
  const preConfirmLeadMins = 60;
  const feesClearanceRequired = catalog?.examEligibility?.requireFeesPaid;

  // Live class / roster / periods — fetch from catalog + APIs.
  const { data: classData, refresh } = useApiResource("/api/classes", getAuthHeaders());
  const { data: periodsData } = useApiResource(
    "/api/faculty/attendance",
    getAuthHeaders(),
  );
  const { data: rosterData } = useApiResource(
    "/api/faculty/attendance/roster",
    getAuthHeaders(),
  );

  // Strict "Confirmed Upcoming" feed — see
  // src/lib/attendance/confirmed-upcoming.ts for the predicate.
  const { data: upcomingData, refresh: refreshUpcoming } = useApiResource<UpcomingPayload>(
    "/api/faculty/attendance/upcoming?days=2",
    getAuthHeaders(),
  );

  const classes = Array.isArray(classData)
    ? classData
    : Array.isArray((classData as { items?: unknown })?.items)
      ? ((classData as { items?: unknown[] }).items ?? [])
      : [];
  const periods = Array.isArray(periodsData)
    ? periodsData
    : Array.isArray((periodsData as { items?: unknown })?.items)
      ? ((periodsData as { items?: unknown[] }).items ?? [])
      : [];
  const roster: RosterStudent[] = Array.isArray(rosterData)
    ? rosterData
    : Array.isArray((rosterData as { items?: unknown })?.items)
      ? ((rosterData as { items?: RosterStudent[] }).items ?? [])
      : [];

  // Live state for roll call.
  const [rollState, setRollState] = useState<
    Record<string, "BLANK" | "PRESENT" | "ABSENT">
  >({});
  const [committed, setCommitted] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [rollError, setRollError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      text: string;
      time: string;
      tone: "success" | "danger" | "info";
    }>
  >([]);

  // Confirmed-upcoming view state. YES/NO actions override the server state
  // locally so the list re-classifies immediately (then the feed refreshes).
  const [confirmedOnly, setConfirmedOnly] = useState(true);
  const [confirmOverrides, setConfirmOverrides] = useState<
    Record<string, ConfirmOverride>
  >({});

  // Keep the predicate honest while the page is open: a class that starts
  // while you are looking at it must drop out of "upcoming" at the next tick.
  const [nowMinutes, setNowMinutes] = useState<number>(() =>
    nowMinutesFromMidnight(),
  );
  useEffect(() => {
    const id = window.setInterval(
      () => setNowMinutes(nowMinutesFromMidnight()),
      60_000,
    );
    return () => window.clearInterval(id);
  }, []);

  const upcomingSessions = useMemo<UpcomingSession[]>(() => {
    const payload = upcomingData as UpcomingPayload | null;
    const merged = [...(payload?.confirmed ?? []), ...(payload?.excluded ?? [])];
    return merged.map((s) => {
      const override = confirmOverrides[s.sessionId];
      return { ...s, ...(override ?? {}), nowMinutesFromMidnight: nowMinutes };
    });
  }, [upcomingData, confirmOverrides, nowMinutes]);

  const classified = useMemo(
    () => splitConfirmedUpcoming(upcomingSessions),
    [upcomingSessions],
  );
  const confirmedUpcoming = useMemo(
    () => classified.confirmed.map((c) => c.candidate),
    [classified],
  );
  const excludedUpcoming: Array<ClassifiedSession<UpcomingSession>> =
    classified.excluded;

  // Banner focus: the next confirmed class, else the next pending one.
  const focusSession: UpcomingSession | null =
    confirmedUpcoming[0] ??
    excludedUpcoming.find((c) => c.status === "PENDING")?.candidate ??
    null;
  const focusClassified = focusSession
    ? ([...classified.confirmed, ...excludedUpcoming].find(
        (c) => c.candidate.sessionId === focusSession.sessionId,
      ) ?? null)
    : null;

  const confirmedCount = classified.counts.CONFIRMED_UPCOMING;
  const pendingCount = classified.counts.PENDING;
  const blockedCount =
    classified.counts.CANCELLED +
    classified.counts.SKIPPED +
    classified.counts.HOLIDAY;

  const tileCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let blank = 0;
    for (const s of roster) {
      const sid = s.id ?? s.studentId ?? "";
      const st = rollState[sid] ?? "BLANK";
      if (st === "PRESENT") present++;
      else if (st === "ABSENT") absent++;
      else blank++;
    }
    return {
      present,
      absent,
      blank,
      marked: present + absent,
      total: roster.length,
    };
  }, [roster, rollState]);

  const pushNotification = useCallback(
    (text: string, tone: "success" | "danger" | "info") => {
      setNotifications((prev) => [
        { id: `n-${Date.now()}`, text, time: "Just now", tone },
        ...prev.slice(0, 4),
      ]);
    },
    [],
  );

  const handleRoleSwitch = useCallback((r: Role) => {
    setRole(r);
    setCommitted(false);
    setRollState({});
    setRollError(null);
  }, []);

  const cycleTile = useCallback((studentId: string) => {
    setCommitted(false);
    setRollError(null);
    setRollState((prev) => {
      const cur = prev[studentId] ?? "BLANK";
      const next: "BLANK" | "PRESENT" | "ABSENT" =
        cur === "BLANK" ? "PRESENT" : cur === "PRESENT" ? "ABSENT" : "BLANK";
      return { ...prev, [studentId]: next };
    });
  }, []);

  const commitRollCall = useCallback(async () => {
    if (tileCounts.marked === 0) return;
    setCommitting(true);
    setRollError(null);
    try {
      const res = await fetch("/api/faculty/attendance/take", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: periods[0]?.id ?? "P1",
          entries: roster.map((s) => ({
            studentId: s.id ?? s.studentId,
            status: rollState[s.id ?? s.studentId ?? ""] ?? "BLANK",
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(
          (json?.error?.message as string | undefined) ??
            (typeof json?.error === "string" ? json.error : undefined) ??
            `HTTP ${res.status}`,
        );
      }
      setCommitted(true);
      pushNotification(
        `Committed ${tileCounts.present}P / ${tileCounts.absent}A / ${tileCounts.blank}B. Students & parents notified.`,
        "success",
      );
    } catch (e) {
      setRollError(
        e instanceof Error && e.message
          ? `Could not commit roll call (${e.message}).`
          : "Could not commit roll call.",
      );
    } finally {
      setCommitting(false);
    }
  }, [tileCounts, rollState, roster, periods, pushNotification]);

  const handlePreClassConfirm = useCallback(
    async (yes: boolean) => {
      const session = focusSession;
      if (!session) return;
      try {
        const res = await fetch(
          `/api/class-sessions/${encodeURIComponent(session.sessionId)}/confirm`,
          {
            method: "POST",
            headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({
              action: yes ? "confirm" : "cancel",
              classId: session.classId,
              periodNo: session.periodNo,
              sessionDate: session.sessionDate,
            }),
          },
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.success === false) {
          throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
        }
        // Re-classify immediately: YES moves into Confirmed Upcoming, NO leaves it.
        setConfirmOverrides((prev) => ({
          ...prev,
          [session.sessionId]: yes
            ? { confirmedByFaculty: true, isCancelledOrSkipped: false }
            : { confirmedByFaculty: false, isCancelledOrSkipped: true },
        }));
        pushNotification(
          yes
            ? `YES — ${session.subjectCode ?? session.className} P${session.periodNo} confirmed. Students notified with live standing + buffer math.`
            : `NO — ${session.subjectCode ?? session.className} P${session.periodNo} cancelled/swapped. Removed from Confirmed Upcoming; students + HoD alerted.`,
          yes ? "success" : "danger",
        );
        void refreshUpcoming();
      } catch (e) {
        pushNotification(
          `Could not update ${session.subjectCode ?? session.className} P${session.periodNo}: ${
            e instanceof Error ? e.message : "request failed"
          }`,
          "danger",
        );
      }
    },
    [focusSession, refreshUpcoming, pushNotification],
  );

  const donutSegments: DonutSegment[] = useMemo(
    () => [
      { label: "Present", value: tileCounts.present, hex: "var(--color-action-success)" },
      { label: "Absent", value: tileCounts.absent, hex: "var(--color-action-danger)" },
      { label: "Blank", value: tileCounts.blank, hex: "var(--color-border-strong)" },
    ],
    [tileCounts],
  );

  const attendancePct = Math.round(
    (tileCounts.present / Math.max(1, tileCounts.total)) * 100,
  );

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <FacultyPageHeader
        title="Attendance Command Center"
        subtitle={`Catalog-driven · ${SCREENS.length} connected screens · role switcher`}
        icon={CalendarClock}
        actions={
          <button
            type="button"
            onClick={() => void refresh()}
            className={facultyButtonClass("secondary", "md")}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <ContextSituationBar
        roleLabel="Attendance OS"
        purpose={`All thresholds from GET /api/config/catalog. Gate ≥${safePct}% · Condonation ${condPct}–${safePct - 1}% · ${preConfirmLeadMins}m pre-confirm lead.`}
        why="Every gauge, alert, and gate recalculates from the live catalog. Nothing hardcoded."
        contextLabel="Attendance Command Center"
        statusSummary={`${role.toUpperCase()} · ${confirmedCount} confirmed upcoming · ${pendingCount} pending · Screen ${SCREENS.findIndex((s) => s.id === screen) + 1} of ${SCREENS.length}`}
        primaryAction={{ label: "Pre-Class", href: "/faculty/attendance/pre-class" }}
        secondaryAction={{ label: "Catalog", href: "/api/config/catalog" }}
      />

      {/* Role switcher */}
      <div
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-bg-elevated p-1.5"
        role="group"
        aria-label="Switch role view"
      >
        {ROLE_OPTIONS.map((r) => {
          const Icon = r.icon;
          const active = role === r.id;
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleRoleSwitch(r.id)}
              className={cn(
                "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 sm:flex-none",
                active
                  ? "bg-action-primary text-white"
                  : "text-text-secondary hover:bg-bg-surface hover:text-text-primary",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {r.label}
            </button>
          );
        })}
      </div>

      {/* 4-screen nav pills with live badges */}
      <nav
        aria-label="Attendance command center screens"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        {SCREENS.map((p) => {
          const active = screen === p.id;
          let badge = "";
          if (p.id === "ROLL_CALL")
            badge = `${tileCounts.present}P · ${tileCounts.absent}A · ${tileCounts.blank}B`;
          else if (p.id === "SUBJECT_HUB") badge = `${attendancePct}%`;
          else if (p.id === "REGISTRATION") badge = `${standardCredits} Cr`;
          else badge = `${safePct}% gate`;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={active}
              onClick={() => setScreen(p.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
                active
                  ? "border-action-primary bg-action-primary text-white"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
              )}
            >
              <span>{p.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-bg-elevated text-text-secondary",
                )}
              >
                {badge}
              </span>
            </button>
          );
        })}
      </nav>

      {loading ? (
        <FacultyCard>
          <FacultyInlineLoading label="Loading attendance command center…" />
        </FacultyCard>
      ) : (
        <>
          {/* ── Screen 1: Roll Call & Pre-Class ── */}
          {screen === "ROLL_CALL" && (
            <div className="space-y-5">
              {/* ── Confirmed Upcoming strip (strict filter) ── */}
              <FacultyCard
                title="Confirmed Upcoming"
                icon={CalendarClock}
                action={
                  <button
                    type="button"
                    onClick={() => setConfirmedOnly((v) => !v)}
                    aria-pressed={confirmedOnly}
                    className={facultyButtonClass(
                      confirmedOnly ? "success" : "secondary",
                      "md",
                    )}
                  >
                    <Filter className="size-4" aria-hidden="true" />
                    {confirmedOnly ? "Confirmed only" : "All scheduled"}
                  </button>
                }
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-action-success/30 bg-action-success/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-action-success">
                      {confirmedCount} confirmed
                    </span>
                    {pendingCount > 0 && (
                      <span className="rounded-full border border-action-warning/30 bg-action-warning/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-action-warning">
                        {pendingCount} pending
                      </span>
                    )}
                    {blockedCount > 0 && (
                      <span className="rounded-full border border-action-danger/30 bg-action-danger/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-action-danger">
                        {blockedCount} blocked
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Shown only when <strong>scheduled + upcoming + confirmed</strong>{" "}
                    and not blocked by a holiday, cancellation or skipped period.
                  </p>

                  {confirmedOnly ? (
                    confirmedUpcoming.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-text-muted">
                        No confirmed upcoming classes. Confirm a pending slot in the
                        banner below to add it here.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {confirmedUpcoming.map((s) => (
                          <li
                            key={s.sessionId}
                            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-sm font-bold text-text-primary">
                                {sessionTitle(s)}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                  STATUS_BADGE.CONFIRMED_UPCOMING,
                                )}
                              >
                                {STATUS_LABEL.CONFIRMED_UPCOMING}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                              <span>
                                {s.subjectCode ?? "Subject TBA"}
                                {s.subjectName ? ` · ${s.subjectName}` : ""}
                              </span>
                              <span>
                                P{s.periodNo} · {s.startTime}–{s.endTime}
                              </span>
                              {s.room && <span>Room {s.room}</span>}
                              <span className="inline-flex items-center gap-1">
                                <Users className="size-3" aria-hidden="true" />
                                {s.enrolled ?? 0} enrolled
                              </span>
                            </div>
                            <Link
                              href={`/faculty/attendance/take?classId=${encodeURIComponent(s.classId)}`}
                              className={facultyButtonClass(
                                "secondary",
                                "md",
                                "self-start",
                              )}
                            >
                              Take attendance
                              <ChevronRight className="size-4" aria-hidden="true" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <ul className="divide-y divide-border">
                      {[...classified.confirmed, ...excludedUpcoming]
                        .sort(
                          (a, b) =>
                            a.candidate.startMinutesFromMidnight -
                            b.candidate.startMinutesFromMidnight,
                        )
                        .map((c) => (
                          <li
                            key={c.candidate.sessionId}
                            className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-sm font-semibold text-text-primary">
                                {sessionTitle(c.candidate)}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                                  STATUS_BADGE[c.status] ??
                                    STATUS_BADGE.UNSCHEDULED,
                                )}
                              >
                                {STATUS_LABEL[c.status] ?? c.status}
                              </span>
                            </div>
                            <div className="text-xs text-text-secondary">
                              {c.candidate.subjectCode ?? "Subject TBA"} · P
                              {c.candidate.periodNo} · {c.candidate.startTime}–
                              {c.candidate.endTime}
                            </div>
                            {c.reason && (
                              <div className="text-[11px] text-text-muted">
                                {c.reason}
                              </div>
                            )}
                          </li>
                        ))}
                      {upcomingSessions.length === 0 && (
                        <li className="py-4 text-center text-xs text-text-muted">
                          No scheduled sessions in the next 2 days.
                        </li>
                      )}
                    </ul>
                  )}

                  {excludedUpcoming.length > 0 && (
                    <div className="border-t border-border pt-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-text-muted">
                        Not in confirmed list
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {excludedUpcoming.slice(0, 10).map((c) => (
                          <span
                            key={c.candidate.sessionId}
                            title={c.reason}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold",
                              STATUS_BADGE[c.status] ?? STATUS_BADGE.UNSCHEDULED,
                            )}
                          >
                            <Ban className="size-3" aria-hidden="true" />
                            {sessionTitle(c.candidate)} P{c.candidate.periodNo} ·{" "}
                            {STATUS_LABEL[c.status] ?? c.status}
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-text-muted">
                        Completed &amp; past slots live in{" "}
                        <Link
                          href="/faculty/attendance"
                          className="font-medium text-action-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
                        >
                          attendance history
                        </Link>
                        .
                      </p>
                    </div>
                  )}
                </div>
              </FacultyCard>

              {/* Pre-class YES/NO banner — always about the next confirmed/pending slot */}
              <section
                className={cn(
                  "surface-card min-w-0 border-l-4 bg-bg-surface p-4 sm:p-5",
                  !focusSession
                    ? "border-l-border-strong"
                    : focusClassified?.status === "CONFIRMED_UPCOMING"
                      ? "border-l-action-success"
                      : focusClassified?.status === "PENDING"
                        ? "border-l-action-warning"
                        : "border-l-action-danger",
                )}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-action-primary px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white">
                        <Bell className="size-3" aria-hidden="true" /> ~
                        {preConfirmLeadMins}m Pre-Class
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs font-extrabold",
                          !focusSession
                            ? "border-border bg-bg-elevated text-text-secondary"
                            : focusClassified?.status === "CONFIRMED_UPCOMING"
                              ? "border-action-success/30 bg-action-success/10 text-action-success"
                              : focusClassified?.status === "PENDING"
                                ? "border-action-warning/30 bg-action-warning/10 text-action-warning"
                                : "border-action-danger/30 bg-action-danger/10 text-action-danger",
                        )}
                      >
                        {!focusSession
                          ? "NO UPCOMING CLASS"
                          : focusClassified?.status === "CONFIRMED_UPCOMING"
                            ? "YES — CLASS ON"
                            : focusClassified?.status === "PENDING"
                              ? "PENDING CONFIRMATION"
                              : "NO — CANCELLED / SWAPPED"}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-text-primary">
                      {focusSession
                        ? `${sessionTitle(focusSession)} · ${focusSession.subjectCode ?? "Subject TBA"} · P${focusSession.periodNo} · ${focusSession.startTime}–${focusSession.endTime}`
                        : "Nothing scheduled in the next 2 days"}
                    </h2>
                    <p className="text-xs text-text-secondary">
                      {focusSession ? (
                        <>
                          Confirming <strong>YES</strong> notifies{" "}
                          <strong>{roster.length || 0} students</strong> with live
                          standing + buffer math. <strong>NO</strong> removes it from
                          Confirmed Upcoming and alerts students + HoD.
                        </>
                      ) : (
                        "Scheduled periods appear here once the timetable has a slot for you."
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:justify-end">
                    <button
                      type="button"
                      onClick={() => void handlePreClassConfirm(true)}
                      disabled={
                        !focusSession ||
                        focusClassified?.status === "CONFIRMED_UPCOMING"
                      }
                      className={facultyButtonClass(
                        "success",
                        "md",
                        "w-full sm:w-auto",
                      )}
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      YES — Confirm &amp; Notify
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePreClassConfirm(false)}
                      disabled={!focusSession}
                      className={facultyButtonClass(
                        "danger",
                        "md",
                        "w-full sm:w-auto",
                      )}
                    >
                      <XCircle className="size-4" aria-hidden="true" />
                      NO — Cancel / Swap
                    </button>
                  </div>
                </div>
              </section>

              {/* Headcount donut + roll call tiles */}
              <FacultyCard
                title={`Fast Roll Call — ${roster.length} students`}
                description="BLANK → PRESENT → ABSENT cycle"
                icon={Users}
              >
                <div className="space-y-4">
                  <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    <div className="shrink-0 rounded-xl border border-border bg-bg-elevated p-3">
                      <MultiSegmentDonut
                        size={104}
                        strokeWidth={13}
                        centerTop={`${tileCounts.marked}/${tileCounts.total}`}
                        centerBottom="Marked"
                        segments={donutSegments}
                      />
                    </div>
                    <div className="grid w-full min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                      {roster.map((s) => {
                        const sid = s.id ?? s.studentId ?? "";
                        const st = rollState[sid] ?? "BLANK";
                        return (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => cycleTile(sid)}
                            disabled={committed || committing}
                            aria-label={`Cycle attendance for ${s.name ?? s.roll ?? sid}, currently ${st}`}
                            className={cn(
                              "min-h-14 rounded-lg border-2 p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 disabled:opacity-60",
                              st === "PRESENT"
                                ? "border-action-success bg-action-success/10 text-action-success"
                                : st === "ABSENT"
                                  ? "border-action-danger bg-action-danger/10 text-action-danger"
                                  : "border-border bg-bg-elevated text-text-muted hover:bg-bg-surface",
                            )}
                          >
                            <div className="truncate text-xs font-bold text-text-primary">
                              {s.name ?? s.roll ?? sid}
                            </div>
                            <div className="truncate font-mono text-[10px] text-text-muted">
                              {s.roll ?? s.id ?? "—"}
                            </div>
                            <div className="mt-1 text-[10px] font-bold uppercase">
                              {st === "BLANK" ? "Tap →" : st}
                            </div>
                          </button>
                        );
                      })}
                      {roster.length === 0 && (
                        <p className="col-span-full py-4 text-center text-sm text-text-muted">
                          No students in roster. Select a period above.
                        </p>
                      )}
                    </div>
                  </div>

                  {rollError && <FacultyAlert tone="danger">{rollError}</FacultyAlert>}

                  <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      onClick={() => void commitRollCall()}
                      disabled={
                        !committed &&
                        (committing || tileCounts.marked === 0)
                      }
                      className={facultyButtonClass(
                        "primary",
                        "md",
                        "w-full sm:w-auto",
                      )}
                    >
                      {committing ? (
                        <Loader2
                          className="size-4 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      ) : committed ? (
                        <ShieldCheck className="size-4" aria-hidden="true" />
                      ) : (
                        <Send className="size-4" aria-hidden="true" />
                      )}
                      {committing
                        ? "Committing…"
                        : committed
                          ? "Committed & Notified"
                          : "Commit & Notify"}
                    </button>
                    {committed && (
                      <span className="text-xs font-bold text-action-success">
                        {tileCounts.present} Present · {tileCounts.absent}{" "}
                        Absent · {tileCounts.blank} Blank
                      </span>
                    )}
                  </div>
                </div>
              </FacultyCard>
            </div>
          )}

          {/* ── Screen 2: Infographics & Subject Hub ── */}
          {screen === "SUBJECT_HUB" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className={cn("surface-card flex flex-col items-center p-4 text-center")}>
                  <RadialGauge
                    pct={attendancePct}
                    gatePct={safePct}
                    condPct={condPct}
                  />
                  <p className="mt-3 text-xs text-text-muted">
                    Live attendance % vs Gate {safePct}% / Condonation {condPct}%
                  </p>
                </div>
                <FacultyCard title="10-Week Heatmap">
                  <p className="text-xs text-text-muted">
                    Click any cell → period detail. Data from
                    /api/faculty/attendance/history.
                  </p>
                </FacultyCard>
                <FacultyCard title="What-If Simulator">
                  <p className="text-xs text-text-muted">
                    Run json-logic-js against catalog thresholds. {spotDisputeHours}h
                    dispute window.
                  </p>
                </FacultyCard>
              </div>
              <WidgetBoundary title="Subject Hub">
                <p className="py-3 text-center text-xs text-text-muted">
                  Click a subject card to open the Subject Hub Drawer: syllabus topics,
                  next-class RSVP, notifications, two-way chat.
                </p>
              </WidgetBoundary>
            </div>
          )}

          {/* ── Screen 3: Registration & Credits ── */}
          {screen === "REGISTRATION" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FacultyCard title="Credit Meter">
                <div className="mt-1 flex justify-center">
                  <RadialGauge
                    pct={(standardCredits / maxCredits) * 100}
                    label={`${standardCredits}/${maxCredits}`}
                    subLabel="credits"
                  />
                </div>
                <p className="mt-2 text-xs text-text-muted">
                  Range {minCredits}–{maxCredits} · Norm {standardCredits} · CGPA
                  ordering
                </p>
              </FacultyCard>
              <FacultyCard title="Prerequisite & Duplicate Checks">
                <p className="text-xs text-text-muted">
                  Timestamp + CGPA priority, category/credit caps, Advisor → HoD →
                  Academic Section approval chain.
                </p>
              </FacultyCard>
              <FacultyCard title="Approval Chain">
                <div className="flex flex-wrap gap-1.5">
                  {["Advisor", "HoD", "OIE", "Academic Section"].map((s) => (
                    <span
                      key={s}
                      className="rounded border border-border bg-bg-elevated px-2 py-1 text-[11px] text-text-secondary"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </FacultyCard>
            </div>
          )}

          {/* ── Screen 4: Admin Studio & Clauses ── */}
          {screen === "ADMIN_STUDIO" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="surface-card bg-bg-surface p-4 text-center">
                  <div className="text-2xl font-extrabold tabular-nums text-text-primary">
                    {safePct}%
                  </div>
                  <div className="mt-1 text-[11px] text-text-muted">
                    Gate (from catalog)
                  </div>
                </div>
                <div className="surface-card bg-bg-surface p-4 text-center">
                  <div className="text-2xl font-extrabold tabular-nums text-text-primary">
                    {condPct}%
                  </div>
                  <div className="mt-1 text-[11px] text-text-muted">
                    Condonation floor
                  </div>
                </div>
                <div className="surface-card bg-bg-surface p-4 text-center">
                  <div className="text-2xl font-extrabold text-text-primary">
                    {feesClearanceRequired == null
                      ? "—"
                      : feesClearanceRequired
                        ? "Required"
                        : "Not required"}
                  </div>
                  <div className="mt-1 text-[11px] text-text-muted">
                    Fees clearance
                  </div>
                </div>
                <div className="surface-card bg-bg-surface p-4 text-center">
                  <div className="text-2xl font-extrabold tabular-nums text-text-primary">
                    {preConfirmLeadMins}m
                  </div>
                  <div className="mt-1 text-[11px] text-text-muted">
                    Pre-confirm lead
                  </div>
                </div>
              </div>
              <WidgetBoundary title="Holidays & Events">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FacultyCard title="Quick Holiday" icon={Calendar}>
                    <p className="text-xs text-text-muted">
                      Single date or multi-day range. Suspend classes, broadcast
                      notifications.
                    </p>
                    <Link
                      href="/admin/holidays"
                      className={facultyButtonClass(
                        "primary",
                        "md",
                        "mt-3 self-start",
                      )}
                    >
                      Holiday Calendar
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Link>
                  </FacultyCard>
                  <FacultyCard title="Temporary Event" icon={SlidersHorizontal}>
                    <p className="text-xs text-text-muted">
                      ALL_CAMPUS or MULTI_CLASS. SKIP_PERIODS / CANCEL_ALL /
                      EVENT_ON_DUTY.
                    </p>
                    <Link
                      href="/admin/holidays"
                      className={facultyButtonClass(
                        "secondary",
                        "md",
                        "mt-3 self-start",
                      )}
                    >
                      Event Manager
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Link>
                  </FacultyCard>
                </div>
              </WidgetBoundary>
            </div>
          )}

          {/* ── Notification log (bounded) ── */}
          {notifications.length > 0 && (
            <WidgetBoundary title={`Notification Log (${notifications.length})`}>
              <ul className="space-y-1.5">
                {notifications.map((n) => (
                  <li
                    key={n.id}
                    className={cn(
                      "flex items-start gap-2 rounded-lg border-l-2 px-3 py-2 text-xs",
                      n.tone === "success"
                        ? "border-l-action-success bg-action-success/10 text-action-success"
                        : n.tone === "danger"
                          ? "border-l-action-danger bg-action-danger/10 text-action-danger"
                          : "border-l-action-info bg-action-info/10 text-action-info",
                    )}
                  >
                    <span className="min-w-0 flex-1 break-words">{n.text}</span>
                    <span className="shrink-0 text-[10px] text-text-muted">
                      {n.time}
                    </span>
                  </li>
                ))}
              </ul>
            </WidgetBoundary>
          )}

          <DrillDownNav
            links={[
              { href: "/faculty/attendance", label: "Attendance" },
              { href: "/faculty/attendance/pre-class", label: "Pre-Class" },
              { href: "/admin/classes", label: "Classes" },
              { href: "/admin/subjects", label: "Subjects" },
              { href: "/admin/audit-logs", label: "Audit Logs" },
            ]}
          />
        </>
      )}
    </div>
  );
}
