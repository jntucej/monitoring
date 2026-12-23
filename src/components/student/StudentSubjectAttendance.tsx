"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface SubjectCell {
  subjectCode: string;
  title: string | null;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
  avgTimeMinutes: number;
}

interface HeatmapPayload {
  data?: { subjects?: SubjectCell[] };
  subjects?: SubjectCell[];
}

function toneFor(pct: number | null): string {
  if (pct == null) return "text-text-muted";
  if (pct >= 75) return "text-action-success";
  if (pct >= 65) return "text-action-warning";
  return "text-action-danger";
}

export function StudentSubjectAttendance() {
  const [subjects, setSubjects] = useState<SubjectCell[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/attendance/heatmap", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      const payload = body.data as HeatmapPayload;
      const subs = payload.subjects ?? payload.data?.subjects ?? [];
      setSubjects(subs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load subjects");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const sorted = useMemo(
    () => [...subjects].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)),
    [subjects],
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <BookOpen className="h-4 w-4" /> Subject-wise attendance
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading && subjects.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : error ? (
          <p className="text-xs text-action-danger">{error}</p>
        ) : sorted.length === 0 ? (
          <p className="text-xs text-text-muted py-4 text-center">No subject attendance recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {sorted.map((s) => {
              const pct = s.pct ?? 0;
              const conducted = s.total;
              return (
                <div key={s.subjectCode} className="rounded-lg border border-border bg-bg-base p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary truncate">
                        {s.title ?? s.subjectCode}
                      </p>
                      <p className="text-[10px] text-text-muted font-mono">{s.subjectCode}</p>
                    </div>
                    <p className={`text-sm font-bold tabular-nums ${toneFor(s.pct)}`}>
                      {s.pct != null ? `${s.pct}%` : "—"}
                    </p>
                  </div>
                  <div className="h-1.5 rounded-full bg-bg-elevated overflow-hidden mb-1.5">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 75 ? "bg-action-success" : pct >= 65 ? "bg-action-warning" : "bg-action-danger"
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-text-muted tabular-nums">
                    <span>{s.present}/{conducted} attended</span>
                    {s.absent > 0 && <span className="text-action-danger">{s.absent} absent</span>}
                    {s.late > 0 && <span className="text-action-warning">{s.late} late</span>}
                    {s.pct != null && s.pct < 75 && (
                      <span className="text-action-danger font-semibold">Below target</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default StudentSubjectAttendance;
