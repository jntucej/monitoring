"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, CheckCircle2, XCircle, Users, UserX, AlertTriangle,
  ChevronRight, Loader2, Percent,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { useCatalog } from "@/hooks/useCatalog";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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

function standingBadge(standing: Student["standing"]) {
  if (standing === "SAFE") return { label: "Safe ≥75%", cls: "bg-emerald-500/15 text-action-success" };
  if (standing === "CONDONATION") return { label: "Condonation 65–74%", cls: "bg-amber-500/15 text-action-warning" };
  return { label: "Detained <65%", cls: "bg-rose-500/15 text-action-danger" };
}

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

  // Catalog-driven thresholds for the 1-tap Blank → Green → Red roll call.
  const { catalog } = useCatalog();
  const minCiePct = catalog?.facultyGatekeeper?.attendancePolicy?.minCiePct ?? null;
  const condonationPct = catalog?.facultyGatekeeper?.attendancePolicy?.condonationPct ?? null;

  // Roster marks keyed by student id — "blank" (unmarked) defaults to null.
  const [marks, setMarks] = useState<Record<string, "present" | "absent" | null>>({});

  const loadPeriods = useCallback(async () => {
    setLoading(true);
    try {
      // The strict "confirmed upcoming" feed classifies every scheduled
      // session (scheduled / holiday / cancelled / skipped / past / pending /
      // confirmed). Past slots are dropped here — they belong to history.
      const res = await fetch("/api/faculty/attendance/upcoming?days=2", { headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({ success: false, data: null }));
      const data = json?.data ?? {};
      const rows: UpcomingRow[] = [
        ...(Array.isArray(data.confirmed) ? data.confirmed : []),
        ...(Array.isArray(data.excluded) ? data.excluded : []),
      ].filter((r) => r.status !== "PAST");

      const normalized: Period[] = rows
        .sort((a, b) => (a.sessionDate === b.sessionDate
          ? a.startTime.localeCompare(b.startTime)
          : a.sessionDate.localeCompare(b.sessionDate)))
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
          cancelledReason: r.status && r.status !== "CONFIRMED_UPCOMING" ? r.reason : undefined,
          gateStatus: r.status,
        }));
      setPeriods(normalized);
    } catch (e) {
      console.error("periods", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPeriods(); }, [loadPeriods]);

  const loadRoster = useCallback(async (period: Period) => {
    setRosterLoading(true);
    try {
      const res = await fetch(`/api/faculty/attendance/roster?classId=${encodeURIComponent(period.classId)}&periodId=${encodeURIComponent(period.id)}`, { headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({ success: false, data: [] }));
      const items = Array.isArray(json?.data) ? json.data : Array.isArray(json?.data?.items) ? json.data.items : [];
      const normalized: Student[] = items.map((s: any, i: number) => ({
        id: s.id ?? s.studentId ?? `s-${i}`,
        name: s.name ?? "Student",
        roll: s.roll ?? s.rollNumber ?? "—",
        subjectPct: s.subjectPct ?? s.attendancePct ?? 0,
        attended: s.attended ?? 0,
        total: s.total ?? 0,
        standing: s.standing ?? (
          minCiePct != null && s.subjectPct >= minCiePct ? "SAFE"
          : condonationPct != null && s.subjectPct >= condonationPct ? "CONDONATION"
          : s.subjectPct >= 65 ? "CONDONATION" : "DETAINED"),
        present: s.present ?? false,
      }));
      setStudents(normalized);
      // Seed each student's roll-call cell as Blank (unmarked) unless the
      // roster already carries today's mark for this class.
      const seed: Record<string, "present" | "absent" | null> = {};
      for (const st of normalized) seed[st.id] = st.present ? "present" : null;
      setMarks(seed);
    } catch (e) {
      console.error("roster", e);
    } finally {
      setRosterLoading(false);
    }
  }, []);

  const selectPeriod = (p: Period) => {
    setSelectedPeriod(p);
    loadRoster(p);
  };

  const confirmPeriod = async (periodId: string, yes: boolean, reason?: string) => {
    const period = periods.find((p) => p.id === periodId) ?? selectedPeriod;
    if (!period) return;
    setConfirming(periodId);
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
      if (json?.success) {
        setPeriods((prev) => prev.map((p) =>
          p.id === periodId
            ? {
                ...p,
                confirmed: yes,
                gateStatus: yes ? "CONFIRMED_UPCOMING" : "CANCELLED",
                cancelledReason: yes ? undefined : reason,
              }
            : p
        ));
        if (selectedPeriod?.id === periodId) {
          setSelectedPeriod((prev) => prev
            ? { ...prev, confirmed: yes, cancelledReason: yes ? undefined : reason }
            : prev);
        }
      }
    } catch (e) {
      console.error("confirm", e);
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
    try {
      const res = await fetch("/api/faculty/attendance/take", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: selectedPeriod.id,
          entries: students.map((s) => ({ studentId: s.id, present: isPresent(s.id), marked: markOf(s.id) !== null })),
        }),
      });
      const json = await res.json().catch(() => ({ success: false }));
      if (json?.success) {
        // Refresh roster
        loadRoster(selectedPeriod);
      }
    } catch (e) {
      console.error("commit", e);
    } finally {
      setCommitting(false);
    }
  };

  const headcount = useMemo(() => {
    const total = students.length;
    const present = students.filter((s) => isPresent(s.id)).length;
    const absent = students.filter((s) => isAbsent(s.id)).length;
    const unmarked = total - present - absent;
    const late = 0; // late-permitted is not a roll-call state here
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, unmarked, late, pct };
  }, [students, marks]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 py-4 md:py-6">
      <PageHeader title="Pre-Class Confirmation & Period Attendance" subtitle="Confirm classes ~1 hour ahead, take roll call, track headcounts" />

      <ContextSituationBar
        roleLabel="Faculty"
        purpose="Confirm upcoming periods, take roll call, monitor headcounts and attendance standing."
        why="Pre-class confirmation prevents false zero-attendance gaps and keeps students informed."
        contextLabel="Pre-Class & Attendance"
        statusSummary={`${periods.length} upcoming period${periods.length === 1 ? "" : "s"}. ${periods.filter((p) => p.confirmed === null).length} pending confirmation.`}
        primaryAction={{ label: "Attendance", href: "/faculty/attendance" }}
        secondaryAction={{ label: "My Classes", href: "/faculty/my-classes" }}
      />

      {/* ── Pre-Class Readiness Banners ── */}
      <WidgetBoundary title="Pre-Class Readiness (~1 hour before)">
        {loading ? (
          <div className="space-y-2">{[1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
        ) : periods.length === 0 ? (
          <p className="text-sm text-text-muted py-4 text-center">No upcoming periods in the next 2 days.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto space-y-3 pr-1">
            {periods.map((p) => (
              <div
                key={p.id}
                className={`surface-card p-4 border-l-4 ${
                  p.confirmed === true ? "border-l-emerald-500" :
                  p.confirmed === false ? "border-l-rose-500" : "border-l-amber-500"
                }`}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Bell className="w-4 h-4 text-indigo-400" />
                      <span className="text-sm font-semibold text-text-primary">{p.subject}</span>
                      <span className="text-xs text-text-muted">Period {p.periodNo} · {p.startTime}–{p.endTime}</span>
                      <span className="text-xs text-text-muted">· {p.room}</span>
                      <span className="text-xs text-text-muted">· {p.className}</span>
                      <span className="text-xs text-text-muted">· {p.sessionDate}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs text-text-muted">
                      <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Enrolled: {p.enrolledCount || "—"}</span>
                      {p.atRiskCount > 0 && (
                        <span className="inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> At-Risk: {p.atRiskCount}</span>
                      )}
                      {p.gateStatus && p.gateStatus !== "CONFIRMED_UPCOMING" && p.gateStatus !== "PENDING" && (
                        <span className="inline-flex items-center gap-1 text-rose-400">Blocked: {p.gateStatus}</span>
                      )}
                    </div>
                    {p.confirmed === false && p.cancelledReason && (
                      <div className="mt-1 text-xs text-rose-400">Cancelled: {p.cancelledReason}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {p.confirmed === null ? (
                      <>
                        <button
                          onClick={() => confirmPeriod(p.id, true)}
                          disabled={confirming === p.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {confirming === p.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          YES — Class On
                        </button>
                        <button
                          onClick={() => { setShowCancelReason(true); setSelectedPeriod(p); }}
                          disabled={confirming === p.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> NO — Cancel
                        </button>
                      </>
                    ) : (
                      <span className={`text-xs font-bold uppercase px-2 py-1 rounded ${p.confirmed ? "bg-emerald-500/15 text-action-success" : "bg-rose-500/15 text-action-danger"}`}>
                        {p.confirmed ? "Confirmed" : "Cancelled"}
                      </span>
                    )}
                    <button
                      onClick={() => selectPeriod(p)}
                      className="p-1.5 rounded hover:bg-bg-elevated"
                      title="Open roll call"
                    >
                      <ChevronRight className="w-4 h-4 text-text-muted" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </WidgetBoundary>

      {/* ── Cancel reason modal ── */}
      {showCancelReason && selectedPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="surface-card w-full max-w-md p-5 space-y-3">
            <h3 className="text-sm font-semibold">Cancel / Reschedule Period</h3>
            <p className="text-xs text-text-muted">Reason for {selectedPeriod.subject} (Period {selectedPeriod.periodNo})</p>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full bg-bg-elevated border border-border rounded px-2 py-1.5 text-sm"
            >
              <option value="">Select reason…</option>
              <option value="Class adjustment">Class adjustment</option>
              <option value="Lab swap">Lab swap</option>
              <option value="Duty leave">Duty leave</option>
              <option value="Faculty unavailable">Faculty unavailable</option>
              <option value="Holiday">Holiday</option>
              <option value="Other">Other</option>
            </select>
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => confirmPeriod(selectedPeriod.id, false, cancelReason || "Cancelled")}
                disabled={!cancelReason}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-500 text-white text-sm disabled:opacity-50"
              >
                Confirm Cancel
              </button>
              <button onClick={() => { setShowCancelReason(false); setSelectedPeriod(null); setCancelReason(""); }} className="px-3 py-1.5 text-sm text-muted hover:text-text-primary">
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Period Roll Call & Headcount ── */}
      {selectedPeriod && (
        <WidgetBoundary title={`Roll Call — ${selectedPeriod.subject} (Period ${selectedPeriod.periodNo})`}>
          {/* Headcount bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
            <div className="surface-card p-3 text-center">
              <div className="text-xs text-text-muted">Total Enrolled</div>
              <div className="text-xl font-bold text-text-primary">{headcount.total || selectedPeriod.enrolledCount}</div>
            </div>
            <div className="surface-card p-3 text-center">
              <div className="text-xs text-text-muted">Present</div>
              <div className="text-xl font-bold text-action-success">{headcount.present}</div>
            </div>
            <div className="surface-card p-3 text-center">
              <div className="text-xs text-text-muted">Absent</div>
              <div className="text-xl font-bold text-action-danger">{headcount.absent}</div>
            </div>
            <div className="surface-card p-3 text-center">
              <div className="text-xs text-text-muted">Unmarked</div>
              <div className="text-xl font-bold text-text-muted">{headcount.unmarked}</div>
            </div>
            <div className="surface-card p-3 text-center">
              <div className="text-xs text-text-muted">Subject %</div>
              <div className="text-xl font-bold text-text-primary">{headcount.pct}%</div>
            </div>
          </div>

          {rosterLoading ? (
            <div className="flex justify-center py-8">
              <div className="size-6 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : students.length === 0 ? (
            <p className="text-sm text-text-muted py-4 text-center">No students loaded. Select a period above.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-text-muted border-b border-border">
                      <th className="p-3 text-left">Student</th>
                      <th className="p-3 text-left">Roll</th>
                      <th className="p-3 text-left">Subject %</th>
                      <th className="p-3 text-left">Periods (Att/Held)</th>
                      <th className="p-3 text-left">Standing</th>
                      <th className="p-3 text-left">Present?</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {students.map((s) => {
                      const badge = standingBadge(s.standing);
                      return (
                        <tr key={s.id} className="hover:bg-bg-elevated/40">
                          <td className="p-3 text-text-primary font-medium">{s.name}</td>
                          <td className="p-3 text-text-muted font-mono text-xs">{s.roll}</td>
                          <td className="p-3 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Percent className="w-3.5 h-3.5 text-text-muted" />
                              {s.subjectPct}%
                            </span>
                          </td>
                          <td className="p-3 tabular-nums text-text-muted">{s.attended}/{s.total}</td>
                          <td className="p-3">
                            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="p-3">
                            <button
                              onClick={() => cycleMark(s.id)}
                              aria-label="Cycle mark (Blank → Present → Absent → Blank)"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                                isPresent(s.id)
                                  ? "bg-emerald-500/15 text-action-success"
                                  : isAbsent(s.id)
                                    ? "bg-rose-500/15 text-action-danger"
                                    : "bg-bg-elevated text-text-muted hover:bg-surface-2"
                              }`}
                            >
                              {isPresent(s.id)
                                ? <CheckCircle2 className="w-3.5 h-3.5" />
                                : isAbsent(s.id)
                                  ? <UserX className="w-3.5 h-3.5" />
                                  : <span className="text-xs">·</span>}
                              {isPresent(s.id) ? "Present" : isAbsent(s.id) ? "Absent" : "Blank"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-border/40">
                <button
                  onClick={commitAttendance}
                  disabled={committing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-indigo-500 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {committing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Commit Attendance
                </button>
                <span className="text-xs text-text-muted">
                  {students.filter((s) => !s.present).length} absent · {students.filter((s) => s.present).length} present
                </span>
              </div>
            </>
          )}
        </WidgetBoundary>
      )}

      {/* ── Subject-Wise Attendance Ledger (drill-down) ── */}
      <WidgetBoundary title="Subject-Wise Attendance Ledger">
        <p className="text-xs text-text-muted mb-3">
          Click any subject row to open period-by-period history, date filters, and dispute status.
        </p>
        <div className="surface-card p-4 text-center text-sm text-text-muted">
          Select a period above to view its subject ledger and drill into individual student session history.
        </div>
      </WidgetBoundary>

      {/* ── Admin / Head View Summary ── */}
      <WidgetBoundary title="Admin / Head View (HoD, OIE, Principal)">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="surface-card p-4">
            <div className="text-xs text-text-muted">Confirmed Periods</div>
            <div className="text-2xl font-bold text-action-success">{periods.filter((p) => p.confirmed === true).length}</div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-text-muted">Pending Confirmation</div>
            <div className="text-2xl font-bold text-action-warning">{periods.filter((p) => p.confirmed === null).length}</div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-text-muted">Cancelled / Swapped</div>
            <div className="text-2xl font-bold text-action-danger">{periods.filter((p) => p.confirmed === false).length}</div>
          </div>
        </div>
      </WidgetBoundary>

      <DrillDownNav links={[
        { href: "/faculty/attendance", label: "Attendance" },
        { href: "/faculty/attendance/live", label: "Live Roll Call" },
        { href: "/faculty/attendance/take", label: "Take Attendance" },
        { href: "/faculty/my-classes", label: "My Classes" },
        { href: "/admin/attendance", label: "Admin Attendance" },
      ]} />
    </div>
  );
}