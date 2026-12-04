"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Users, Clock, XCircle } from "lucide-react";

interface TodayClass {
  subject: string;
  section: string;
  dayOfWeek?: number;
  periodNumber?: number;
  facultyName?: string;
  completionStatus?: string;
}

export function TodaysSchedule() {
  const { data } = useApiResource<{
    data: { schedule: Array<TodayClass> };
  }>("/api/hod/schedule", { ttlMs: 60_000 });

  const today = new Date().getDay(); // 0=Sun
  const all = Array.isArray(data?.data?.schedule) ? data.data.schedule : [];
  const todayClasses = all.filter((c) => (c.dayOfWeek ?? 0) === today);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4" /> Today's Schedule
        </CardTitle>
      </CardHeader>
      <CardContent>
        {todayClasses.length === 0 ? (
          <p className="text-xs text-text-muted">No classes scheduled today.</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {todayClasses.map((c, i) => (
              <div key={i} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border">
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{c.subject} · {c.section}</div>
                  <div className="text-xs text-text-muted">{c.facultyName ?? "—"} · P{c.periodNumber ?? "—"}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {c.completionStatus === "cancelled" ? (
                    <XCircle className="h-3.5 w-3.5 text-rose-600" />
                  ) : c.completionStatus === "completed" ? (
                    <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Users className="h-3.5 w-3.5 text-text-muted" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
