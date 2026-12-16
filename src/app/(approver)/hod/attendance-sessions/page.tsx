"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Clock, Users, AlertTriangle, CheckCircle2, CalendarClock } from "lucide-react";

interface SessionItem {
  session_id: string;
  class_id: string;
  class_label: string;
  period_no: number;
  start_time: string;
  end_time: string;
  room: string;
  faculty_name: string | null;
  status: "live" | "ended" | "upcoming";
  confirmation_state: string | null;
  roster_size: number;
  present: number;
  absent: number;
  late: number;
  open_disputes: number;
  leave_covered_absences: number;
}

interface SessionsResponse {
  date: string;
  sessions: SessionItem[];
  live: number;
  ended: number;
  openDisputes: number;
  leaveCovered: number;
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function SessionsInner() {
  const { data, loading, error } = useApiResource<SessionsResponse>(
    "/api/hod/attendance-sessions",
    { enabled: true }
  );
  const sessions = data?.sessions ?? [];

  const statusBadge = (s: SessionItem["status"]) =>
    s === "live"
      ? <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 animate-pulse">LIVE</span>
      : s === "ended"
      ? <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-bg-elevated text-text-muted">ENDED</span>
      : <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-500">UPCOMING</span>;

  return (
    <WidgetBoundary title="Today's Sessions — HOD View">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="HOD"
          purpose="Today's class sessions for your department — live state, roll-call tallies, open disputes, and leave-covered absences in one view."
          why="HODs need to know who is legitimately out on hostel leave vs. no-show, and which sessions have open disputes to follow up."
          contextLabel="Attendance sessions"
          statusSummary={`${data?.live ?? 0} live · ${data?.ended ?? 0} ended · ${data?.openDisputes ?? 0} open disputes`}
          severity={(data?.openDisputes ?? 0) > 0 ? "warn" : "info"}
        />
        {error && <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10">{error}</div>}
        {loading && !data && <div className="surface-card p-6 text-center text-xs text-text-muted">Loading…</div>}
        {!loading && sessions.length === 0 && (
          <div className="surface-card p-6 text-center text-sm text-text-muted">
            <CalendarClock className="w-6 h-6 mx-auto mb-2 text-text-muted" />
            No sessions recorded for today in your department.
          </div>
        )}
        <div className="space-y-2">
          {sessions.map((s) => (
            <div key={s.session_id} className="surface-card p-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  {statusBadge(s.status)}
                  <span className="text-sm font-medium text-text-primary truncate">
                    {s.class_label} · P{s.period_no}
                  </span>
                  {s.faculty_name && <span className="text-xs text-text-muted">{s.faculty_name}</span>}
                </div>
                <div className="text-xs text-text-muted">
                  {DAY_NAMES[new Date().getDay()]} {s.start_time}–{s.end_time}
                  {s.room && ` · ${s.room}`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
                <span className="inline-flex items-center gap-1 text-text-muted">
                  <Users className="w-3 h-3" />
                  Roster {s.roster_size}
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-500">
                  <CheckCircle2 className="w-3 h-3" />
                  Present {s.present}
                </span>
                <span className="inline-flex items-center gap-1 text-rose-400">
                  Absent {s.absent}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-500">
                  Late {s.late}
                </span>
                {s.open_disputes > 0 && (
                  <span className="inline-flex items-center gap-1 text-rose-500">
                    <AlertTriangle className="w-3 h-3" />
                    {s.open_disputes} open dispute{s.open_disputes > 1 ? "s" : ""}
                  </span>
                )}
                {s.leave_covered_absences > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-500">
                    <Clock className="w-3 h-3" />
                    {s.leave_covered_absences} absent with approved hostel leave
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        {data && (data.leaveCovered ?? 0) > 0 && (
          <div className="surface-card p-3 border-l-2 border-amber-500">
            <div className="text-xs text-text-muted">
              {data.leaveCovered} student(s) absent today with an approved hostel-leave window — legitimate absences, not no-shows.
            </div>
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}

export default function HodAttendanceSessionsPage() {
  return (
    <AuthGuard allowedRoles={["hod", "admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <SessionsInner />
      </Suspense>
    </AuthGuard>
  );
}
