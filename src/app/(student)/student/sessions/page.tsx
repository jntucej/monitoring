"use client";

/**
 * /student/sessions — merged "Sessions & Distribution" page.
 *
 * Tabs:
 *   Overview   — the student's own session history (was /session-overview):
 *                date, period, subject, faculty, hall, time, members
 *                attended, own present/absent status + in/out times.
 *   Distribution — per-session roster breakdown (was /session-distribution):
 *                who came, who didn't, check-in/out per student.
 *
 * Both views share one context bar and one summary strip; the old
 * /session-overview + /session-distribution routes now redirect here.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  Loader2,
  Users,
  ChevronDown,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleButton } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

// ── Overview shape (own sessions) ────────────────────────────────────────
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
interface OverviewData {
  sessions: SessionRecord[];
  summary: { total: number; present: number; absent: number };
}

// ── Distribution shape (roster per session) ──────────────────────────────
interface StudentBreakdown {
  name: string;
  rollNo: string;
  present: boolean;
  timeIn: string | null;
  timeOut: string | null;
}
interface DistributionSession {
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
interface DistributionData {
  sessions: DistributionSession[];
  summary: {
    totalSessions: number;
    totalPresent: number;
    totalAbsent: number;
    totalStudents: number;
  };
}

type Tab = "overview" | "distribution";

export default function StudentSessionsPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [distribution, setDistribution] = useState<DistributionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, distRes] = await Promise.all([
        fetch("/api/student/session-overview"),
        fetch("/api/student/session-distribution"),
      ]);
      const [ovJson, distJson] = await Promise.all([ovRes.json().catch(() => null), distRes.json().catch(() => null)]);
      if (!ovRes.ok || !ovJson?.success || !ovJson.data) {
        throw new Error(ovJson?.error?.message ?? "Unable to load session overview");
      }
      setOverview(ovJson.data);
      // Distribution is a secondary view — degrade gracefully if it fails.
      if (distRes.ok && distJson?.success && distJson.data) {
        setDistribution(distJson.data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sessions");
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

  const summary = overview?.summary ?? null;
  const distSummary = distribution?.summary ?? null;

  if (loading && !overview && !distribution) {
    return (
      <div className="flex min-h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-action-primary" />
      </div>
    );
  }

  if (error && !overview && !distribution) {
    return (
      <div className="p-6 text-sm text-action-danger">
        {error}
        <button type="button" onClick={() => void load()} className="mt-3 text-action-primary underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-5">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Review completed class sessions — your own history and the per-session roster distribution"
        contextLabel="Sessions & Distribution"
        statusSummary="Every class session where attendance was recorded: who taught, what topic, who came and who didn't."
        why="Track your complete session history and understand attendance patterns across the class."
        primaryAction={{ label: "File attendance dispute", href: "/student/attendance/dispute" }}
        secondaryAction={{ label: "Attendance summary", href: "/student/attendance" }}
      />

      <div>
        <h1 className="text-lg font-bold text-text-primary">Sessions &amp; Distribution</h1>
        <p className="text-xs text-text-muted">
          One place for your class session history and the per-session roster.
        </p>
      </div>

      <ToggleGroup
        value={tab}
        onValueChange={(v) => {
          if (v) setTab(v as Tab);
        }}
        className="flex-wrap gap-1.5"
      >
        <ToggleButton
          value="overview"
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "overview"
              ? "bg-action-primary text-white"
              : "bg-bg-elevated text-text-secondary border border-border hover:bg-bg-surface"
          )}
        >
          My Sessions
        </ToggleButton>
        <ToggleButton
          value="distribution"
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "distribution"
              ? "bg-action-primary text-white"
              : "bg-bg-elevated text-text-secondary border border-border hover:bg-bg-surface"
          )}
        >
          Distribution
        </ToggleButton>
      </ToggleGroup>

      {/* ── Overview tab ─────────────────────────────────────────────── */}
      {tab === "overview" && !!overview && (
        <div className="space-y-5">
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card className="min-w-0">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-text-primary">{summary.total}</p>
                  <p className="text-[10px] text-text-muted mt-0.5">Sessions held</p>
                </CardContent>
              </Card>
              <Card className="min-w-0">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-action-success">{summary.present}</p>
                  <p className="text-[10px] text-text-muted mt-0.5">Present</p>
                </CardContent>
              </Card>
              <Card className="min-w-0">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-action-danger">{summary.absent}</p>
                  <p className="text-[10px] text-text-muted mt-0.5">Absent</p>
                </CardContent>
              </Card>
              <Card className="min-w-0">
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold text-text-muted">
                    {summary.total > 0 ? Math.round((summary.present / summary.total) * 100) : 0}%
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5">Attendance %</p>
                </CardContent>
              </Card>
            </div>
          )}

          {overview.sessions.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-text-muted">
                <CalendarDays className="mx-auto mb-2 h-8 w-8 opacity-40" />
                <p>No sessions held yet.</p>
              </CardContent>
            </Card>
          ) : (
            <ul className="divide-y divide-border space-y-3">
              {overview.sessions.map((s, i) => (
                <li key={`${s.sessionDate}-${s.periodNo}-${i}`} className="px-4 py-3">
                  <Card className="border border-border">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3">
                      <div className="min-w-0 flex-1">
                        <CardTitle className="truncate text-sm font-medium text-text-primary">
                          {s.subjectCode ?? "—"} {s.facultyName ? `· ${s.facultyName}` : ""}
                        </CardTitle>
                        <p className="mt-0.5 text-[10px] text-text-muted">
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
                        className="shrink-0 px-2 py-1 text-[10px]"
                      >
                        {s.studentPresent ? "Present" : "Absent"}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-2 p-3">
                      <div className="grid grid-cols-2 gap-3 text-[11px] sm:grid-cols-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-text-muted">Period</span>
                          <span className="font-medium text-text-primary">P{s.periodNo}</span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-text-muted">Hall</span>
                          <span className="font-medium text-text-primary">{s.hall ?? "—"}</span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-text-muted">Members</span>
                          <span className="font-medium text-text-primary">{s.attendanceCount}</span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-text-muted">Your status</span>
                          <span className={cn("font-medium", s.studentPresent ? "text-action-success" : "text-action-danger")}>
                            {s.studentPresent ? "Present" : "Absent"}
                          </span>
                        </div>
                      </div>
                      {s.studentTimeIn || s.studentTimeOut ? (
                        <div className="flex items-center gap-2 text-[11px] text-text-muted">
                          <Clock className="h-3 w-3 shrink-0" />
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
        </div>
      )}

      {/* ── Distribution tab ─────────────────────────────────────────── */}
      {tab === "distribution" && (
        <div className="space-y-5">
          {distribution === null ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-text-muted">
                Distribution data unavailable — check back later.
              </CardContent>
            </Card>
          ) : (
            <>
              {distSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card className="min-w-0">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-bold text-text-primary">{distSummary.totalSessions}</p>
                      <p className="text-[10px] text-text-muted mt-0.5">Sessions held</p>
                    </CardContent>
                  </Card>
                  <Card className="min-w-0">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-bold text-action-success">{distSummary.totalPresent}</p>
                      <p className="text-[10px] text-text-muted mt-0.5">Total present</p>
                    </CardContent>
                  </Card>
                  <Card className="min-w-0">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-bold text-action-danger">{distSummary.totalAbsent}</p>
                      <p className="text-[10px] text-text-muted mt-0.5">Total absent</p>
                    </CardContent>
                  </Card>
                  <Card className="min-w-0">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-bold text-text-primary">{distSummary.totalStudents}</p>
                      <p className="text-[10px] text-text-muted mt-0.5">Students tracked</p>
                    </CardContent>
                  </Card>
                </div>
              )}

              {distribution.sessions.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-sm text-text-muted">
                    <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                    <p>No session rosters recorded yet.</p>
                  </CardContent>
                </Card>
              ) : (
                <ul className="space-y-3">
                  {distribution.sessions.map((s, i) => {
                    const key = `${s.sessionDate}-${s.periodNo}`;
                    const isExpanded = expanded.has(key);
                    return (
                      <li key={`${key}-${i}`}>
                        <Card className="border border-border">
                          <CardHeader
                            className="flex flex-row items-center justify-between space-y-0 p-3"
                          >
                            <button
                              type="button"
                              onClick={() => toggleExpand(key)}
                              className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left"
                            >
                              <CardTitle className="truncate text-sm font-medium text-text-primary">
                                {s.subjectCode ?? "—"} {s.facultyName ? `· ${s.facultyName}` : ""}
                                <ChevronDown className={cn("ml-2 inline h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
                              </CardTitle>
                              <p className="text-[10px] text-text-muted">
                                {new Date(s.sessionDate).toLocaleDateString("en-IN", {
                                  weekday: "short",
                                  day: "2-digit",
                                  month: "short",
                                })}
                                {s.startTime && s.endTime ? ` · ${s.startTime.slice(0, 5)}–${s.endTime.slice(0, 5)}` : ""}
                                {` · ${s.totalAttended}/${s.totalEnrolled} present`}
                              </p>
                            </button>
                          </CardHeader>
                          {isExpanded && (
                            <CardContent className="p-3">
                              <div className="max-h-72 overflow-auto">
                                <table className="w-full text-[11px]">
                                  <thead className="sticky top-0 bg-bg-base">
                                    <tr className="text-left text-text-muted">
                                      <th className="py-1 pr-2 font-medium">Student</th>
                                      <th className="py-1 pr-2 font-medium">Status</th>
                                      <th className="py-1 pr-2 font-medium">In</th>
                                      <th className="py-1 font-medium">Out</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {s.students.map((st, j) => (
                                      <tr key={`${st.rollNo}-${j}`} className="border-t border-border">
                                        <td className="py-1 pr-2">
                                          <span className="text-text-primary">{st.name}</span>
                                          <span className="ml-1 text-text-muted">{st.rollNo}</span>
                                        </td>
                                        <td className="py-1 pr-2">
                                          <span className={st.present ? "text-action-success" : "text-action-danger"}>
                                            {st.present ? "Present" : "Absent"}
                                          </span>
                                        </td>
                                        <td className="py-1 pr-2 text-text-muted">{st.timeIn?.slice(0, 5) ?? "—"}</td>
                                        <td className="py-1 text-text-muted">{st.timeOut?.slice(0, 5) ?? "—"}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </CardContent>
                          )}
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/student/attendance" className="text-xs text-action-primary underline">
          Attendance summary →
        </Link>
        <Link href="/student/attendance/dispute" className="text-xs text-action-primary underline">
          File a dispute →
        </Link>
        <Link href="/student/academics" className="text-xs text-action-primary underline">
          Academic command centre →
        </Link>
      </div>

      <DrillDownNav
        links={[
          { href: "/student/academics", label: "Academics" },
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/sessions", label: "Sessions" },
          { href: "/student/attendance/dispute", label: "Dispute" },
        ]}
      />
    </div>
  );
}
