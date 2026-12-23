"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface Daily { date: string; status: string | null; }

interface OverviewPayload {
  daily: Daily[];
  nextClasses?: unknown[];
}

const STATUS_COLOR: Record<string, string> = {
  present: "bg-action-success text-white",
  absent: "bg-action-danger text-white",
  late: "bg-action-warning text-white",
  excused: "bg-action-info text-white",
};

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function StudentAttendanceCalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-based
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const monthStr = `${year}-${String(month + 1).padStart(2, "0")}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/student/attendance/overview?month=${monthStr}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as OverviewPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, [monthStr]);

  useEffect(() => { void load(); }, [load]);

  const dailyMap = useMemo(() => {
    const m = new Map<string, string | null>();
    (data?.daily ?? []).forEach((d) => m.set(d.date, d.status));
    return m;
  }, [data]);

  const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  const startOffset = firstDay === 0 ? 6 : firstDay - 1; // Monday-first
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const prev = () => { if (month === 0) { setMonth(11); setYear(year - 1); } else setMonth(month - 1); };
  const next = () => { if (month === 11) { setMonth(0); setYear(year + 1); } else setMonth(month + 1); };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/student/attendance" className="text-text-muted hover:text-text-primary">
            <CalendarDays className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Attendance calendar</h1>
            <p className="text-xs text-text-muted">Monthly view of your attendance</p>
          </div>
        </div>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">{error}</div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <Button size="sm" variant="secondary" onClick={prev}><ChevronLeft className="h-3.5 w-3.5" /></Button>
            <CardTitle className="text-sm">{MONTHS[month]} {year}</CardTitle>
            <Button size="sm" variant="secondary" onClick={next}><ChevronRight className="h-3.5 w-3.5" /></Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading && !data ? (
            <Skeleton className="h-64 rounded-lg" />
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 mb-2">
                {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((d) => (
                  <div key={d} className="text-[10px] font-semibold text-text-muted text-center py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, i) => {
                  if (day === null) return <div key={`e-${i}`} className="aspect-square" />;
                  const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const status = dailyMap.get(dateStr);
                  const cls = status ? (STATUS_COLOR[status.toLowerCase()] ?? "bg-bg-elevated text-text-muted") : "bg-bg-elevated text-text-muted";
                  return (
                    <div key={dateStr} className={`aspect-square rounded-lg flex items-center justify-center text-xs font-semibold ${cls}`}>
                      {day}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-3 mt-4 flex-wrap text-[10px]">
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-action-success" /> Present</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-action-danger" /> Absent</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-action-warning" /> Late</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-action-info" /> Excused</span>
                <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-bg-elevated border border-border" /> No class</span>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
