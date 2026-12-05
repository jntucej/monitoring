// src/app/(student)/student/session-distribution/page.tsx
//
// Student — session distribution overview page.
// Shows everything that happened at each session: who taught, what topic,
// hall, time, and the full attendance distribution (who came, who didn't,
// check-in/check-out times). Universal layout — can render any student's
// session distribution.

"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  Users,
  UserRound,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface StudentBreakdown {
  name: string;
  rollNo: string;
  present: boolean;
  timeIn: string | null;
  timeOut: string | null;
}

interface SessionDistribution {
  sessionDate: string;
  periodNo: number;
  subjectCode: string | null;
  facultyName: string | null;
  hall: string | null;
  startTime: string | null;
  endTime: string | null;
  totalAttended: number;
  totalAbsent: number;
  totalEnrolled: number;
  students: StudentBreakdown[];
}

interface SessionDistributionData {
  sessions: SessionDistribution[];
  summary: { totalSessions: number; totalPresent: number; totalAbsent: number; totalStudents: number };
}

export default function StudentSessionDistributionPage() {
  const [data, setData] = useState<SessionDistributionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/session-distribution");
      const json = await res.json();
      if (json?.success && json.data) setData(json.data);
      else setError(json?.error?.message ?? "Unable to load distribution");
    } catch {
      setError("Failed to load distribution");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleExpand = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isExpanded = (key: string) => expanded.has(key);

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

  const { sessions, summary } = data;

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-5">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Distribution overview for every session — who taught, what topic, hall, time, and who was present or absent"
        contextLabel="Session distribution"
        statusSummary="Every session with full attendance breakdown. Click a session to expand and see each student's status."
        why="Understand attendance patterns across sessions and identify students who were absent."
        primaryAction={{ label: "Session overview", href: "/student/session-overview" }}
        secondaryAction={{ label: "Attendance summary", href: "/student/attendance" }}
      />
      <div>
        <h1 className="text-lg font-bold text-text-primary">Session distribution</h1>
        <p className="text-xs text-text-muted">
          Distribution overview for every session: who taught, what topic,
          hall, time, and who was present / absent.
        </p>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-primary">{summary.totalSessions}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Sessions held</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-success">{summary.totalPresent}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Total present</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-action-danger">{summary.totalAbsent}</p>
            <p className="text-[10px] text-text-muted mt-0.5">Total absent</p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-3 text-center">
            <p className="text-2xl font-bold text-text-muted">
              {summary.totalSessions > 0 ? Math.round((summary.totalPresent / (summary.totalPresent + summary.totalAbsent)) * 100) : 0}%
            </p>
            <p className="text-[10px] text-text-muted mt-0.5">Overall presence %</p>
          </CardContent>
        </Card>
      </div>

      {/* Distribution list */}
      {sessions.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-text-muted">
            <CalendarDays className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p>No sessions recorded yet.</p>
          </CardContent>
        </Card>
      ) : (
        <ul className="divide-y divide-border space-y-3">
          {sessions.map((s, i) => {
            const key = `${s.sessionDate}-${s.periodNo}`;
            return (
              <li key={key} className="px-4 py-3">
                <Card className="border border-border">
                  {/* Session header row */}
                  <div className="p-3 border-b border-border flex flex-wrap items-center justify-between gap-3 cursor-pointer" onClick={() => void toggleExpand(key)}>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-sm font-medium text-text-primary truncate">
                        {s.subjectCode ?? "—"} {s.facultyName ? `· ${s.facultyName}` : ""}
                      </CardTitle>
                      <div className="flex items-center gap-3 text-[10px] text-text-muted mt-0.5">
                        <div className="flex items-center gap-1">
                          <CalendarDays className="w-3 h-3" />
                          <span>{new Date(s.sessionDate).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{s.startTime?.slice(0, 5) ?? "–"} – {s.endTime?.slice(0, 5) ?? "–"}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          <span>{s.totalAttended} / {s.totalEnrolled} present</span>
                        </div>
                        <Badge variant="offline" dot={false} className="text-[9px] px-1.5 py-0.5 shrink-0">
                          P{s.periodNo}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={s.totalAttended >= s.totalEnrolled * 0.8 ? "success" : "dayout"} dot={false} className="text-[10px] px-2 py-1">
                        {Math.round((s.totalAttended / Math.max(s.totalEnrolled, 1)) * 100)}% attendance
                      </Badge>
                      <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0 transform transition-transform" style={{ transform: isExpanded(key) ? "rotate(180deg)" : "rotate(0deg)" }} />
                    </div>
                  </div>
                  {isExpanded(key) && (
                    <CardContent className="p-0 border-t border-border">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3">
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-text-muted">Hall</span>
                          <span className="text-text-primary font-medium">{s.hall ?? "—"}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-text-muted">Total enrolled</span>
                          <span className="text-text-primary font-medium">{s.totalEnrolled}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-text-muted">Present</span>
                          <span className="text-action-success font-medium">{s.totalAttended}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] text-text-muted">Absent</span>
                          <span className="text-action-danger font-medium">{s.totalAbsent}</span>
                        </div>
                      </div>
                      {/* Student breakdown */}
                      <div className="p-3 border-t border-border">
                        <p className="text-[10px] font-semibold text-text-muted mb-2 uppercase tracking-tighter">Student attendance</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                          {s.students.map((st) => (
                            <div key={st.rollNo} className="rounded-md border px-2.5 py-2 text-[10px]">
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="font-medium text-text-primary truncate" title={st.name}>{st.name}</span>
                                <Badge
                                  variant={st.present ? "success" : "error"}
                                  dot={false}
                                  className={`text-[9px] px-1 py-0.5 ${st.present ? "bg-action-success/10 text-action-success border-action-success/30" : "bg-action-danger/10 text-action-danger border-action-danger/30"}`}
                                >
                                  {st.present ? "Present" : "Absent"}
                                </Badge>
                              </div>
                              <span className="text-[9px] text-text-muted truncate" title={st.rollNo}>{st.rollNo}</span>
                              {st.present && (st.timeIn || st.timeOut) ? (
                                <div className="mt-1 flex items-center gap-1 text-[9px] text-text-secondary">
                                  <Clock className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate" title={`${st.timeIn ?? "–"} – ${st.timeOut ?? "–"}`}>
                                    {st.timeIn ? `In ${st.timeIn.slice(0, 5)}` : "In –"}
                                    {st.timeOut ? ` · Out ${st.timeOut.slice(0, 5)}` : ""}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/student/session-overview" className="text-xs text-action-primary underline">Session overview →</Link>
        <Link href="/student/attendance" className="text-xs text-action-primary underline">Attendance summary →</Link>
        <Link href="/student/attendance/dispute" className="text-xs text-action-primary underline">File a dispute →</Link>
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