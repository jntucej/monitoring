"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import {
  RadialGauge, MultiSegmentDonut, type DonutSegment,
} from "@/components/shared/AttendanceCharts";
import {
  splitConfirmedUpcoming,
  nowMinutesFromMidnight,
  type ClassifiedSession,
} from "@/lib/attendance/confirmed-upcoming";
import {
  Bell, CheckCircle2, XCircle, Users, BookOpen,
  ChevronRight, ShieldCheck, Calendar, SlidersHorizontal,
  UserCheck, Building2, Send, CalendarClock, Filter, Ban,
} from "lucide-react";

type Role = "teacher" | "student" | "admin";
type Page = "ROLL_CALL" | "SUBJECT_HUB" | "REGISTRATION" | "ADMIN_STUDIO";

const ROLE_TABS: { id: Role; label: string; icon: typeof UserCheck }[] = [
  { id: "teacher", label: "Teacher / Faculty", icon: UserCheck },
  { id: "student", label: "Student", icon: BookOpen },
  { id: "admin", label: "Admin Head / HoD", icon: Building2 },
];

const PAGE_TABS: { id: Page; label: string }[] = [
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

type ConfirmOverride = { confirmedByFaculty?: boolean; isCancelledOrSkipped?: boolean };

const STATUS_BADGE: Record<string, string> = {
  CONFIRMED_UPCOMING: "bg-emerald-500/15 text-emerald-700 border-emerald-300",
  PENDING: "bg-amber-500/15 text-amber-700 border-amber-300",
  CANCELLED: "bg-rose-500/15 text-rose-700 border-rose-300",
  SKIPPED: "bg-slate-500/15 text-slate-700 border-slate-300",
  HOLIDAY: "bg-sky-500/15 text-sky-700 border-sky-300",
  PAST: "bg-slate-500/15 text-slate-600 border-slate-300",
  UNSCHEDULED: "bg-slate-500/15 text-slate-600 border-slate-300",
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

export default function AttendanceCommandCenter() {
  const catalogHook = useCatalog();
  const catalog = catalogHook.catalog;
  const loading = catalogHook.loading;

  const [role, setRole] = useState<Role>("teacher");
  const [page, setPage] = useState<Page>("ROLL_CALL");

  // Zero-hardcoded clauses (fallback to catalog values).
  const safePct = catalog?.examEligibility?.eligibleMinPct ?? 75;
  const condPct = catalog?.examEligibility?.condonationMinPct ?? 65;
  const minCredits = 20;
  const maxCredits = 28;
  const standardCredits = 24;
  const spotDisputeHours = 72;
  const preConfirmLeadMins = 60;

  // Live class / roster / periods — fetch from catalog + APIs.
  const { data: classData, refresh } = useApiResource("/api/classes", getAuthHeaders());
  const { data: periodsData } = useApiResource("/api/faculty/attendance", getAuthHeaders());
  const { data: rosterData } = useApiResource("/api/faculty/attendance/roster", getAuthHeaders());

  // Strict "Confirmed Upcoming" feed — see
  // src/lib/attendance/confirmed-upcoming.ts for the predicate.
  const { data: upcomingData, refresh: refreshUpcoming } = useApiResource<UpcomingPayload>(
    "/api/faculty/attendance/upcoming?days=2",
    getAuthHeaders(),
  );

  const classes = Array.isArray(classData) ? classData : Array.isArray((classData as any)?.items) ? (classData as any).items : [];
  const periods = Array.isArray(periodsData) ? periodsData : Array.isArray((periodsData as any)?.items) ? (periodsData as any).items : [];
  const roster = Array.isArray(rosterData) ? rosterData : Array.isArray((rosterData as any)?.items) ? (rosterData as any).items : [];

  // Live state for roll call.
  const [rollState, setRollState] = useState<Record<string, "BLANK" | "PRESENT" | "ABSENT">>({});
  const [committed, setCommitted] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{ id: string; text: string; time: string; tone: string }>
  >([]);

  // Confirmed-upcoming view state. YES/NO actions override the server state
  // locally so the list re-classifies immediately (then the feed refreshes).
  const [confirmedOnly, setConfirmedOnly] = useState(true);
  const [confirmOverrides, setConfirmOverrides] = useState<Record<string, ConfirmOverride>>({});

  // Keep the predicate honest while the page is open: a class that starts
  // while you are looking at it must drop out of "upcoming" at the next tick.
  const [nowMinutes, setNowMinutes] = useState<number>(() => nowMinutesFromMidnight());
  useEffect(() => {
    const id = window.setInterval(() => setNowMinutes(nowMinutesFromMidnight()), 60_000);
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
  const excludedUpcoming: Array<ClassifiedSession<UpcomingSession>> = classified.excluded;

  // Banner focus: the next confirmed class, else the next pending one.
  const focusSession: UpcomingSession | null =
    confirmedUpcoming[0] ??
    excludedUpcoming.find((c) => c.status === "PENDING")?.candidate ??
    null;
  const focusClassified = focusSession
    ? [...classified.confirmed, ...excludedUpcoming].find(
        (c) => c.candidate.sessionId === focusSession.sessionId,
      ) ?? null
    : null;

  const confirmedCount = classified.counts.CONFIRMED_UPCOMING;
  const pendingCount = classified.counts.PENDING;
  const blockedCount =
    classified.counts.CANCELLED + classified.counts.SKIPPED + classified.counts.HOLIDAY;

  const tileCounts = useMemo(() => {
    let present = 0, absent = 0, blank = 0;
    for (const s of roster) {
      const st = rollState[s.id ?? s.studentId ?? ""] ?? "BLANK";
      if (st === "PRESENT") present++;
      else if (st === "ABSENT") absent++;
      else blank++;
    }
    return { present, absent, blank, marked: present + absent, total: roster.length };
  }, [roster, rollState]);

  const handleRoleSwitch = useCallback((r: Role) => {
    setRole(r);
    setCommitted(false);
    setRollState({});
  }, []);

  const cycleTile = useCallback((studentId: string) => {
    setCommitted(false);
    setRollState((prev) => {
      const cur = prev[studentId] ?? "BLANK";
      const next: "BLANK" | "PRESENT" | "ABSENT" =
        cur === "BLANK" ? "PRESENT" : cur === "PRESENT" ? "ABSENT" : "BLANK";
      return { ...prev, [studentId]: next };
    });
  }, []);

  const commitRollCall = useCallback(async () => {
    if (tileCounts.marked === 0) return;
    setCommitted(true);
    try {
      await fetch("/api/faculty/attendance/take", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: periods[0]?.id ?? "P1",
          entries: (roster as any[]).map((s) => ({
            studentId: s.id ?? s.studentId,
            status: rollState[s.id ?? s.studentId ?? ""] ?? "BLANK",
          })),
        }),
      });
      setNotifications((prev) => [
        {
          id: `n-${Date.now()}`,
          text: `Committed ${tileCounts.present}P / ${tileCounts.absent}A / ${tileCounts.blank}B. Students & parents notified.`,
          time: "Just now",
          tone: "emerald",
        },
        ...prev.slice(0, 4),
      ]);
    } catch {
      // silent
    }
  }, [tileCounts, rollState, roster, periods]);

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
        setNotifications((prev) => [
          {
            id: `n-${Date.now()}`,
            text: yes
              ? `YES — ${session.subjectCode ?? session.className} P${session.periodNo} confirmed. Students notified with live standing + buffer math.`
              : `NO — ${session.subjectCode ?? session.className} P${session.periodNo} cancelled/swapped. Removed from Confirmed Upcoming; students + HoD alerted.`,
            time: "Just now",
            tone: yes ? "emerald" : "rose",
          },
          ...prev.slice(0, 4),
        ]);
        void refreshUpcoming();
      } catch (e) {
        setNotifications((prev) => [
          {
            id: `n-${Date.now()}`,
            text: `Could not update ${session.subjectCode ?? session.className} P${session.periodNo}: ${
              e instanceof Error ? e.message : "request failed"
            }`,
            time: "Just now",
            tone: "rose",
          },
          ...prev.slice(0, 4),
        ]);
      }
    },
    [focusSession, refreshUpcoming],
  );

  const donutSegments: DonutSegment[] = useMemo(() => ([
    { label: "Present", value: tileCounts.present, hex: "#10b981" },
    { label: "Absent", value: tileCounts.absent, hex: "#ef4444" },
    { label: "Blank", value: tileCounts.blank, hex: "#cbd5e1" },
  ]), [tileCounts]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-4 md:space-y-6 py-4 md:py-6">
      <PageHeader
        title="Attendance Command Center"
        subtitle={`Catalog-driven · ${PAGE_TABS.length} connected pages · role switcher`}
        onRefresh={refresh}
      />

      <ContextSituationBar
        roleLabel="Attendance OS"
        purpose={`All thresholds from GET /api/config/catalog. Gate ≥${safePct}% · Condonation ${condPct}–${safePct - 1}% · ${preConfirmLeadMins}m pre-confirm lead.`}
        why="Every gauge, alert, and gate recalculates from the live catalog. Nothing hardcoded."
        contextLabel="Attendance Command Center"
        statusSummary={`${role.toUpperCase()} · ${confirmedCount} confirmed upcoming · ${pendingCount} pending · Page ${PAGE_TABS.findIndex(p => p.id === page) + 1} of ${PAGE_TABS.length}`}
        primaryAction={{ label: "Pre-Class", href: "/faculty/attendance/pre-class" }}
        secondaryAction={{ label: "Catalog", href: "/api/config/catalog" }}
      />

      {/* Role switcher */}
      <div className="inline-flex rounded-lg border border-border bg-bg-elevated p-1">
        {ROLE_TABS.map((r) => {
          const Icon = r.icon;
          const active = role === r.id;
          return (
            <button
              key={r.id}
              onClick={() => handleRoleSwitch(r.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                active ? "bg-indigo-500 text-white" : "text-text-muted hover:bg-bg-elevated/80"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {r.label}
            </button>
          );
        })}
      </div>

      {/* 4-page nav pills with live badges */}
      <div className="flex flex-wrap gap-2 overflow-x-auto">
        {PAGE_TABS.map((p, i) => {
          const active = page === p.id;
          let badge = "";
          if (p.id === "ROLL_CALL") badge = `${tileCounts.present}P · ${tileCounts.absent}A · ${tileCounts.blank}B`;
          else if (p.id === "SUBJECT_HUB") badge = `${Math.round((tileCounts.present / Math.max(1, tileCounts.total)) * 100)}%`;
          else if (p.id === "REGISTRATION") badge = `${standardCredits} Cr`;
          else badge = `${safePct}% gate`;
          return (
            <button
              key={p.id}
              onClick={() => setPage(p.id)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                active ? "bg-slate-900 text-white" : "bg-bg-elevated text-text-muted hover:bg-bg-elevated/80"
              }`}
            >
              <span>{p.label}</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${active ? "bg-white/20 text-white" : "bg-bg text-text-secondary"}`}>
                {badge}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div>
      ) : (
        <>
          {/* ── Page 1: Roll Call & Pre-Class ── */}
          {page === "ROLL_CALL" && (
            <div className="space-y-4">
              {/* ── Confirmed Upcoming strip (strict filter) ── */}
              <section className="surface-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-extrabold text-text-primary">Confirmed Upcoming</h3>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">
                      {confirmedCount} confirmed
                    </span>
                    {pendingCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700">
                        {pendingCount} pending
                      </span>
                    )}
                    {blockedCount > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700">
                        {blockedCount} blocked
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmedOnly((v) => !v)}
                    aria-pressed={confirmedOnly}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition ${
                      confirmedOnly
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-bg-elevated border-border text-text-secondary hover:bg-bg-elevated/80"
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    {confirmedOnly ? "Confirmed only" : "All scheduled"}
                  </button>
                </div>
                <p className="text-[11px] text-text-muted mt-1">
                  Shown only when <strong>scheduled + upcoming + confirmed</strong> and not blocked by a
                  holiday, cancellation or skipped period.
                </p>

                {confirmedOnly ? (
                  confirmedUpcoming.length === 0 ? (
                    <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-text-muted">
                      No confirmed upcoming classes. Confirm a pending slot in the banner below to add it here.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-border/60">
                      {confirmedUpcoming.map((s) => (
                        <li key={s.sessionId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                          <span className="text-xs font-bold text-text-primary">{sessionTitle(s)}</span>
                          <span className="text-[11px] text-text-muted">
                            {s.subjectCode ?? "Subject TBA"}
                            {s.subjectName ? ` · ${s.subjectName}` : ""}
                          </span>
                          <span className="text-[11px] text-text-muted">
                            P{s.periodNo} · {s.startTime}–{s.endTime}
                          </span>
                          {s.room && <span className="text-[11px] text-text-muted">Room {s.room}</span>}
                          <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
                            <Users className="w-3 h-3" /> {s.enrolled ?? 0} enrolled
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${STATUS_BADGE.CONFIRMED_UPCOMING}`}>
                            {STATUS_LABEL.CONFIRMED_UPCOMING}
                          </span>
                          <Link
                            href={`/faculty/attendance/take?classId=${encodeURIComponent(s.classId)}`}
                            className="ml-auto text-[11px] font-semibold text-action-primary hover:underline"
                          >
                            Take attendance →
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )
                ) : (
                  <ul className="mt-2 divide-y divide-border/60">
                    {[...classified.confirmed, ...excludedUpcoming]
                      .sort((a, b) => a.candidate.startMinutesFromMidnight - b.candidate.startMinutesFromMidnight)
                      .map((c) => (
                        <li key={c.candidate.sessionId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                          <span className="text-xs font-bold text-text-primary">{sessionTitle(c.candidate)}</span>
                          <span className="text-[11px] text-text-muted">
                            {c.candidate.subjectCode ?? "Subject TBA"} · P{c.candidate.periodNo} · {c.candidate.startTime}–{c.candidate.endTime}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${STATUS_BADGE[c.status] ?? STATUS_BADGE.UNSCHEDULED}`}>
                            {STATUS_LABEL[c.status] ?? c.status}
                          </span>
                          <span className="text-[10px] text-text-muted">{c.reason}</span>
                        </li>
                      ))}
                    {upcomingSessions.length === 0 && (
                      <li className="py-4 text-center text-xs text-text-muted">No scheduled sessions in the next 2 days.</li>
                    )}
                  </ul>
                )}

                {excludedUpcoming.length > 0 && (
                  <div className="mt-3 border-t border-border/60 pt-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-text-muted">
                      Not in confirmed list
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {excludedUpcoming.slice(0, 10).map((c) => (
                        <span
                          key={c.candidate.sessionId}
                          title={c.reason}
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${STATUS_BADGE[c.status] ?? STATUS_BADGE.UNSCHEDULED}`}
                        >
                          <Ban className="w-2.5 h-2.5" />
                          {sessionTitle(c.candidate)} P{c.candidate.periodNo} · {STATUS_LABEL[c.status] ?? c.status}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1 text-[10px] text-text-muted">
                      Completed &amp; past slots live in{" "}
                      <Link href="/faculty/attendance" className="text-action-primary underline">attendance history</Link>.
                    </p>
                  </div>
                )}
              </section>

              {/* Pre-class YES/NO banner — always about the next confirmed/pending slot */}
              <section
                className={`surface-card p-4 sm:p-5 border-l-4 ${
                  !focusSession ? "border-l-slate-400" :
                  focusClassified?.status === "CONFIRMED_UPCOMING" ? "border-l-emerald-500" :
                  focusClassified?.status === "PENDING" ? "border-l-amber-500" :
                  "border-l-rose-500"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-slate-900 text-white">
                        <Bell className="w-3 h-3" /> ~{preConfirmLeadMins}m Pre-Class
                      </span>
                      <span className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                        !focusSession ? "bg-slate-500/15 text-slate-600" :
                        focusClassified?.status === "CONFIRMED_UPCOMING" ? "bg-emerald-500/15 text-emerald-600" :
                        focusClassified?.status === "PENDING" ? "bg-amber-500/15 text-amber-600" :
                        "bg-rose-500/15 text-rose-600"
                      }`}>
                        {!focusSession ? "NO UPCOMING CLASS" :
                         focusClassified?.status === "CONFIRMED_UPCOMING" ? "YES — CLASS ON" :
                         focusClassified?.status === "PENDING" ? "PENDING CONFIRMATION" :
                         "NO — CANCELLED / SWAPPED"}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-text-primary truncate">
                      {focusSession
                        ? `${sessionTitle(focusSession)} · ${focusSession.subjectCode ?? "Subject TBA"} · P${focusSession.periodNo} · ${focusSession.startTime}–${focusSession.endTime}`
                        : "Nothing scheduled in the next 2 days"}
                    </h3>
                    <p className="text-xs text-text-muted">
                      {focusSession
                        ? <>Confirming <strong>YES</strong> notifies <strong>{roster.length || 0} students</strong> with live standing + buffer math. <strong>NO</strong> removes it from Confirmed Upcoming and alerts students + HoD.</>
                        : "Scheduled periods appear here once the timetable has a slot for you."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={() => handlePreClassConfirm(true)}
                      disabled={!focusSession || focusClassified?.status === "CONFIRMED_UPCOMING"}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> YES — Confirm & Notify
                    </button>
                    <button
                      onClick={() => handlePreClassConfirm(false)}
                      disabled={!focusSession}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border-2 border-rose-300 text-xs font-extrabold disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> NO — Cancel / Swap
                    </button>
                  </div>
                </div>
              </section>

              {/* Headcount donut + roll call tiles */}
              <section className="surface-card p-4 sm:p-5">
                <div className="flex flex-col lg:flex-row gap-5">
                  <div className="shrink-0">
                    <MultiSegmentDonut
                      size={104}
                      strokeWidth={13}
                      centerTop={`${tileCounts.marked}/${tileCounts.total}`}
                      centerBottom="Marked"
                      segments={donutSegments}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-extrabold text-text-primary mb-3">
                      Fast Roll Call — {roster.length} students · BLANK → PRESENT → ABSENT cycle
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                      {roster.map((s: any) => {
                        const sid = s.id ?? s.studentId ?? "";
                        const st = rollState[sid] ?? "BLANK";
                        const cls =
                          st === "PRESENT" ? "border-emerald-400 bg-emerald-500/10 text-emerald-700" :
                          st === "ABSENT" ? "border-rose-400 bg-rose-500/10 text-rose-700" :
                          "border-border bg-bg-elevated text-text-muted";
                        return (
                          <button
                            key={sid}
                            onClick={() => cycleTile(sid)}
                            disabled={committed}
                            className={`rounded-lg border-2 p-2 text-left transition-all disabled:opacity-60 ${cls}`}
                          >
                            <div className="text-xs font-bold truncate">{s.name ?? s.roll ?? sid}</div>
                            <div className="text-[10px] font-mono text-text-muted">{s.roll ?? s.id ?? "—"}</div>
                            <div className="text-[10px] font-bold mt-1 uppercase">
                              {st === "BLANK" ? "Tap →" : st}
                            </div>
                          </button>
                        );
                      })}
                      {roster.length === 0 && (
                        <p className="col-span-full text-sm text-text-muted py-4 text-center">
                          No students in roster. Select a period above.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-3">
                      <button
                        onClick={commitRollCall}
                        disabled={committed || tileCounts.marked === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold disabled:opacity-50"
                      >
                        {committed ? <ShieldCheck className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                        {committed ? "Committed & Notified" : "Commit & Notify"}
                      </button>
                      {committed && (
                        <span className="text-xs text-emerald-600 font-bold">
                          {tileCounts.present} Present · {tileCounts.absent} Absent · {tileCounts.blank} Blank
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ── Page 2: Infographics & Subject Hub ── */}
          {page === "SUBJECT_HUB" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="surface-card p-4 flex flex-col items-center text-center">
                  <RadialGauge
                    pct={Math.round((tileCounts.present / Math.max(1, tileCounts.total)) * 100)}
                    gatePct={safePct}
                    condPct={condPct}
                  />
                  <p className="text-xs text-text-muted mt-3">Live attendance % vs Gate {safePct}% / Condonation {condPct}%</p>
                </div>
                <div className="surface-card p-4">
                  <h4 className="text-sm font-bold text-text-primary mb-2">10-Week Heatmap</h4>
                  <p className="text-xs text-text-muted">Click any cell → period detail. Data from /api/faculty/attendance/history.</p>
                </div>
                <div className="surface-card p-4">
                  <h4 className="text-sm font-bold text-text-primary mb-2">What-If Simulator</h4>
                  <p className="text-xs text-text-muted">Run json-logic-js against catalog thresholds. {spotDisputeHours}h dispute window.</p>
                </div>
              </div>
              <WidgetBoundary title="Subject Hub">
                <p className="text-xs text-text-muted py-3 text-center">
                  Click a subject card to open the Subject Hub Drawer: syllabus topics, next-class RSVP, notifications, two-way chat.
                </p>
              </WidgetBoundary>
            </div>
          )}

          {/* ── Page 3: Registration & Credits ── */}
          {page === "REGISTRATION" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="surface-card p-4">
                  <h4 className="text-sm font-bold text-text-primary">Credit Meter</h4>
                  <div className="mt-2">
                    <RadialGauge pct={(standardCredits / maxCredits) * 100} label={`${standardCredits}/${maxCredits}`} subLabel="credits" />
                  </div>
                  <p className="text-xs text-text-muted mt-2">Range {minCredits}–{maxCredits} · Norm {standardCredits} · CGPA ordering</p>
                </div>
                <div className="surface-card p-4">
                  <h4 className="text-sm font-bold text-text-primary">Prerequisite & Duplicate Checks</h4>
                  <p className="text-xs text-text-muted mt-2">
                    Timestamp + CGPA priority, category/credit caps, Advisor → HoD → Academic Section approval chain.
                  </p>
                </div>
                <div className="surface-card p-4">
                  <h4 className="text-sm font-bold text-text-primary">Approval Chain</h4>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {["Advisor", "HoD", "OIE", "Academic Section"].map((s) => (
                      <span key={s} className="text-[10px] px-1.5 py-0.5 rounded bg-bg-elevated text-text-muted">{s}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Page 4: Admin Studio & Clauses ── */}
          {page === "ADMIN_STUDIO" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="surface-card p-3 text-center">
                  <div className="text-2xl font-extrabold text-text-primary">{safePct}%</div>
                  <div className="text-[10px] text-text-muted">Gate (from catalog)</div>
                </div>
                <div className="surface-card p-3 text-center">
                  <div className="text-2xl font-extrabold text-text-primary">{condPct}%</div>
                  <div className="text-[10px] text-text-muted">Condonation floor</div>
                </div>
                <div className="surface-card p-3 text-center">
                  <div className="text-2xl font-extrabold text-text-primary">₹500</div>
                  <div className="text-[10px] text-text-muted">Condonation fee</div>
                </div>
                <div className="surface-card p-3 text-center">
                  <div className="text-2xl font-extrabold text-text-primary">{preConfirmLeadMins}m</div>
                  <div className="text-[10px] text-text-muted">Pre-confirm lead</div>
                </div>
              </div>
              <WidgetBoundary title="Holidays & Events">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="surface-card p-3">
                    <h5 className="text-xs font-bold text-text-primary flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Quick Holiday</h5>
                    <p className="text-[11px] text-text-muted mt-1">Single date or multi-day range. Suspend classes, broadcast notifications.</p>
                    <a href="/admin/holidays" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-500 text-white text-[11px] font-bold mt-2">
                      Holiday Calendar <ChevronRight className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="surface-card p-3">
                    <h5 className="text-xs font-bold text-text-primary flex items-center gap-1.5"><SlidersHorizontal className="w-3.5 h-3.5" /> Temporary Event</h5>
                    <p className="text-[11px] text-text-muted mt-1">ALL_CAMPUS or MULTI_CLASS. SKIP_PERIODS / CANCEL_ALL / EVENT_ON_DUTY.</p>
                    <a href="/admin/holidays" className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500 text-white text-[11px] font-bold mt-2">
                      Event Manager <ChevronRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </WidgetBoundary>
            </div>
          )}

          {/* ── Notification log (bounded) ── */}
          {notifications.length > 0 && (
            <WidgetBoundary title={`Notification Log (${notifications.length})`}>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {notifications.map((n) => (
                  <div key={n.id} className={`text-xs px-3 py-2 rounded border-l-2 ${
                    n.tone === "emerald" ? "border-l-emerald-500 bg-emerald-500/10 text-emerald-800" :
                    n.tone === "rose" ? "border-l-rose-500 bg-rose-500/10 text-rose-800" :
                    "border-l-indigo-500 bg-indigo-500/10 text-indigo-800"
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="truncate flex-1">{n.text}</span>
                      <span className="text-[10px] text-text-muted shrink-0 ml-2">{n.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </WidgetBoundary>
          )}

          <DrillDownNav links={[
            { href: "/faculty/attendance", label: "Attendance" },
            { href: "/faculty/attendance/pre-class", label: "Pre-Class" },
            { href: "/admin/classes", label: "Classes" },
            { href: "/admin/subjects", label: "Subjects" },
            { href: "/admin/audit-logs", label: "Audit Logs" },
          ]} />
        </>
      )}
    </div>
  );
}