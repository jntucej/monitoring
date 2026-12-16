"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Clock, Users, AlertTriangle, CheckCircle2, CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";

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

function StatusBadge({ status }: { status: SessionItem["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
        status === "live"
          ? "border-action-success/25 bg-action-success/10 text-action-success"
          : status === "ended"
            ? "border-border bg-bg-elevated text-text-muted"
            : "border-action-info/25 bg-action-info/10 text-action-info",
      )}
    >
      {status}
    </span>
  );
}

function SessionsInner() {
  const { data, loading, error } = useApiResource<SessionsResponse>(
    "/api/hod/attendance-sessions",
    { enabled: true }
  );
  const sessions = data?.sessions ?? [];

  return (
    <WidgetBoundary title="Today's Sessions — HOD View">
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
        <ContextSituationBar
          roleLabel="HOD"
          purpose="Today's class sessions for your department — live state, roll-call tallies, open disputes, and leave-covered absences in one view."
          why="HODs need to know who is legitimately out on hostel leave vs. no-show, and which sessions have open disputes to follow up."
          contextLabel="Attendance sessions"
          statusSummary={`${data?.live ?? 0} live · ${data?.ended ?? 0} ended · ${data?.openDisputes ?? 0} open disputes`}
          severity={(data?.openDisputes ?? 0) > 0 ? "warn" : "info"}
        />

        {error && (
          <div role="alert" className="rounded-xl border border-action-danger/25 bg-action-danger/10 p-3 text-sm text-action-danger">
            Failed to load today's sessions. {error}
          </div>
        )}
        {loading && !data && (
          <div className="surface-card p-6 text-center text-sm text-text-muted" role="status">
            Loading sessions…
          </div>
        )}
        {!loading && !error && sessions.length === 0 && (
          <div className="surface-card p-8 text-center text-sm text-text-muted">
            <CalendarClock className="mx-auto mb-2 size-6 text-text-muted" aria-hidden="true" />
            No sessions recorded for today in your department.
          </div>
        )}

        <div className="space-y-2">
          {sessions.map((s) => (
            <article key={s.session_id} className="surface-card min-w-0 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <StatusBadge status={s.status} />
                  <span className="truncate text-sm font-semibold text-text-primary">
                    {s.class_label} · P{s.period_no}
                  </span>
                  {s.faculty_name && (
                    <span className="truncate text-xs text-text-muted">{s.faculty_name}</span>
                  )}
                </div>
                <div className="text-xs tabular-nums text-text-muted">
                  {DAY_NAMES[new Date().getDay()]} {s.start_time}–{s.end_time}
                  {s.room && ` · ${s.room}`}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                <span className="inline-flex items-center gap-1 text-text-muted">
                  <Users className="size-3.5" aria-hidden="true" />
                  Roster {s.roster_size}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-action-success">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Present {s.present}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-action-danger">
                  Absent {s.absent}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-action-warning">
                  Late {s.late}
                </span>
                {s.open_disputes > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-action-danger">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {s.open_disputes} open dispute{s.open_disputes > 1 ? "s" : ""}
                  </span>
                )}
                {s.leave_covered_absences > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-action-warning">
                    <Clock className="size-3.5" aria-hidden="true" />
                    {s.leave_covered_absences} absent with approved hostel leave
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>

        {data && (data.leaveCovered ?? 0) > 0 && (
          <div className="rounded-xl border border-action-warning/25 border-l-4 border-l-action-warning bg-action-warning/10 p-3 text-sm text-action-warning">
            {data.leaveCovered} student(s) absent today with an approved hostel-leave window — legitimate absences, not no-shows.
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
