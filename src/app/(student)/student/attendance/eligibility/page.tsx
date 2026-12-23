"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, Loader2, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface Rules {
  minAttendancePct: number;
  requireFeesPaid: boolean;
  requireAcademicActive: boolean;
  updatedAt?: string;
}

interface SubjectEligibility {
  subjectCode: string;
  subjectName: string;
  conducted: number;
  attended: number;
  pct: number;
  eligible: boolean;
}

interface EligibilityPayload {
  rules: Rules;
  subjectEligibility: SubjectEligibility[];
  minAttendancePct: number;
  eligible: boolean;
  semesterPct?: number;
}

export default function StudentEligibilityPage() {
  const [data, setData] = useState<EligibilityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesRes, eligRes] = await Promise.all([
        fetch("/api/exam/eligibility-rules", { headers: getAuthHeaders(), cache: "no-store" }),
        fetch("/api/student/attendance/overview?period=all", { headers: getAuthHeaders(), cache: "no-store" }),
      ]);
      const rulesBody = await rulesRes.json().catch(() => null);
      const eligBody = await eligRes.json().catch(() => null);
      if (!rulesRes.ok || rulesBody?.data == null) throw new Error(rulesBody?.error?.message ?? "Failed to load policy");
      const rules = rulesBody.data.rules as Rules;
      const r1 = rules.minAttendancePct ?? 75;

      // Derive subject eligibility from available subject-level attendance (heatmap).
      let subjects: SubjectEligibility[] = [];
      try {
        const heatRes = await fetch("/api/student/attendance/heatmap", { headers: getAuthHeaders(), cache: "no-store" });
        const heatBody = await heatRes.json().catch(() => null);
        if (heatRes.ok && heatBody?.data) {
          const rows = Array.isArray(heatBody.data) ? heatBody.data : heatBody.data.subjects ?? [];
          subjects = rows.map((s: unknown) => {
            const row = s as { subjectCode?: string; subjectName?: string; conducted?: number; attended?: number; [k: string]: unknown };
            const conducted = Number(row.conducted ?? 0);
            const attended = Number(row.attended ?? 0);
            const pct = conducted > 0 ? Math.round((attended / conducted) * 100) : null;
            return { subjectCode: row.subjectCode ?? "—", subjectName: row.subjectName ?? "Subject", conducted, attended, pct: pct ?? 0, eligible: pct != null ? pct >= r1 : false };
          });
        }
      } catch {}

      const minPct = Math.min(...subjects.map((s) => s.pct), r1);
      setData({ rules, subjectEligibility: subjects, minAttendancePct: r1, eligible: subjects.length > 0 ? subjects.every((s) => s.eligible) : true, semesterPct: minPct });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load eligibility");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const rules = data?.rules;
  const subjects = data?.subjectEligibility ?? [];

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
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">{error}</div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Minimum required</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">{rules?.minAttendancePct ?? "—"}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Your lowest subject</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{data?.semesterPct ?? "—"}%</p>
            <Badge className={`text-[10px] ${data?.eligible ? "bg-action-success/10 text-action-success border border-action-success/25" : "bg-action-danger/10 text-action-danger border border-action-danger/25"}`}>
              {data?.eligible ? "ELIGIBLE" : "AT RISK"}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Subjects eligible</p>
            <p className="text-2xl font-bold tabular-nums text-text-primary mt-1">{subjects.filter((s) => s.eligible).length}/{subjects.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[10px] text-text-muted uppercase tracking-wide">Threshold source</p>
            <p className="text-xs text-text-primary mt-0.5">Exam eligibility policy</p>
            <p className="text-[10px] text-text-muted mt-1">{rules?.updatedAt ? "Updated " + new Date(rules.updatedAt).toLocaleDateString() : "Default"}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Subject-wise attendance</CardTitle>
        </CardHeader>
        <CardContent>
          {loading && subjects.length === 0 ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 rounded-lg" />)}</div>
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
                      <td className="py-2 pr-3 tabular-nums text-text-secondary">{s.pct}%</td>
                      <td className="py-2">
                        <Badge className={`text-[10px] ${s.eligible ? "bg-action-success/10 text-action-success border border-action-success/25" : "bg-action-danger/10 text-action-danger border border-action-danger/25"}`}>
                          {s.eligible ? "YES" : "NO"}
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

      {rules && (
        <Card className="mt-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Eligibility policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-text-secondary mb-2">
              <input type="checkbox" checked={rules.requireFeesPaid} disabled className="accent-action-primary" />
              <span>Require fee dues cleared</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-text-secondary mb-2">
              <input type="checkbox" checked={rules.requireAcademicActive} disabled className="accent-action-primary" />
              <span>Require academic status ACTIVE</span>
            </div>
            <p className="text-[10px] text-text-muted">Threshold and conditions are configured centrally by the exam branch. Subject-specific overrides apply when configured.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
