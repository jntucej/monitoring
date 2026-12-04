"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PlayCircle, Clock, CheckCircle2, XCircle } from "lucide-react";

interface LiveClass {
  id: string;
  classLabel: string;
  period: number;
  facultyName: string;
  facultyId?: string;
  startTime: string;
  endTime: string;
  status: "live" | "upcoming" | "completed";
  attendanceRate?: number;
}

interface LiveResponse {
  success: boolean;
  data: {
    liveClasses: LiveClass[];
    overallAttendanceRate?: number;
  };
}

export function LiveClassStatus() {
  const { data, loading } = useApiResource<LiveResponse>("/api/hod/dashboard", { ttlMs: 15_000 });
  const classes = Array.isArray(data?.data?.liveClasses) ? data.data.liveClasses : [];
  const overallRate = data?.data?.overallAttendanceRate;

  if (loading) return <Card className="p-4"><p className="text-sm text-text-muted">Loading live classes…</p></Card>;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <PlayCircle className="h-4 w-4 text-indigo-600" /> Running & Upcoming Classes
        </CardTitle>
      </CardHeader>
      <CardContent>
        {classes.length === 0 ? (
          <p className="text-xs text-text-muted">No live classes right now.</p>
        ) : (
          <div className="space-y-2">
            {classes.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{c.classLabel}</div>
                  <div className="text-xs text-text-muted">Period {c.period} · {c.facultyName}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {c.facultyId && (
                    <a
                      href={`/hod/faculty/${encodeURIComponent(c.facultyId)}/classes`}
                      className="text-[10px] text-indigo-600 hover:underline"
                    >
                      View classes
                    </a>
                  )}
                  <span className={`text-[10px] font-semibold rounded-full px-1.5 py-0.5 ${
                    c.status === "live" ? "bg-emerald-100 text-emerald-700" :
                    c.status === "upcoming" ? "bg-blue-100 text-blue-700" :
                    "bg-slate-100 text-slate-600"
                  }`}>
                    {c.status === "live" ? "LIVE" : c.status === "upcoming" ? "UPCOMING" : "DONE"}
                  </span>
                  {c.attendanceRate != null && (
                    <span className="text-xs text-text-muted">{c.attendanceRate}%</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {overallRate != null && (
          <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-indigo-50 border border-indigo-100">
            <Clock className="h-4 w-4 text-indigo-600" />
            <div>
              <div className="text-xs font-semibold text-indigo-700">Overall Attendance Accuracy</div>
              <div className="text-lg font-bold text-indigo-600">{overallRate}%</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
