"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen } from "lucide-react";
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

interface ThresholdPayload {
  targetPct?: number;
  verdict?: { eligibleMinPct?: number; condonationMinPct?: number };
}

export function StudentSubjectAttendance() {
  const [subjects, setSubjects] = useState<SubjectCell[]>([]);
  const [targetPct, setTargetPct] = useState<number | null>(null);
  const [condonationPct, setCondonationPct] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, thRes] = await Promise.all([
        fetch("/api/student/attendance/heatmap", {
          headers: getAuthHeaders(),
          cache: "no-store",
        }),
        fetch("/api/student/attendance/threshold", {
          headers: getAuthHeaders(),
          cache: "no-store",
        }).catch(() => null),
      ]);
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null)
        throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      const payload = body.data as HeatmapPayload;
      const subs = payload.subjects ?? payload.data?.subjects ?? [];
      setSubjects(subs);

      if (thRes?.ok) {
        const thBody = await thRes.json().catch(() => null);
        const th = (thBody?.data ?? null) as ThresholdPayload | null;
        const target = th?.verdict?.eligibleMinPct ?? th?.targetPct;
        if (target != null && Number.isFinite(Number(target)))
          setTargetPct(Number(target));
        const floor = th?.verdict?.condonationMinPct;
        if (floor != null && Number.isFinite(Number(floor)))
          setCondonationPct(Number(floor));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load subjects");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(
    () => [...subjects].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0)),
    [subjects],
  );

  // Config-driven tone: above the live eligibility threshold is success,
  // between the condonation floor and the threshold is a warning, below the
  // floor is danger. When config hasn't loaded / is unavailable, stay neutral.
  const toneFor = useCallback(
    (pct: number | null): string => {
      if (pct == null || targetPct == null) return "text-text-muted";
      if (pct >= targetPct) return "text-action-success";
      if (condonationPct != null && pct >= condonationPct)
        return "text-action-warning";
      return "text-action-danger";
    },
    [targetPct, condonationPct],
  );

  const barFor = useCallback(
    (pct: number | null): string => {
      if (pct == null || targetPct == null) return "bg-text-muted/40";
      if (pct >= targetPct) return "bg-action-success";
      if (condonationPct != null && pct >= condonationPct)
        return "bg-action-warning";
      return "bg-action-danger";
    },
    [targetPct, condonationPct],
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <BookOpen className="h-4 w-4" /> Subject-wise attendance
          {targetPct != null && (
            <span className="text-[10px] font-normal text-text-muted">
              Threshold {targetPct}%
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading && subjects.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <p className="text-xs text-action-danger">{error}</p>
        ) : sorted.length === 0 ? (
          <p className="text-xs text-text-muted py-4 text-center">
            No subject attendance recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {sorted.map((s) => {
              const pct = s.pct ?? 0;
              const conducted = s.total;
              return (
                <div
                  key={s.subjectCode}
                  className="rounded-lg border border-border bg-bg-base p-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-primary truncate">
                        {s.title ?? s.subjectCode}
                      </p>
                      <p className="text-[10px] text-text-muted font-mono">
                        {s.subjectCode}
                      </p>
                    </div>
                    <p
                      className={`text-sm font-bold tabular-nums ${toneFor(s.pct)}`}
                    >
                      {s.pct != null ? `${s.pct}%` : "—"}
                    </p>
                  </div>
                  <div className="h-1.5 rounded-full bg-bg-elevated overflow-hidden mb-1.5">
                    <div
                      className={`h-full rounded-full transition-all ${barFor(s.pct)}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-text-muted tabular-nums">
                    <span>
                      {s.present}/{conducted} attended
                    </span>
                    {s.absent > 0 && (
                      <span className="text-action-danger">
                        {s.absent} absent
                      </span>
                    )}
                    {s.late > 0 && (
                      <span className="text-action-warning">{s.late} late</span>
                    )}
                    {s.pct != null &&
                      targetPct != null &&
                      s.pct < targetPct && (
                        <span className="text-action-danger font-semibold">
                          Below target
                        </span>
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
