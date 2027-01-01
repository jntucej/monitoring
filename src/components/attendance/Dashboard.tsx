"use client";
import { useEffect, useState } from "react";
import { ChevronRight, Clock, RefreshCw, Download, Users, Play, UserCircle } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface PeriodRow {
  classId: string;
  className: string;
  teacherName: string | null;
  subject: string | null;
  hall: string | null;
  crId: string | null;
  crName: string | null;
  date: string;
  periodNo: number;
  startTime: string | null;
  endTime: string | null;
  enrolled: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
  taken: boolean;
  source: "faculty" | "cr" | null;
  recordedBy: string | null;
  confirmedBy: string | null;
  entries: Array<{ personId: string; name: string; roll: string | null; status: string; confirmed: boolean }>;
}

export default function AttendanceDashboard() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true); setErr(null);
    try {
      const res = await fetch(`/api/attendance/report?dateFrom=${date}&dateTo=${date}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load attendance");
      const json = await res.json();
      setPeriods((json?.data?.periods ?? []) as PeriodRow[]);
    } catch (e) { setErr(e instanceof Error ? e.message : "Failed to load attendance"); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [date]);

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const running = periods.filter((p) => p.startTime && p.endTime && p.startTime <= hhmm && hhmm <= p.endTime);
  const taken = periods.filter((p) => p.taken);
  const pending = periods.filter((p) => p.pending > 0);
  const notTaken = periods.filter((p) => !p.taken);

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Attendance — Live Module</h1>
          <p className="text-xs text-text-secondary">Which class is running, which period, subject, capacity and who is present.</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded border border-border-subtle bg-bg-base px-2 py-1 text-sm text-text-primary" />
          <button onClick={load} className="flex items-center gap-1 rounded bg-bg-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:opacity-90">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button onClick={() => window.open(`/api/attendance/report?dateFrom=${date}&dateTo=${date}&format=csv`, "_blank")} className="flex items-center gap-1 rounded bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>

      {err && <p className="text-sm text-red-500">{err}</p>}

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="Scheduled periods" value={periods.length} />
        <Stat label="Running now" value={running.length} tone={running.length ? "green" : undefined} />
        <Stat label="Taken" value={taken.length} />
        <Stat label="Pending confirm" value={pending.length} tone={pending.length ? "amber" : undefined} />
        <Stat label="Not taken" value={notTaken.length} tone={notTaken.length ? "red" : undefined} />
      </div>

      {/* Currently running banner */}
      {running.length > 0 && (
        <section className="rounded-xl border border-border-subtle bg-bg-surface p-3">
          <div className="flex items-center gap-2 mb-2">
            <Play className="h-4 w-4 text-green-600" />
            <span className="text-sm font-semibold text-text-primary">Currently running classes</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {running.map((p) => (
              <Link
                key={`${p.classId}-${p.periodNo}`}
                href={`/principal/attendance/${p.classId}/${date}/${p.periodNo}`}
                className="rounded-full border border-action-primary/20 bg-action-primary/5 px-3 py-1 text-xs font-medium text-action-primary hover:bg-action-primary/10 transition"
              >
                {p.className} · P{p.periodNo} {p.startTime}–{p.endTime}
              </Link>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-text-secondary"><Clock className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : (
        <div className="rounded-xl border border-border-subtle overflow-hidden">
          <table className="w-full text-sm">
            <caption className="sr-only">Class periods for {date}</caption>
            <thead className="bg-bg-elevated text-text-secondary">
              <tr>
                <th className="px-3 py-2 text-left">Class</th>
                <th className="px-3 py-2 text-left">Subject</th>
                <th className="px-3 py-2 text-left">Teacher</th>
                <th className="px-3 py-2 text-left">Hall</th>
                <th className="px-3 py-2 text-left">Period / Time</th>
                <th className="px-3 py-2 text-left">Capacity</th>
                <th className="px-3 py-2 text-left">Present</th>
                <th className="px-3 py-2 text-left">Absent</th>
                <th className="px-3 py-2 text-left">Pending</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {periods.map((p) => (
                <tr key={`${p.classId}-${p.periodNo}`}>
                  <td className="px-3 py-2 text-text-primary">{p.className}</td>
                  <td className="px-3 py-2 text-text-secondary">{p.subject ?? "—"}</td>
                  <td className="px-3 py-2 text-text-secondary">{p.teacherName ?? "—"}</td>
                  <td className="px-3 py-2 text-text-secondary">{p.hall ?? "—"}</td>
                  <td className="px-3 py-2 text-text-secondary">
                    P{p.periodNo}<br />
                    <span className="text-[10px] text-text-muted">{p.startTime ?? "—"}–{p.endTime ?? "—"}</span>
                  </td>
                  <td className="px-3 py-2 text-text-secondary">{p.enrolled}</td>
                  <td className="px-3 py-2 text-green-600">{p.present}</td>
                  <td className="px-3 py-2 text-red-500">{p.absent}</td>
                  <td className="px-3 py-2 text-amber-600">{p.pending}</td>
                  <td className="px-3 py-2">
                    {p.taken ? (
                      p.pending > 0 ? (
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700">Pending confirm</span>
                      ) : (
                        <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">Posted</span>
                      )
                    ) : (
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Not taken</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/principal/attendance/${p.classId}/${date}/${p.periodNo}`}
                      className="text-xs text-action-primary hover:underline"
                    >
                      Open period
                    </Link>
                  </td>
                </tr>
              ))}
              {periods.length === 0 && (
                <tr><td colSpan={11} className="px-3 py-8 text-center text-text-secondary">No scheduled periods for {date}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "green" | "amber" | "red" }) {
  const color = tone === "green" ? "text-green-600" : tone === "amber" ? "text-amber-600" : tone === "red" ? "text-red-500" : "text-text-primary";
  return (
    <div className="rounded-xl border border-border-subtle bg-bg-surface p-3">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}