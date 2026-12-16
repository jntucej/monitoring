"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  XCircle,
  Users,
  UserX,
  AlertTriangle,
  ChevronRight,
  Loader2,
  Percent,
  RefreshCw,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { getAuthHeaders, cn } from "@/lib/utils";
import { useCatalog } from "@/hooks/useCatalog";
import {
  FACULTY_PAGE_CLASS,
  FacultyAlert,
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  FacultyStatCard,
  facultyButtonClass,
} from "@/components/faculty/shared/FacultyUI";

interface Period {
  id: string;
  /** Session hash from /api/faculty/attendance/upcoming (needed to confirm). */
  sessionId: string;
  sessionDate: string;
  subject: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string;
  classId: string;
  className: string;
  enrolledCount: number;
  atRiskCount: number;
  confirmed: boolean | null; // true=YES, false=NO (cancelled), null=pending
  cancelledReason?: string;
  /** Strict classifier status from src/lib/attendance/confirmed-upcoming.ts */
  gateStatus?: string;
}

/** A session row as returned by /api/faculty/attendance/upcoming. */
interface UpcomingRow {
  sessionId: string;
  classId: string;
  className: string;
  section: string | null;
  subjectCode: string | null;
  subjectName: string | null;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  sessionDate: string;
  status?: string;
  reason?: string;
  enrolled?: number;
  atRisk?: number;
}

const GATE_TO_CONFIRMED: Record<string, boolean | null> = {
  CONFIRMED_UPCOMING: true,
  PENDING: null,
  CANCELLED: false,
  SKIPPED: false,
  HOLIDAY: false,
};

interface Student {
  id: string;
  name: string;
  roll: string;
  subjectPct: number;
  attended: number;
  total: number;
  standing: "SAFE" | "CONDONATION" | "DETAINED";
  present: boolean;
}

function standingBadge(
  standing: Student["standing"],
  minCiePct: number | null,
  condonationPct: number | null,
) {
  const safe = minCiePct ?? 75;
  const cond = condonationPct ?? 65;
  if (standing === "SAFE") {
    return {
      label: `Safe ≥${safe}%`,
      cls: "border-action-success/25 bg-action-success/10 text-action-success",
    };
  }
  if (standing === "CONDONATION") {
    return {
      label: `Condonation ${cond}–${safe - 1}%`,
      cls: "border-action-warning/25 bg-action-warning/10 text-action-warning",
    };
  }
  return {
    label: `Detained <${cond}%`,
    cls: "border-action-danger/25 bg-action-danger/10 text-action-danger",
  };
}

const FIELD_CLASS =
  "mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring";

export default function PreClassAttendancePage() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [showCancelReason, setShowCancelReason] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Catalog-driven thresholds for the 1-tap Blank → Green → Red roll call.
  const { catalog } = useCatalog();
  const minCiePct = catalog?.facultyGatekeeper?.attendancePolicy?.minCiePct ?? null;
  const condonationPct = catalog?.facultyGatekeeper?.attendancePolicy?.condonationPct ?? null;

  // Roster marks keyed by student id — "blank" (unmarked) defaults to null.
  const [marks, setMarks] = useState<Record<string, "present" | "absent" | null>>({});

  const loadPeriods = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      // The strict "confirmed upcoming" feed classifies every scheduled
      // session (scheduled / holiday / cancelled / skipped / past / pending /
      // confirmed). Past slots are dropped here — they belong to history.
      const res = await fetch("/api/faculty/attendance/upcoming?days=2", {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json().catch(() => ({ success: false, data: null }));
      const data = json?.data ?? {};
      const rows: UpcomingRow[] = [
        ...(Array.isArray(data.confirmed) ? data.confirmed : []),
        ...(Array.isArray(data.excluded) ? data.excluded : []),
      ].filter((r) => r.status !== "PAST");

      const normalized: Period[] = rows
        .sort((a, b) =>
          a.sessionDate === b.sessionDate
            ? a.startTime.localeCompare(b.startTime)
            : a.sessionDate.localeCompare(b.sessionDate),
        )
        .map((r) => ({
          id: r.sessionId,
          sessionId: r.sessionId,
          sessionDate: r.sessionDate,
          subject: r.subjectCode ?? r.subjectName ?? "Subject",
          periodNo: r.periodNo,
          startTime: r.startTime,
          endTime: r.endTime,
          room: r.room ?? "—",
          classId: r.classId,
          className: `${r.className}${r.section ? `-${r.section}` : ""}`,
          enrolledCount: r.enrolled ?? 0,
          atRiskCount: r.atRisk ?? 0,
          confirmed: r.status ? GATE_TO_CONFIRMED[r.status] ?? null : null,
          cancelledReason:
            r.status && r.status !== "CONFIRMED_UPCOMING" ? r.reason : undefined,
          gateStatus: r.status,
        }));
      setPeriods(normalized);
    } catch (e) {
      setLoadError(
        e instanceof Error
          ? `Could not load upcoming periods (${e.message}).`
          : "Could not load upcoming periods.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPeriods();
  }, [loadPeriods]);

  const loadRoster = useCallback(
    async (period: Period) => {
      setRosterLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/faculty/attendance/roster?classId=${encodeURIComponent(period.classId)}&periodId=${encodeURIComponent(period.id)}`,
          { headers: getAuthHeaders() },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json().catch(() => ({ success: false, data: [] }));
        const items = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.data?.items)
            ? json.data.items
            : [];
        const normalized: Student[] = items.map(
          (
            s: {
              id?: string;
              studentId?: string;
              name?: string;
              roll?: string;
              rollNumber?: string;
              subjectPct?: number;
              attendancePct?: number;
              attended?: number;
              total?: number;
              standing?: Student["standing"];
              present?: boolean;
            },
            i: number,
          ) => {
            const subjectPct = s.subjectPct ?? s.attendancePct ?? 0;
            return {
              id: s.id ?? s.studentId ?? `s-${i}`,
              name: s.name ?? "Student",
              roll: s.roll ?? s.rollNumber ?? "—",
              subjectPct,
              attended: s.attended ?? 0,
              total: s.total ?? 0,
              standing:
                s.standing ??
                (minCiePct != null && subjectPct >= minCiePct
                  ? "SAFE"
                  : condonationPct != null && subjectPct >= condonationPct
                    ? "CONDONATION"
                    : subjectPct >= (condonationPct ?? 65)
                      ? "CONDONATION"
                      : "DETAINED"),
              present: s.present ?? false,
            };
          },
        );
        setStudents(normalized);
        // Seed each student's roll-call cell as Blank (unmarked) unless the
        // roster already carries today's mark for this class.
        const seed: Record<string, "present" | "absent" | null> = {};
        for (const st of normalized) seed[st.id] = st.present ? "present" : null;
        setMarks(seed);
      } catch (e) {
        setLoadError(
          e instanceof Error
            ? `Could not load roster (${e.message}).`
            : "Could not load roster.",
        );
      } finally {
        setRosterLoading(false);
      }
    },
    [minCiePct, condonationPct],
  );

  const selectPeriod = (p: Period) => {
    setSelectedPeriod(p);
    setNotice(null);
    void loadRoster(p);
  };

  const confirmPeriod = async (periodId: string, yes: boolean, reason?: string) => {
    const period = periods.find((p) => p.id === periodId) ?? selectedPeriod;
    if (!period) return;
    setConfirming(periodId);
    setLoadError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/faculty/attendance/confirm", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: period.sessionId,
          classId: period.classId,
          periodNo: period.periodNo,
          sessionDate: period.sessionDate,
          confirmed: yes,
          reason,
        }),
      });
      const json = await res.json().catch(() => ({ success: false }));
      if (!res.ok || !json?.success) {
        throw new Error(
          json?.error?.message ?? json?.error ?? `HTTP ${res.status}`,
        );
      }
      setPeriods((prev) =>
        prev.map((p) =>
          p.id === periodId
            ? {
                ...p,
                confirmed: yes,
                gateStatus: yes ? "CONFIRMED_UPCOMING" : "CANCELLED",
                cancelledReason: yes ? undefined : reason,
              }
            : p,
        ),
      );
      if (selectedPeriod?.id === periodId) {
        setSelectedPeriod((prev) =>
          prev
            ? {
                ...prev,
                confirmed: yes,
                gateStatus: yes ? "CONFIRMED_UPCOMING" : "CANCELLED",
                cancelledReason: yes ? undefined : reason,
              }
            : prev,
        );
      }
      setNotice(
        yes
          ? `${period.subject} · Period ${period.periodNo} confirmed — students notified.`
          : `${period.subject} · Period ${period.periodNo} cancelled${reason ? ` (${reason})` : ""}.`,
      );
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Could not update the period confirmation.",
      );
    } finally {
      setConfirming(null);
      setShowCancelReason(false);
      setCancelReason("");
    }
  };

  // 1-tap cycle: Blank → Present (Green) → Absent (Red) → Blank.
  // "present" state is derived from the marks map (not the roster row) so a
  // student's cell starts Blank and only commits once the faculty taps.
  const cycleMark = (id: string) => {
    setMarks((prev) => {
      const copy = { ...prev };
      if (!copy[id]) copy[id] = "present";
      else if (copy[id] === "present") copy[id] = "absent";
      else delete copy[id]; // back to Blank
      return copy;
    });
  };

  const markOf = (id: string) => marks[id] ?? null;
  const isPresent = (id: string) => markOf(id) === "present";
  const isAbsent = (id: string) => markOf(id) === "absent";

  const commitAttendance = async () => {
    if (!selectedPeriod) return;
    setCommitting(true);
    setLoadError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/faculty/attendance/take", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: selectedPeriod.id,
          entries: students.map((s) => ({
            studentId: s.id,
            present: isPresent(s.id),
            marked: markOf(s.id) !== null,
          })),
        }),
      });
      const json = await res.json().catch(() => ({ success: false }));
      if (!res.ok || !json?.success) {
        throw new Error(
          json?.error?.message ?? json?.error ?? `HTTP ${res.status}`,
        );
      }
      setNotice(`Attendance committed for ${selectedPeriod.subject}.`);
      // Refresh roster
      await loadRoster(selectedPeriod);
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Could not commit attendance.",
      );
    } finally {
      setCommitting(false);
    }
  };

  const headcount = useMemo(() => {
    const total = students.length;
    const present = students.filter((s) => isPresent(s.id)).length;
    const absent = students.filter((s) => isAbsent(s.id)).length;
    const unmarked = total - present - absent;
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, unmarked, pct };
  }, [students, marks]);

  const pendingCount = periods.filter((p) => p.confirmed === null).length;
  const confirmedCount = periods.filter((p) => p.confirmed === true).length;
  const cancelledCount = periods.filter((p) => p.confirmed === false).length;

  return (
    <div className={FACULTY_PAGE_CLASS}>
      <FacultyPageHeader
        title="Pre-Class Confirmation"
        subtitle="Confirm classes ~1 hour ahead, take roll call, and track headcounts."
        icon={Bell}
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadPeriods()}
              disabled={loading}
              className={facultyButtonClass("secondary", "md")}
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              Refresh
            </button>
            <a
              href="/faculty/attendance/take"
              className={facultyButtonClass("primary", "md")}
            >
              Take attendance
            </a>
          </>
        }
      />

      <FacultyAlert tone="info">
        Upcoming periods in the next 2 days: {periods.length} total · {pendingCount}{" "}
        pending confirmation. Confirming keeps students informed and prevents false
        zero-attendance gaps.
      </FacultyAlert>

      {loadError && (
        <FacultyAlert
          tone="danger"
          action={
            <button
              type="button"
              onClick={() => void loadPeriods()}
              className={facultyButtonClass("secondary", "md")}
            >
              Retry
            </button>
          }
        >
          {loadError}
        </FacultyAlert>
      )}
      {notice && <FacultyAlert tone="success">{notice}</FacultyAlert>}

      {/* ── Pre-Class Readiness Banners ── */}
      <FacultyCard
        title="Pre-Class Readiness (~1 hour before)"
        icon={Bell}
        description={`${periods.length} upcoming period${periods.length === 1 ? "" : "s"} · ${pendingCount} pending`}
      >
        {loading ? (
          <FacultyInlineLoading label="Loading upcoming periods…" />
        ) : periods.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
            No upcoming periods in the next 2 days.
          </div>
        ) : (
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {periods.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "rounded-xl border border-border border-l-4 bg-bg-surface p-4",
                  p.confirmed === true
                    ? "border-l-action-success"
                    : p.confirmed === false
                      ? "border-l-action-danger"
                      : "border-l-action-warning",
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bell
                        className="size-4 shrink-0 text-action-primary"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-text-primary">
                        {p.subject}
                      </span>
                      <span className="text-xs text-text-secondary">
                        Period {p.periodNo} · {p.startTime}–{p.endTime}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                      <span>{p.room}</span>
                      <span>· {p.className}</span>
                      <span>· {p.sessionDate}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" aria-hidden="true" /> Enrolled:{" "}
                        {p.enrolledCount || "—"}
                      </span>
                      {p.atRiskCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-action-warning">
                          <AlertTriangle className="size-3.5" aria-hidden="true" />{" "}
                          At-Risk: {p.atRiskCount}
                        </span>
                      )}
                      {p.gateStatus &&
                        p.gateStatus !== "CONFIRMED_UPCOMING" &&
                        p.gateStatus !== "PENDING" && (
                          <span className="inline-flex items-center gap-1 text-action-danger">
                            Blocked: {p.gateStatus}
                          </span>
                        )}
                    </div>
                    {p.confirmed === false && p.cancelledReason && (
                      <div className="mt-2 text-xs font-medium text-action-danger">
                        Cancelled: {p.cancelledReason}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {p.confirmed === null ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void confirmPeriod(p.id, true)}
                          disabled={confirming === p.id}
                          className={facultyButtonClass("success", "md")}
                        >
                          {confirming === p.id ? (
                            <Loader2
                              className="size-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2 className="size-4" aria-hidden="true" />
                          )}
                          YES — Class On
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCancelReason(true);
                            setSelectedPeriod(p);
                          }}
                          disabled={confirming === p.id}
                          className={facultyButtonClass("danger", "md")}
                        >
                          <XCircle className="size-4" aria-hidden="true" />
                          NO — Cancel
                        </button>
                      </>
                    ) : (
                      <Badge
                        variant={p.confirmed ? "success" : "error"}
                        dot={false}
                      >
                        {p.confirmed ? "Confirmed" : "Cancelled"}
                      </Badge>
                    )}
                    <button
                      type="button"
                      onClick={() => selectPeriod(p)}
                      className={facultyButtonClass(
                        "secondary",
                        "md",
                        "min-h-11 min-w-11 px-3",
                      )}
                      title="Open roll call"
                      aria-label={`Open roll call for ${p.subject} period ${p.periodNo}`}
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </FacultyCard>

      {/* ── Cancel reason modal ── */}
      <Modal
        isOpen={showCancelReason && Boolean(selectedPeriod)}
        onClose={() => {
          setShowCancelReason(false);
          setSelectedPeriod(null);
          setCancelReason("");
        }}
        title="Cancel / Reschedule Period"
        size="sm"
      >
        {selectedPeriod && (
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              Reason for{" "}
              <strong className="text-text-primary">{selectedPeriod.subject}</strong>{" "}
              (Period {selectedPeriod.periodNo})
            </p>
            <label className="block text-xs font-semibold text-text-secondary">
              Cancellation reason
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">Select reason…</option>
                <option value="Class adjustment">Class adjustment</option>
                <option value="Lab swap">Lab swap</option>
                <option value="Duty leave">Duty leave</option>
                <option value="Faculty unavailable">Faculty unavailable</option>
                <option value="Holiday">Holiday</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowCancelReason(false);
                  setSelectedPeriod(null);
                  setCancelReason("");
                }}
                className={facultyButtonClass("ghost", "md")}
              >
                Back
              </button>
              <button
                type="button"
                onClick={() =>
                  void confirmPeriod(
                    selectedPeriod.id,
                    false,
                    cancelReason || "Cancelled",
                  )
                }
                disabled={!cancelReason || confirming === selectedPeriod.id}
                className={facultyButtonClass("danger", "md")}
              >
                {confirming === selectedPeriod.id ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <XCircle className="size-4" aria-hidden="true" />
                )}
                Confirm Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Period Roll Call & Headcount ── */}
      {selectedPeriod && (
        <FacultyCard
          title={`Roll Call — ${selectedPeriod.subject} (Period ${selectedPeriod.periodNo})`}
          description={`${selectedPeriod.className} · ${selectedPeriod.startTime}–${selectedPeriod.endTime}${selectedPeriod.room ? ` · ${selectedPeriod.room}` : ""}`}
          icon={Users}
        >
          <div className="space-y-4">
            {/* Headcount bar */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <FacultyStatCard
                label="Total enrolled"
                value={headcount.total || selectedPeriod.enrolledCount}
              />
              <FacultyStatCard
                label="Present"
                value={headcount.present}
                tone="success"
              />
              <FacultyStatCard
                label="Absent"
                value={headcount.absent}
                tone="danger"
              />
              <FacultyStatCard
                label="Unmarked"
                value={headcount.unmarked}
                tone="warning"
              />
              <FacultyStatCard label="Subject %" value={`${headcount.pct}%`} />
            </div>

            {rosterLoading ? (
              <FacultyInlineLoading label="Loading roster…" />
            ) : students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
                No students loaded. Select a period above.
              </div>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {students.map((s) => {
                    const badge = standingBadge(
                      s.standing,
                      minCiePct,
                      condonationPct,
                    );
                    const present = isPresent(s.id);
                    const absent = isAbsent(s.id);
                    return (
                      <li
                        key={s.id}
                        className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="break-words text-sm font-semibold text-text-primary">
                              {s.name}
                            </span>
                            <span className="font-mono text-xs text-text-muted">
                              {s.roll}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Percent className="size-3.5" aria-hidden="true" />
                              {s.subjectPct}%
                            </span>
                            <span className="tabular-nums">
                              {s.attended}/{s.total} periods
                            </span>
                            <span
                              className={cn(
                                "rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase",
                                badge.cls,
                              )}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => cycleMark(s.id)}
                          aria-label={`Cycle mark for ${s.name} (Blank → Present → Absent → Blank)`}
                          className={cn(
                            "inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 sm:w-36 sm:shrink-0",
                            present
                              ? "border-action-success/30 bg-action-success/10 text-action-success"
                              : absent
                                ? "border-action-danger/30 bg-action-danger/10 text-action-danger"
                                : "border-border bg-bg-elevated text-text-secondary hover:bg-bg-surface",
                          )}
                        >
                          {present ? (
                            <CheckCircle2 className="size-4" aria-hidden="true" />
                          ) : absent ? (
                            <UserX className="size-4" aria-hidden="true" />
                          ) : (
                            <span aria-hidden="true">·</span>
                          )}
                          {present ? "Present" : absent ? "Absent" : "Blank"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-text-muted">
                    {headcount.present} present · {headcount.absent} absent ·{" "}
                    {headcount.unmarked} unmarked
                  </span>
                  <button
                    type="button"
                    onClick={() => void commitAttendance()}
                    disabled={committing}
                    className={facultyButtonClass("primary", "md", "w-full sm:w-auto")}
                  >
                    {committing ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                    )}
                    Commit Attendance
                  </button>
                </div>
              </>
            )}
          </div>
        </FacultyCard>
      )}

      {/* ── Subject-Wise Attendance Ledger (drill-down) ── */}
      <FacultyCard title="Subject-Wise Attendance Ledger">
        <p className="text-xs text-text-secondary">
          Click any subject row to open period-by-period history, date filters, and
          dispute status.
        </p>
        <div className="mt-3 rounded-xl border border-dashed border-border p-4 text-center text-sm text-text-secondary">
          {selectedPeriod
            ? `Showing ${selectedPeriod.subject} for ${selectedPeriod.className}. Select a student's history from the roll call above to drill into session detail.`
            : "Select a period above to view its subject ledger and drill into individual student session history."}
        </div>
      </FacultyCard>

      {/* ── Admin / Head View Summary ── */}
      <FacultyCard title="Admin / Head View (HoD, OIE, Principal)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FacultyStatCard
            label="Confirmed periods"
            value={confirmedCount}
            tone="success"
          />
          <FacultyStatCard
            label="Pending confirmation"
            value={pendingCount}
            tone="warning"
          />
          <FacultyStatCard
            label="Cancelled / swapped"
            value={cancelledCount}
            tone="danger"
          />
        </div>
      </FacultyCard>
    </div>
  );
}
