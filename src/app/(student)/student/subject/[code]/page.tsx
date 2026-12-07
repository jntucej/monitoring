// src/app/(student)/student/subject/[code]/page.tsx
//
// Student — subject detail page: per-subject attendance, sessions, faculty,
// topics covered, and attendance trend.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, BookOpen, UserRound, Loader2 } from "lucide-react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { RingStat, InlineStat } from "@/components/shared/infographics";

interface SubjectDetail {
  code: string;
  name: string;
  programCode: string | null;
  semesterNo: number | null;
  credits: number | null;
  category: string | null;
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
    checkIn: string | null;
    checkOut: string | null;
    attendanceCount: number;
    studentPresent: boolean;
    status?: string;
  }>;
}

const STATUS_TONE: Record<string, BadgeVariant> = {
  PRESENT: "success",
  IN: "success",
  LATE: "dayout",
  ABSENT: "error",
  OUT: "error",
};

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

  const lastSession = data.sessions[0]?.sessionDate ?? null;

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/student/attendance" className="text-text-muted hover:text-text-primary" aria-label="Back to attendance">
          <ChevronLeft className="w-4 h-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold text-text-primary">{data.name}</h1>
          <p className="text-xs text-text-muted">
            {data.code}
            {data.programCode ? ` · ${data.programCode}` : ""}
            {data.semesterNo ? ` · Semester ${data.semesterNo}` : ""}
            {` · ${data.faculty}`}
          </p>
        </div>
      </div>

      {/* Subject summary — one gauge + compact counters share real data. */}
      <div className="grid gap-3 sm:grid-cols-2">
        <RingStat
          value={data.attendancePct}
          label="Attendance"
          tone={data.attendancePct >= 75 ? "ok" : data.attendancePct >= 60 ? "warn" : "danger"}
          gatePct={75}
          condPct={60}
          sub={`${data.present} present of ${data.totalSessions} recorded sessions`}
          href="/student/attendance"
        />
        <Card className="min-w-0">
          <CardContent className="grid h-full grid-cols-2 gap-4 p-4">
            <InlineStat label="Sessions" value={data.totalSessions} />
            <InlineStat label="Present" value={data.present} tone="ok" />
            <InlineStat label="Absent" value={data.absent} tone={data.absent > 0 ? "danger" : "neutral"} />
            <InlineStat
              label="Credits"
              value={data.credits ?? "—"}
              tone="neutral"
            />
            <InlineStat label="Category" value={data.category ?? "—"} />
            <InlineStat
              label="Last class"
              value={lastSession ? new Date(lastSession).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "—"}
            />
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
            <div className="p-6 text-center text-sm text-text-muted">No sessions recorded for this subject.</div>
          ) : (
            <ul className="divide-y divide-border">
              {data.sessions.map((s, i) => {
                const badgeTone = STATUS_TONE[s.status ?? ""] ?? (s.studentPresent ? "success" : "error");
                const slot = s.periodNo > 0 && s.startTime && s.endTime
                  ? `P${s.periodNo} · ${s.startTime}–${s.endTime}`
                  : null;
                const gate = s.checkIn
                  ? `Gate in ${s.checkIn}${s.checkOut ? ` · out ${s.checkOut}` : ""}`
                  : null;
                return (
                  <li key={`${s.sessionDate}-${s.periodNo}-${i}`} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-text-primary">
                            {new Date(s.sessionDate).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}
                          </span>
                          {slot && <span className="text-[10px] text-text-muted">{slot}</span>}
                        </div>
                        <p className="text-xs text-text-secondary mt-1">{s.topic ?? "Topic not recorded"}</p>
                        <p className="text-[10px] text-text-muted mt-0.5">
                          {[s.hall ? `Hall: ${s.hall}` : null, gate, `${s.attendanceCount} present in class`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <Badge variant={badgeTone} dot={false} className="text-[10px] px-2 py-1 shrink-0">
                        {s.status ? s.status[0] + s.status.slice(1).toLowerCase() : s.studentPresent ? "Present" : "Absent"}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <DrillDownNav links={[
        { href: "/student/academics", label: "Academics" },
        { href: "/student/attendance", label: "Attendance" },
        { href: "/student/session-overview", label: "Session Overview" },
        { href: "/student/session-distribution", label: "Distribution" },
        { href: "/student/attendance/dispute", label: "Dispute" },
      ]} />
    </div>
  );
}
