"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface ThresholdVerdict {
  status: string;
  aggregatePct: number;
  effectiveAttended: number;
  conductedPeriods: number;
  eligibleMinPct: number;
  condonationMinPct: number | null;
  hallTicketLocked?: boolean;
  condonationRemedyAvailable?: boolean;
  safeBunksOrNeeded?: { count: number };
}

interface ThresholdPayload {
  present: number;
  total: number;
  pct: number;
  targetPct: number;
  note?: string;
  verdict: ThresholdVerdict;
}

interface HeatmapSubject {
  subjectCode: string;
  title: string | null;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
}

interface SubjectEligibility {
  subjectCode: string;
  subjectName: string;
  conducted: number;
  attended: number;
  pct: number | null;
  eligible: boolean;
}

function statusLabel(status: string | undefined): string {
  switch (status) {
    case "ELIGIBLE":
    case "CONDONATION_APPROVED":
      return "ELIGIBLE";
    case "CONDONATION_REQUIRED":
      return "CONDONATION REQUIRED";
    case "DETAINED":
    case "DEBARRED":
      return "DETAINED";
    default:
      return "AT RISK";
  }
}

function statusTone(status: string | undefined): string {
  switch (status) {
    case "ELIGIBLE":
    case "CONDONATION_APPROVED":
      return "bg-action-success/10 text-action-success border border-action-success/25";
    case "CONDONATION_REQUIRED":
      return "bg-action-warning/10 text-action-warning border border-action-warning/25";
    case "DETAINED":
    case "DEBARRED":
      return "bg-action-danger/10 text-action-danger border border-action-danger/25";
    default:
      return "bg-bg-elevated text-text-muted border border-border";
  }
}

export default function StudentEligibilityPage() {
  const [threshold, setThreshold] = useState<ThresholdPayload | null>(null);
  const [subjects, setSubjects] = useState<SubjectEligibility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [thRes, heatRes] = await Promise.all([
        fetch("/api/student/attendance/threshold", {
          headers: getAuthHeaders(),
          cache: "no-store",
        }),
        fetch("/api/student/attendance/heatmap", {
          headers: getAuthHeaders(),
          cache: "no-store",
        }),
      ]);
      const thBody = await thRes.json().catch(() => null);
      if (!thRes.ok || thBody?.data == null) {
        throw new Error(thBody?.error?.message ?? `HTTP ${thRes.status}`);
      }
      const th = thBody.data as ThresholdPayload;
      const minPct = Number(th.verdict?.eligibleMinPct ?? th.targetPct ?? 0);
      setThreshold(th);

      let rows: SubjectEligibility[] = [];
      const heatBody = await heatRes.json().catch(() => null);
      if (heatRes.ok && heatBody?.data) {
        const raw: HeatmapSubject[] = Array.isArray(heatBody.data.subjects)
          ? heatBody.data.subjects
          : [];
        rows = raw.map((s) => {
          const pct = s.pct != null ? Number(s.pct) : null;
          return {
            subjectCode: s.subjectCode,
            subjectName: s.title ?? s.subjectCode,
            conducted: Number(s.total ?? 0),
            attended: Number(s.present ?? 0),
            pct: pct != null && Number.isFinite(pct) ? pct : null,
            eligible: pct != null && Number.isFinite(pct) && pct >= minPct,
          };
        });
      }
      setSubjects(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load eligibility");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const verdict = threshold?.verdict;
  const minPct = verdict?.eligibleMinPct ?? threshold?.targetPct ?? null;
  const condonationPct = verdict?.condonationMinPct ?? null;
  const overallPct = verdict?.aggregatePct ?? threshold?.pct ?? null;

  const lowestSubjectPct = useMemo(() => {
    const values = subjects
      .map((s) => s.pct)
      .filter((v): v is number => v != null && Number.isFinite(v));
    return values.length > 0 ? Math.min(...values) : null;
  }, [subjects]);

  const subjectCount = subjects.length;
  const eligibleCount = subjects.filter((s) => s.eligible).length;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/student/attendance" className="text-text-muted hover:text-text-primary">
            <BookOpen className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Semester eligibility</h1>
            <p className="text-xs text-text-muted">Subject-wise attendance vs exam eligibility threshold</p>
          </div>
        </div>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Minimum required</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">
              {minPct != null ? `${minPct}%` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Your attendance</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">
              {overallPct != null ? `${Math.round(overallPct)}%` : "—"}
            </p>
            {verdict?.status && (
              <Badge className={`text-[10px] mt-1 ${statusTone(verdict.status)}`}>
                {statusLabel(verdict.status)}
              </Badge>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Subjects eligible</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">
              {subjectCount > 0 ? `${eligibleCount}/${subjectCount}` : "—"}
            </p>
            {lowestSubjectPct != null && (
              <p className="text-[10px] text-text-muted mt-1">Lowest subject {lowestSubjectPct}%</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Threshold source</p>
            <p className="text-xs text-text-primary mt-0.5">Exam eligibility policy</p>
            <p className="text-[10px] text-text-muted mt-1">
              {threshold?.note ?? "Configured centrally by the exam branch"}
            </p>
          </CardContent>
        </Card>
      </div>

      {condonationPct != null && (
        <div className="rounded-xl border border-border bg-bg-elevated px-4 py-3 text-xs text-text-secondary">
          Attendance between {condonationPct}% and {minPct}% requires a condonation application.
          At or above {minPct}% is eligible; below {condonationPct}% is detained.
          {verdict?.hallTicketLocked && (
            <span className="ml-1 font-semibold text-action-danger">Hall ticket currently locked.</span>
          )}
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Subject-wise attendance</CardTitle>
        </CardHeader>
        <CardContent>
          {loading && subjects.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 rounded-lg" />
              ))}
            </div>
          ) : subjects.length === 0 ? (
            <p className="text-xs text-text-muted py-4 text-center">No subject attendance data available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted border-b border-border">
                    <th className="py-2 pr-3 font-medium">Subject</th>
                    <th className="py-2 pr-3 font-medium">Conducted</th>
                    <th className="py-2 pr-3 font-medium">Attended</th>
                    <th className="py-2 pr-3 font-medium">%</th>
                    <th className="py-2 font-medium">Eligible</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((s) => (
                    <tr key={s.subjectCode} className="border-b border-border/50 hover:bg-bg-base/40">
                      <td className="py-2 pr-3 text-text-primary">{s.subjectName}</td>
                      <td className="py-2 pr-3 tabular-nums text-text-muted">{s.conducted}</td>
                      <td className="py-2 pr-3 tabular-nums text-text-muted">{s.attended}</td>
                      <td className="py-2 pr-3 tabular-nums text-text-secondary">
                        {s.pct != null ? `${s.pct}%` : "—"}
                      </td>
                      <td className="py-2">
                        <Badge
                          className={`text-[10px] ${
                            s.eligible
                              ? "bg-action-success/10 text-action-success border border-action-success/25"
                              : "bg-action-danger/10 text-action-danger border border-action-danger/25"
                          }`}
                        >
                          {s.pct == null ? "—" : s.eligible ? "YES" : "NO"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {threshold && (
        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Eligibility policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-text-secondary">
            <p>
              Minimum attendance required: <span className="font-semibold text-text-primary">{minPct ?? "—"}%</span>
            </p>
            {condonationPct != null && (
              <p>
                Condonation floor: <span className="font-semibold text-text-primary">{condonationPct}%</span>
              </p>
            )}
            <p className="text-[10px] text-text-muted">
              Threshold and conditions are configured centrally by the exam branch. Subject-specific overrides apply when configured.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
