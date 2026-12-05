"use client";

/**
 * /class-sessions/[sessionId] — one class session in full.
 *
 * The HOD timetable and the faculty attendance views list many periods. This
 * is the "specific event" surface a period drills into: when it runs, who
 * teaches it, where, the live/upcoming/ended state, the roster's attendance
 * for that session's date, and the student-review aggregate.
 */
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  DoorOpen,
  Loader2,
  MapPin,
  Star,
  UserRound,
  Users,
} from "lucide-react";
import { GuardedPage } from "@/components/shared/GuardedPage";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

interface SessionStudent {
  id: string;
  name: string;
  roll: string;
  status: "present" | "absent" | "late" | "none";
  timeIn: string | null;
}

interface SessionData {
  session: {
    sessionId: string;
    classId: string;
    className: string;
    section: string;
    year: number;
    department: string;
    periodNo: number;
    startTime: string | null;
    endTime: string | null;
    room: string | null;
    facultyId: string | null;
    facultyName: string | null;
    sessionDate: string;
    dayOfWeek: number | null;
    dayName: string | null;
    status: "live" | "upcoming" | "ended" | "scheduled";
  };
  students: SessionStudent[];
  summary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    notMarked: number;
  };
  reviews: { count: number; average: number | null };
}

const STATUS_TONE: Record<SessionData["session"]["status"], string> = {
  live: "bg-emerald-500/15 text-action-success",
  upcoming: "bg-sky-500/15 text-action-info",
  ended: "bg-[var(--bg-raised)] text-text-muted",
  scheduled: "bg-[var(--bg-raised)] text-text-muted",
};

const STUDENT_TONE: Record<SessionStudent["status"], string> = {
  present: "bg-emerald-500/15 text-action-success",
  absent: "bg-rose-500/15 text-rose-400",
  late: "bg-amber-500/15 text-amber-400",
  none: "bg-[var(--bg-raised)] text-text-muted",
};

function SessionDetailInner() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = decodeURIComponent(String(params?.sessionId ?? ""));

  const [data, setData] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/class-sessions/${encodeURIComponent(sessionId)}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          (json?.error as { message?: string } | undefined)?.message ??
            `Could not load this session (${res.status})`,
        );
      }
      setData(json.data as SessionData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this session");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const s = data?.session;

  return (
    <GuardedPage
      allowedRoles={[
        "hod",
        "dean",
        "principal",
        "vice_principal",
        "supervisor",
        "faculty",
        "admin",
        "sysadmin",
      ]}
    >
      <div className="mx-auto max-w-5xl space-y-4 px-4 pb-10 pt-4 sm:px-6">
        <ContextSituationBar
          roleLabel="Class Session"
          purpose="See one period in full: schedule, teacher, roster attendance, and reviews."
          why="Timetable and attendance lists summarise many periods; the session itself carries the roster and review context."
          contextLabel="Session Detail"
          statusTone={s?.status === "live" ? "ok" : s?.status === "ended" ? "info" : "info"}
          statusPill={
            s ? s.status.charAt(0).toUpperCase() + s.status.slice(1) : "Loading"
          }
          statusSummary={
            s
              ? `${s.className} · ${s.dayName ?? ""} P${s.periodNo} · ${s.startTime ?? "—"}–${s.endTime ?? "—"}`
              : "Loading session…"
          }
          primaryAction={{ label: "Timetable", href: "/hod/schedule" }}
          secondaryAction={{ label: "Attendance", href: "/hod/attendance" }}
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
          </button>
          {s && (
            <Link
              href={`/hod/classes/${encodeURIComponent(s.classId)}/attendance`}
              className="text-xs font-semibold text-action-primary hover:underline"
            >
              Class attendance overview
            </Link>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface p-6 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
            Loading session…
          </div>
        ) : error || !data || !s ? (
          <div className="rounded-xl border border-border bg-bg-surface p-6">
            <p className="text-sm font-semibold text-action-danger">
              {error ?? "Session not found"}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              This period may have been rescheduled, or it is outside your department.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <header className="rounded-xl border border-border bg-bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STATUS_TONE[s.status]}`}
                >
                  {s.status}
                </span>
                <span className="rounded-full bg-[var(--bg-raised)] px-2 py-0.5 text-[11px] font-semibold text-text-muted">
                  Period {s.periodNo}
                </span>
              </div>
              <h1 className="mt-2 text-xl font-bold text-text-primary sm:text-2xl">
                {s.className}
              </h1>
              <p className="mt-1 text-sm text-text-secondary">
                {s.dayName ?? "—"} · {s.sessionDate} · {s.startTime ?? "—"}–{s.endTime ?? "—"}
              </p>
            </header>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <UserRound className="h-3.5 w-3.5" aria-hidden /> Faculty
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {s.facultyName ?? "Unassigned"}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <MapPin className="h-3.5 w-3.5" aria-hidden /> Room
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">{s.room ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Date
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">{s.sessionDate}</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-surface p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  <Star className="h-3.5 w-3.5" aria-hidden /> Reviews
                </div>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  {data.reviews.average != null
                    ? `${data.reviews.average.toFixed(1)} / 5`
                    : "No reviews"}
                </p>
                <p className="text-xs text-text-muted">
                  {data.reviews.count} review{data.reviews.count === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Present", value: data.summary.present, tone: "text-action-success" },
                { label: "Absent", value: data.summary.absent, tone: "text-rose-400" },
                { label: "Late", value: data.summary.late, tone: "text-amber-400" },
                { label: "Not marked", value: data.summary.notMarked, tone: "text-text-muted" },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-border bg-bg-surface p-3 text-center"
                >
                  <div className={`text-lg font-bold ${k.tone}`}>{k.value}</div>
                  <div className="text-[11px] uppercase tracking-wide text-text-muted">
                    {k.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border bg-bg-surface">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-text-primary">
                  Roster · {data.summary.total} students
                </h2>
                <Link
                  href={`/hod/classes/${encodeURIComponent(s.classId)}/attendance`}
                  className="text-xs font-semibold text-action-primary hover:underline"
                >
                  Open class
                </Link>
              </div>
              {data.students.length === 0 ? (
                <p className="px-4 py-6 text-sm text-text-muted">
                  No students found for this class group.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.students.map((st) => (
                    <li
                      key={st.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/hod/students/${encodeURIComponent(st.id)}`}
                          className="truncate text-sm font-medium text-text-primary hover:underline"
                        >
                          {st.name}
                        </Link>
                        <p className="text-xs text-text-muted">{st.roll}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {st.timeIn && (
                          <span className="hidden text-xs text-text-muted sm:inline">
                            {st.timeIn.slice(11, 16)}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STUDENT_TONE[st.status]}`}
                        >
                          {st.status === "none" ? "not marked" : st.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </GuardedPage>
  );
}

export default function ClassSessionDetailPage() {
  return (
    <Suspense fallback={<AppLoadingScreen />}>
      <SessionDetailInner />
    </Suspense>
  );
}
