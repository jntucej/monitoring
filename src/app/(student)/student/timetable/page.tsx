"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useEffect, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";
import { CalendarDays, Inbox, Loader2 } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

interface Period {
  id: string;
  day: string;
  periodNumber: number;
  subject: string;
  faculty: string;
  startTime: string;
  endTime: string;
  room: string;
}

interface Holiday {
  id: string;
  target_type: string;
  exception_date: string;
  reason: string;
}

const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function StudentTimetableInner() {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [classId, setClassId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const classRes = await fetch("/api/students/me/class", { headers: getAuthHeaders() });
        const classJson = await classRes.json().catch(() => ({ success: false, classId: null }));
        const cid = classJson?.data?.classId ?? classJson?.classId ?? null;
        if (cancelled) return;
        setClassId(cid);
        if (!cid) { setLoading(false); return; }
        const schedRes = await fetch(`/api/hod/schedule?classId=${encodeURIComponent(cid)}`, { headers: getAuthHeaders() });
        const schedJson = await schedRes.json().catch(() => ({ success: false, data: { schedule: [] } }));
        if (cancelled) return;
        if (schedJson.success && Array.isArray(schedJson.data?.schedule)) {
          setPeriods(schedJson.data.schedule.map((r: any, i: number) => ({
            id: r.id,
            day: r.day ?? "Day",
            periodNumber: r.periodNumber ?? i + 1,
            subject: r.subject ?? "—",
            faculty: r.facultyName ?? r.faculty ?? "—",
            startTime: r.startsAt ?? "—",
            endTime: r.endsAt ?? "—",
            room: r.room ?? "—",
          })));
          setHolidays(Array.isArray(schedJson.data?.holidays) ? schedJson.data.holidays : []);
        }
      } catch { /* silent */ }
      finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const byDay = new Map<string, Period[]>();
  for (const p of periods) {
    const list = byDay.get(p.day) ?? [];
    list.push(p);
    byDay.set(p.day, list);
  }
  const sortedDays = DAY_ORDER.filter((d) => byDay.has(d));
  const hasAny = periods.length > 0;

  // Map holiday dates → weekday name for the current week, so a day-of-week
  // template can show which weekdays are holidays.
  const holidayByDay = new Map<string, string>();
  for (const h of holidays) {
    const d = new Date(`${h.exception_date}T00:00:00`);
    const name = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
    if (!holidayByDay.has(name)) holidayByDay.set(name, h.reason);
  }

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your class weekly timetable: subjects, faculty, rooms, and time slots."
        why="Knowing your schedule helps you plan attendance and avoid missed classes."
        contextLabel="Class Timetable"
        statusTone={hasAny ? "ok" : "info"}
        statusSummary={hasAny ? `${periods.length} periods scheduled` : "No timetable configured yet."}
        primaryAction={{ label: "Today's Classes", href: "/student/today-class" }}
        secondaryActions={[{ label: "Attendance", href: "/student/attendance" }]}
      />
      {holidays.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
          <div className="font-semibold">Holidays this week — no classes:</div>
          <ul className="list-disc list-inside">
            {holidays.map((h) => (
              <li key={h.id}><span className="font-medium">{h.exception_date}</span> — {h.reason}{h.target_type !== "campus" ? ` (${h.target_type})` : ""}</li>
            ))}
          </ul>
        </div>
      )}
      <WidgetBoundary name="StudentTimetable" title="Weekly Timetable">
        <div className="p-4 min-w-0">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading timetable…
            </div>
          ) : !hasAny ? (
            <div className="flex flex-col items-center gap-2 py-8 text-text-muted">
              <Inbox className="w-8 h-8 opacity-40" />
              <p className="text-sm">No timetable configured for your class yet.</p>
              {classId ? <p className="text-xs font-mono">Class: {classId}</p> : <p className="text-xs">No class assigned. Contact your department.</p>}
            </div>
          ) : (
            <div className="space-y-4">
              {sortedDays.map((day) => (
                <div key={day}>
                  <h3 className="text-sm font-semibold text-text-primary mb-1.5 flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-action-primary" /> {day}
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr>
                          <th className="border border-border bg-surface p-2 text-left font-semibold">Period</th>
                          <th className="border border-border bg-surface p-2 text-left font-semibold">Subject</th>
                          <th className="border border-border bg-surface p-2 text-left font-semibold">Faculty</th>
                          <th className="border border-border bg-surface p-2 text-left font-semibold">Time</th>
                          <th className="border border-border bg-surface p-2 text-left font-semibold">Room</th>
                        </tr>
                      </thead>
                      <tbody>
                        {byDay.get(day)!.map((p, i) => (
                          <tr key={p.id}>
                            <td className="border border-border p-2 font-semibold">P{p.periodNumber || i + 1}</td>
                            <td className="border border-border p-2">{p.subject}</td>
                            <td className="border border-border p-2">{p.faculty}</td>
                            <td className="border border-border p-2">{p.startTime} – {p.endTime}</td>
                            <td className="border border-border p-2">{p.room}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function StudentTimetablePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentTimetableInner />
    </Suspense>
  );
}
