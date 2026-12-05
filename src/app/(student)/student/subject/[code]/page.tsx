// src/app/(student)/student/subject/[code]/page.tsx
//
// Student — subject detail page: per-subject attendance, sessions, faculty,
// topics covered, and attendance trend.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, BookOpen, UserRound, CalendarDays, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface SubjectDetail {
  code: string;
  name: string;
  faculty: string;
  facultyId: string | null;
  totalSessions: number;
  present: number;
  absent: number;
  attendancePct: number;
  sessions: Array<{
    sessionDate: string;
    periodNo: number;
    topic: string | null;
    facultyName: string | null;
    hall: string | null;
    startTime: string | null;
    endTime: string | null;
    attendanceCount: number;
    studentPresent: boolean;
  }>;
}

export default function StudentSubjectDetailPage() {
  const params = useParams();
  const code = params?.code as string;
  const [data, setData] = useState<SubjectDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!code) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/subject-detail?code=${encodeURIComponent(code)}`);
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load subject detail");
    } catch {
      setError("Failed to load subject detail");
    } finally {
      setLoading(false);
    }
  }, [code]);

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
        <button type="button" onClick={() => void load()} className="mt-3 text-action-primary underline">Retry</button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/student/attendance" className="text-text-muted hover:text-text-primary">
          <ChevronLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-lg font-bold text-text-primary">{data.name}</h1>
          <p className="text-xs text-text-muted">{data.code} · {data.faculty}</p>
        </div>
      </div>

      {/* Subject summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-primary">{data.totalSessions}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Sessions</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-success">{data.present}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Present</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-danger">{data.absent}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Absent</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-primary">{data.attendancePct}%</p>
            <p className="text-[10px] text-text-muted mt-0.5">Attendance</p>
          </CardContent>
        </Card>
      </div>

      {/* Faculty info */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 space-y-0">
          <UserRound className="w-4 h-4 text-action-primary" />
          <CardTitle className="text-sm font-medium">Faculty</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-text-primary">{data.faculty}</p>
          {data.facultyId && (
            <Link href={`/student/faculty/${data.facultyId}`} className="text-xs text-action-primary mt-1 inline-block hover:underline">
              View faculty profile →
            </Link>
          )}
        </CardContent>
      </Card>

      {/* Sessions list */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 space-y-0">
          <BookOpen className="w-4 h-4 text-action-primary" />
          <CardTitle className="text-sm font-medium">Sessions</CardTitle>
          <span className="text-xs text-text-muted">{data.sessions.length} recorded</span>
        </CardHeader>
        <CardContent className="p-0">
          {data.sessions.length === 0 ? (
            <div className="p-6 text-center text-sm text-text-muted">No sessions recorded.</div>
          ) : (
            <ul className="divide-y divide-border">
              {data.sessions.map((s, i) => (
                <li key={`${s.sessionDate}-${s.periodNo}-${i}`} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-text-primary">
                          {new Date(s.sessionDate).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}
                        </span>
                        <span className="text-[10px] text-text-muted">
                          P{s.periodNo} · {s.startTime?.slice(0, 5)}–{s.endTime?.slice(0, 5)}
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary mt-1">{s.topic ?? "Topic not recorded"}</p>
                      <p className="text-[10px] text-text-muted mt-0.5">
                        {s.hall ? `Hall: ${s.hall}` : "No hall"} · {s.facultyName ?? "TBA"} · {s.attendanceCount} attended
                      </p>
                    </div>
                    <Badge
                      variant={s.studentPresent ? "success" : "error"}
                      dot={false}
                      className="text-[10px] px-2 py-1 shrink-0"
                    >
                      {s.studentPresent ? "Present" : "Absent"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/student/session-overview" className="text-xs text-action-primary underline">Session overview →</Link>
        <Link href="/student/session-distribution" className="text-xs text-action-primary underline">Session distribution →</Link>
        <Link href="/student/attendance" className="text-xs text-action-primary underline">Attendance summary →</Link>
        <Link href="/student/academics" className="text-xs text-action-primary underline">Academic command centre →</Link>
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