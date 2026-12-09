"use client";

/**
 * Per-student infographic panel.
 *
 * Consumes the professional, self-scoped BFF `GET /api/students/:id/overview`
 * (HOD / Principal / Vice-Principal / Supervisor / Admin / Sysadmin) and
 * renders the full record as infographics rather than flat lists:
 *
 *   - Attendance gauge (RadialGauge) driven by the config verdict: the student's
 *     aggregate % against the eligible + condonation thresholds.
 *   - Attendance donut (Present / Absent / Late) for the 30-day window.
 *   - 14-day trend chart: per-day attendance (P/A/L) + in/out movement.
 *   - Residential / academic split: hostel block, room, curfew, warden,
 *     student type (hostel vs day) + today's in/out presence state.
 *   - Open complaints count.
 *
 * Reuses the zero-dependency SVG chart primitives from shared/AttendanceCharts
 * and lazy-loads recharts for the trend (same pattern as admin/EntryExitChart).
 * Degrades to "no data" empty states — never crashes on a missing source.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useApiResource } from "@/hooks/useApiResource";
import { RadialGauge, MultiSegmentDonut } from "@/components/shared/AttendanceCharts";
import {
  GraduationCap, Home, LogIn, LogOut, AlertTriangle, Building2, Clock,
} from "lucide-react";

type Overview = {
  studentId: string;
  identity: {
    name?: string; roll?: string; year?: number | null; section?: string | null;
    studentType?: string | null; hostelBlock?: string | null; roomNumber?: string | null;
    hostelCurfewTime?: string | null; wardenName?: string | null;
    departmentId?: string | null; status?: string;
  } | null;
  attendance: { present: number; absent: number; late: number; total: number; pct: number };
  verdict: {
    status: string;
    aggregatePct: number;
    targetPct: number;
    condonationFloorPct: number;
    conductedPeriods: number;
    hallTicketLocked: boolean;
    safeBunksOrNeeded: { type: "SAFE_BUNKS" | "CLASSES_NEEDED"; count: number };
    condonationRemedyAvailable: boolean;
  } | null;
  timeline: Array<{ day: string; present: number; absent: number; late: number }>;
  movement: {
    byDay: Array<{ day: string; ins: number; outs: number }>;
    today: { day: string; check_in: string | null; check_out: string | null; curfew_violations: number } | null;
  };
  complaints: { open: number; total: number };
};

const RECENT_DAYS = 14;

function lastNDays(): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = RECENT_DAYS - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function shortDay(day: string): string {
  const d = new Date(day + "T00:00:00");
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-IN", { weekday: "short" });
}

// Lazy recharts trend (IntersectionObserver mount pattern, same as admin/EntryExitChart).
const TrendChart = dynamic(
  () =>
    import("recharts").then((mod) => {
      const { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } = mod;
      return function TrendChartImpl({
        attendance,
        movement,
      }: {
        attendance: Array<{ label: string; present: number; absent: number; late: number }>;
        movement: Array<{ label: string; inCount: number; outCount: number }>;
      }) {
        const data = attendance.map((a, i) => ({
          ...a,
          inCount: movement[i]?.inCount ?? 0,
          outCount: movement[i]?.outCount ?? 0,
        }));
        return (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 5, right: 8, left: -12, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--text-muted)" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border)",
                  color: "var(--text-primary)",
                }}
              />
              <Bar dataKey="present" fill="var(--action-success, #10b981)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="absent" fill="var(--action-danger, #ef4444)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="late" fill="var(--action-warning, #f59e0b)" radius={[3, 3, 0, 0]} />
              <Line type="monotone" dataKey="inCount" stroke="var(--action-primary, #6366f1)" dot={false} strokeWidth={1.5} />
              <Line type="monotone" dataKey="outCount" stroke="var(--action-info, #38bdf8)" dot={false} strokeWidth={1.5} />
            </ComposedChart>
          </ResponsiveContainer>
        );
      };
    }),
  {
    ssr: false,
    loading: () => (
      <div className="h-[180px] flex items-center justify-center text-text-muted text-sm">Loading…</div>
    ),
  },
);

const STUDENT_TYPE_LABELS: Record<string, string> = {
  HM: "Hostel · Male", HF: "Hostel · Female", DM: "Day · Male", DF: "Day · Female",
};

export function StudentInfographicPanel({ studentId }: { studentId: string }) {
  const { data, loading, error } = useApiResource<Overview>(
    `/api/students/${encodeURIComponent(studentId)}/overview`,
    { ttlMs: 60_000, enabled: !!studentId },
  );

  const chartRef = useRef<HTMLDivElement>(null);
  const [chartVisible, setChartVisible] = useState(false);
  useEffect(() => {
    if (!chartRef.current) return;
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setChartVisible(true); },
      { rootMargin: "120px" },
    );
    io.observe(chartRef.current);
    return () => io.disconnect();
  }, []);

  const onChartMount = useCallback(() => setChartVisible(true), []);

  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-bg-surface p-4 space-y-3">
        <div className="h-4 w-40 animate-pulse rounded bg-bg-elevated/60" />
        <div className="h-[180px] animate-pulse rounded bg-bg-elevated/40" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-lg border border-border bg-bg-surface p-4 text-xs text-text-muted">
        {error ?? "No attendance/movement data available for this student yet."}
      </div>
    );
  }

  const att = data.attendance;
  const verdict = data.verdict;
  const days = lastNDays();
  const attByDay: Array<{ label: string; present: number; absent: number; late: number }> =
    days.map((d) => {
      const row = data.timeline.find((t) => t.day === d);
      return { label: shortDay(d), present: row?.present ?? 0, absent: row?.absent ?? 0, late: row?.late ?? 0 };
    });
  const movByDay: Array<{ label: string; inCount: number; outCount: number }> =
    days.map((d) => {
      const row = data.movement.byDay.find((m) => m.day === d);
      return { label: shortDay(d), inCount: row?.ins ?? 0, outCount: row?.outs ?? 0 };
    });

  const today = data.movement.today;
  const isHostel = (data.identity?.studentType ?? "").startsWith("H");
  const openComplaints = data.complaints.open;

  return (
    <div className="rounded-lg border border-border bg-bg-surface p-4 space-y-4">
      {/* ── Row 1: attendance gauge + attendance donut + today's presence ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Attendance gauge (verdict-driven thresholds) */}
        <div className="flex items-center justify-center">
          <RadialGauge
            pct={att.pct}
            gatePct={verdict?.targetPct}
            condPct={verdict?.condonationFloorPct}
            label={att.total === 0 ? "No data" : `${att.pct}%`}
            subLabel="Attendance (30d)"
          />
        </div>

        {/* Attendance donut */}
        <div className="flex items-center gap-3">
          <MultiSegmentDonut
            size={96}
            strokeWidth={11}
            centerTop={att.total}
            centerBottom="records"
            segments={[
              { label: "Present", value: att.present, hex: "var(--action-success, #10b981)" },
              { label: "Absent", value: att.absent, hex: "var(--action-danger, #ef4444)" },
              { label: "Late", value: att.late, hex: "var(--action-warning, #f59e0b)" },
            ]}
          />
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--action-success, #10b981)" }} /> Present <b className="ml-auto">{att.present}</b></div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--action-danger, #ef4444)" }} /> Absent <b className="ml-auto">{att.absent}</b></div>
            <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--action-warning, #f59e0b)" }} /> Late <b className="ml-auto">{att.late}</b></div>
          </div>
        </div>

        {/* Today's in/out presence + verdict badge */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Today</div>
          <div className="flex items-center gap-2">
            {today?.check_in ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-600 px-2 py-0.5 text-xs"><LogIn className="w-3 h-3" /> In {new Date(today.check_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-bg-elevated/60 text-text-muted px-2 py-0.5 text-xs"><LogIn className="w-3 h-3" /> Not in</span>
            )}
            {today?.check_out ? (
              <span className="inline-flex items-center gap-1 rounded bg-indigo-500/15 text-indigo-600 px-2 py-0.5 text-xs"><LogOut className="w-3 h-3" /> Out {new Date(today.check_out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-bg-elevated/60 text-text-muted px-2 py-0.5 text-xs">On campus</span>
            )}
          </div>
          {today && today.curfew_violations > 0 && (
            <div className="inline-flex items-center gap-1 text-rose-500 text-xs"><AlertTriangle className="w-3 h-3" /> {today.curfew_violations} curfew violation(s)</div>
          )}
          {verdict && (
            <div className="pt-1">
              <div className={`text-xs font-semibold ${verdict.status === "ELIGIBLE" || verdict.status === "CONDONATION_APPROVED" ? "text-emerald-600" : verdict.hallTicketLocked ? "text-rose-600" : "text-amber-600"}`}>
                Hall ticket: {verdict.status}
              </div>
              {verdict.safeBunksOrNeeded.type === "CLASSES_NEEDED" ? (
                <div className="text-[10px] text-text-muted">Needs {verdict.safeBunksOrNeeded.count} more attended class to clear {verdict.targetPct}%</div>
              ) : (
                <div className="text-[10px] text-text-muted">{verdict.safeBunksOrNeeded.count} safe bunks above {verdict.targetPct}% threshold</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Row 2: 14-day trend (attendance bars + movement lines) ── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">14-day attendance &amp; movement trend</h4>
          <div className="flex items-center gap-3 text-[10px] text-text-muted">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: "var(--action-success, #10b981)" }} /> Present</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: "var(--action-danger, #ef4444)" }} /> Absent</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: "var(--action-primary, #6366f1)" }} /> In</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: "var(--action-info, #38bdf8)" }} /> Out</span>
          </div>
        </div>
        <div ref={chartRef} className="h-[180px] rounded border border-border bg-bg-elevated/20 p-2">
          {data.attendance.total === 0 && data.movement.byDay.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-text-muted">No attendance or movement in the last 14 days.</div>
          ) : chartVisible ? (
            <TrendChart attendance={attByDay} movement={movByDay} />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-text-muted" onClick={onChartMount}>Loading chart…</div>
          )}
        </div>
      </div>

      {/* ── Row 3: academic + residential (hostel) snapshot ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded border border-border bg-bg-elevated/30 p-3">
          <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted"><GraduationCap className="w-3.5 h-3.5" /> Academic</div>
          <div className="space-y-1 text-xs text-text-primary">
            <div>Year {data.identity?.year ?? "—"} {data.identity?.section ? `· ${data.identity.section}` : ""}</div>
            <div>Roll: {data.identity?.roll ?? "—"}</div>
            {data.identity?.departmentId && <div>Department on record</div>}
            {openComplaints > 0 && (
              <div className="text-rose-500 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {openComplaints} open complaint(s)</div>
            )}
          </div>
        </div>
        <div className="rounded border border-border bg-bg-elevated/30 p-3">
          <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted"><Home className="w-3.5 h-3.5" /> Residential (hostel)</div>
          <div className="space-y-1 text-xs text-text-primary">
            <div>{isHostel ? <span className="text-emerald-600">Hostel student</span> : <span className="text-text-muted">Day student</span>}
              {data.identity?.studentType ? <span className="text-text-muted"> ({STUDENT_TYPE_LABELS[data.identity.studentType] ?? data.identity.studentType})</span> : null}
            </div>
            {data.identity?.hostelBlock && (
              <div className="flex items-center gap-1"><Building2 className="w-3 h-3 text-text-muted" /> Block {data.identity.hostelBlock}{data.identity?.roomNumber ? ` · Room ${data.identity.roomNumber}` : ""}</div>
            )}
            {data.identity?.wardenName && <div className="text-text-muted">Warden: {data.identity.wardenName}</div>}
            {data.identity?.hostelCurfewTime && <div className="text-text-muted flex items-center gap-1"><Clock className="w-3 h-3" /> Curfew {data.identity.hostelCurfewTime}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
