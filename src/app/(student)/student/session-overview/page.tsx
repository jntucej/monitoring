// src/app/(student)/student/session-overview/page.tsx
//
// Student — session overview page. Shows ONLY sessions that already happened
// (attendance recorded). Each card: date, period, subject (topic), faculty who
// taught, hall, time, how many members attended, student's own present/absent
// status with check-in/check-out times.
//
// Universal layout — can be rendered for any student's session history.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  Users,
  UserRound,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SessionRecord {
  sessionDate: string;
  periodNo: number;
  subjectCode: string | null;
  facultyName: string | null;
  hall: string | null;
  startTime: string | null;
  endTime: string | null;
  attendanceCount: number;
  studentPresent: boolean;
  studentTimeIn: string | null;
  studentTimeOut: string | null;
}

interface SessionOverviewData {
  sessions: SessionRecord[];
  summary: { total: number; present: number; absent: number };
}

export default function StudentSessionOverviewPage() {
  const [data, setData] = useState<SessionOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/session-overview");
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load session overview");
    } catch {
      setError("Failed to load session overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-action-primary" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-6 text-sm text-action-danger">
        {error}
        <button
          type="button"
          onClick={() => void load()}
          className="mt-3 text-action-primary underline"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  const { sessions, summary } = data;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Review every completed class session with date, period, subject, faculty, hall, time, and attendance"
        contextLabel="Session overview"
        statusSummary="All class sessions where attendance was recorded — see who taught, what topic, and how many members attended."
        why="Track your complete session history to understand your attendance patterns and identify gaps."
        primaryAction={{ label: "Session distribution", href: "/student/session-distribution" }}
        secondaryAction={{ label: "Attendance summary", href: "/student/attendance" }}
      />
      <div>
        <h1 className="text-lg font-bold text-text-primary">Session overview</h1>
        <p className="text-xs text-text-muted">
          Every class session you attended — date, period, subject, faculty,
          hall, time, how many members came, and your status.
        </p>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-primary">
              {summary.total}
            </p>
            <p className="text-[10px] text-text-muted mt-0.5">Sessions held</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-success">
              {summary.present}
            </p>
            <p className="text-[10px] text-text-muted mt-0.5">Present</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-danger">
              {summary.absent}
            </p>
            <p className="text-[10px] text-text-muted mt-0.5">Absent</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-muted">
              {summary.total > 0
                ? Math.round((summary.present / summary.total) * 100)
                : 0}%
            </p>
            <p className="text-[10px] text-text-muted mt-0.5">Attendance %</p>
          </CardContent>
        </Card>
      </div>

      {/* Session cards */}
      {sessions.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-text-muted">
            <CalendarDays className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p>No sessions held yet.</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="divide-y divide-border space-y-3">
          {sessions.map((s, i) => (
            <li key={`${s.sessionDate}-${s.periodNo}-${i}`} className="px-4 py-3">
              <Card className="border border-border">
                <CardHeader
                  className="flex flex-row items-center justify-between space-y-0 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-sm font-medium text-text-primary truncate">
                      {s.subjectCode ?? "—"} {s.facultyName ? `· ${s.facultyName}` : ""}
                    </CardTitle>
                    <p className="text-[10px] text-text-muted mt-0.5">
                      {new Date(s.sessionDate).toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                      })}
                      {s.startTime && s.endTime ? ` · ${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)}` : ""}
                    </p>
                  </div>
                  <Badge
                    variant={s.studentPresent ? "entry" : "error"}
                    dot={false}
                    className="text-[10px] px-2 py-1 shrink-0"
                  >
                    {s.studentPresent ? "Present" : "Absent"}
                  </Badge>
                </CardHeader>
                <CardContent className="p-3 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-text-muted">Period</span>
                      <span className="text-text-primary font-medium">
                        P{s.periodNo}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-text-muted">Hall</span>
                      <span className="text-text-primary font-medium">
                        {s.hall ?? "—"}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-text-muted">Members</span>
                      <span className="text-text-primary font-medium">
                        {s.attendanceCount}
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-text-muted">Your status</span>
                      <span
                        className={
                          "text-text-primary font-medium " +
                          (s.studentPresent ? "text-action-success" : "text-action-danger")
                        }
                      >
                        {s.studentPresent ? "Present" : "Absent"}
                      </span>
                    </div>
                  </div>
                  {s.studentTimeIn || s.studentTimeOut ? (
                    <div className="flex items-center gap-2 text-[11px] text-text-muted">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>
                        {s.studentTimeIn ? `In: ${s.studentTimeIn.slice(0, 5)}` : "In: —"}
                        {s.studentTimeOut ? ` · Out: ${s.studentTimeOut.slice(0, 5)}` : ""}
                      </span>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {/* Drill-down navigation — connect this page to related records */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/student/session-distribution" className="text-xs text-action-primary underline">
          Session distribution →
        </Link>
        <Link href="/student/attendance" className="text-xs text-action-primary underline">
          Attendance summary →
        </Link>
        <Link href="/student/attendance/dispute" className="text-xs text-action-primary underline">
          File a dispute →
        </Link>
        <Link href="/student/academics" className="text-xs text-action-primary underline">
          Academic command centre →
        </Link>
      </div>      <DrillDownNav links={[
  { href: "/student/academics", label: "Academics" },
  { href: "/student/attendance", label: "Attendance" },
  { href: "/student/session-overview", label: "Session Overview" },
  { href: "/student/session-distribution", label: "Distribution" },
  { href: "/student/attendance/dispute", label: "Dispute" },
]} />

    </div>
  );
}