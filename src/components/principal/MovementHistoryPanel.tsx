"use client";

/**
 * MovementHistoryPanel — interactive gate in/out infographic for any user
 * (student, staff, visitor). Data: GET /api/principal/users/[id]/movements.
 *
 * - No date → last 30 days; a date picker switches to that day's records.
 * - Info: IN/OUT donut, 30-day per-day bar chart, time-in-campus average,
 *   reasons & gate breakdowns (top 5), summary strip.
 * - Rows: IN/OUT chip, gate, reason, operator, corrected flag.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine, ArrowUpFromLine, BarChart3, CalendarDays,
  Clock, Loader2, RefreshCw, Timer, TrendingUp,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { MultiSegmentDonut } from "@/components/shared/AttendanceCharts";

interface Movement {
  id: string;
  direction: string;
  reason: string | null;
  gate: string | null;
  operator: string | null;
  timestamp: string;
  corrected: boolean;
}

interface Analytics {
  total: number;
  ins: number;
  outs: number;
  firstIn: string | null;
  lastOut: string | null;
  currentStatus: string | null;
  avgTimeInCampusMinutes: number | null;
  busiestDay: { day: string; count: number } | null;
  daysOnCampus: number;
  perDay: Array<{ day: string; ins: number; outs: number; timeInMinutes: number | null }>;
  byReason: Array<{ reason: string; count: number }>;
  byGate: Array<{ gate: string; count: number }>;
}

interface MovementResponse {
  person: { name: string; role: string | null; status: string };
  date: string;
  movements: Movement[];
  analytics: Analytics;
}

function fmtTs(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function fmtMins(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function DirChip({ direction }: { direction: string }) {
  const isIn = direction.toUpperCase() === "IN";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
        isIn ? "bg-emerald-500/15 text-emerald-700" : "bg-rose-500/15 text-rose-700"
      }`}
    >
      {isIn ? <ArrowDownToLine className="h-3 w-3" /> : <ArrowUpFromLine className="h-3 w-3" />}
      {isIn ? "IN" : "OUT"}
    </span>
  );
}

/** Zero-dependency SVG bar chart — one bar per active day, IN (emerald) vs OUT (rose). */
function PerDayBars({ perDay }: { perDay: Analytics["perDay"] }) {
  const days = perDay.slice(-14);
  if (days.length === 0) return null;
  const max = Math.max(...days.map((d) => d.ins + d.outs), 1);
  const W = 560;
  const H = 96;
  const pad = 8;
  const bw = Math.min(28, ((W - pad * 2) / days.length) * 0.7);
  const gap = ((W - pad * 2) / days.length) * 0.3;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label="Per-day in/out activity">
        {days.map((d, i) => {
          const x = pad + i * (bw + gap);
          const hIn = (d.ins / max) * H;
          const hOut = (d.outs / max) * H;
          return (
            <g key={d.day}>
              <title>{`${d.day}: ${d.ins} IN · ${d.outs} OUT`}</title>
              <rect x={x} y={H - hIn} width={bw / 2 - 0.5} height={hIn} rx="2" fill="#10b981" opacity="0.85" />
              <rect x={x + bw / 2 + 0.5} y={H - hOut} width={bw / 2 - 0.5} height={hOut} rx="2" fill="#f43f5e" opacity="0.7" />
            </g>
          );
        })}
        {days.map((d, i) => {
          const x = pad + i * (bw + gap);
          const show = i % Math.ceil(days.length / 7) === 0 || i === days.length - 1;
          return show ? (
            <text key={d.day} x={x + bw / 2} y={H + 12} textAnchor="middle" className="fill-[var(--text-muted,#64748b)] text-[8px]">
              {d.day.slice(5)}
            </text>
          ) : null;
        })}
      </svg>
      <div className="mt-1 flex items-center gap-3 text-[10px] text-text-muted">
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-emerald-500/85" /> IN</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-rose-500/70" /> OUT</span>
        <span className="ml-auto">{days.length} active days shown</span>
      </div>
    </div>
  );
}

export function MovementHistoryPanel({ userId }: { userId: string }) {
  const [data, setData] = useState<MovementResponse | null>(null);
  const [date, setDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dirFilter, setDirFilter] = useState<"ALL" | "IN" | "OUT">("ALL");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = date ? `?date=${date}` : "";
      const res = await fetch(
        `/api/principal/users/${encodeURIComponent(userId)}/movements${qs}`,
        { headers: { ...getAuthHeaders() } },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.error?.message ?? `HTTP ${res.status}`);
        setData(null);
      } else {
        setData((json?.data ?? json) as MovementResponse);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }, [userId, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const a = data?.analytics;
  const filtered = useMemo(
    () => (data?.movements ?? []).filter((m) => dirFilter === "ALL" || m.direction === dirFilter),
    [data, dirFilter],
  );

  const perDay = a?.perDay ?? [];
  const last30 = useMemo(() => perDay.slice(-30), [perDay]);

  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Clock className="h-4 w-4 text-indigo-600" />
          Movement History
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-base px-2 py-1.5">
            <CalendarDays className="h-3.5 w-3.5 text-text-muted" />
            <input
              type="date"
              value={date}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-xs text-text-primary outline-none"
              aria-label="Pick a date to see that day's in/out records"
            />
          </div>
          {date && (
            <button
              type="button"
              onClick={() => setDate("")}
              className="rounded-lg border border-border px-2 py-1.5 text-[10px] font-medium text-text-muted hover:text-text-primary"
            >
              Last 30 days
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh movement history"
            className="rounded-lg border border-border p-1.5 text-text-muted hover:text-text-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading && (
        <p className="flex items-center gap-2 text-xs text-text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </p>
      )}

      {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-600">{error}</p>}

      {!loading && !error && data && a && (
        <div className="space-y-4">
          {/* Summary strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg bg-bg-elevated px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-text-muted">Events</p>
              <p className="text-sm font-semibold text-text-primary">
                {a.total}
                <span className="ml-1 text-[10px] font-normal text-text-muted">
                  {date ? "that day" : "last 30 days"}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-bg-elevated px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-text-muted">First IN · Last OUT</p>
              <p className="text-xs font-medium text-text-secondary">
                {fmtTs(a.firstIn)} <span className="text-text-muted">→</span> {fmtTs(a.lastOut)}
              </p>
            </div>
            <div className="rounded-lg bg-bg-elevated px-3 py-2">
              <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-text-muted">
                <Timer className="h-3 w-3" /> Avg time on campus
              </p>
              <p className="text-xs font-medium text-text-primary">
                {a.avgTimeInCampusMinutes != null ? fmtMins(a.avgTimeInCampusMinutes) : "—"}
                <span className="ml-1 text-[10px] font-normal text-text-muted">/ day</span>
              </p>
            </div>
            <div className="rounded-lg bg-bg-elevated px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-text-muted">Current</p>
              <p className="text-xs font-medium">
                {a.currentStatus ? (
                  <span className={a.currentStatus === "IN" ? "text-emerald-700" : "text-rose-700"}>
                    {a.currentStatus === "IN" ? "Inside campus" : "Outside / checked out"}
                  </span>
                ) : (
                  <span className="text-text-muted">No record</span>
                )}
              </p>
            </div>
          </div>

          {/* Charts row: donut + bars */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center gap-4 rounded-lg bg-bg-elevated p-3">
              <MultiSegmentDonut
                size={96}
                strokeWidth={11}
                segments={[
                  { label: "IN", value: a.ins, hex: "#10b981" },
                  { label: "OUT", value: a.outs, hex: "#f43f5e" },
                ]}
                centerTop={`${a.total}`}
                centerBottom="events"
              />
              <div className="space-y-1.5 text-xs">
                <p className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="font-medium text-text-primary">{a.ins}</span>
                  <span className="text-text-muted">check-ins</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  <span className="font-medium text-text-primary">{a.outs}</span>
                  <span className="text-text-muted">check-outs</span>
                </p>
                {a.busiestDay && (
                  <p className="flex items-center gap-1 text-[10px] text-text-muted">
                    <TrendingUp className="h-3 w-3" />
                    Busiest: {a.busiestDay.day} ({a.busiestDay.count} events)
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-lg bg-bg-elevated p-3">
              <p className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-text-muted">
                <BarChart3 className="h-3 w-3" /> {date ? "Day activity" : "Last 14 active days"}
              </p>
              {perDay.length > 0 ? (
                <PerDayBars perDay={last30} />
              ) : (
                <p className="py-6 text-center text-xs text-text-muted">No gate activity in this range.</p>
              )}
            </div>
          </div>

          {/* Breakdowns */}
          {(a.byReason.length > 0 || a.byGate.length > 0) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-bg-elevated p-3">
                <p className="mb-2 text-[10px] uppercase tracking-wide text-text-muted">Top reasons</p>
                <ul className="space-y-1">
                  {a.byReason.slice(0, 5).map((r) => (
                    <li key={r.reason} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-text-secondary">{r.reason.replace(/_/g, " ")}</span>
                      <span className="font-mono text-[10px] text-text-muted">{r.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg bg-bg-elevated p-3">
                <p className="mb-2 text-[10px] uppercase tracking-wide text-text-muted">Gates used</p>
                <ul className="space-y-1">
                  {a.byGate.slice(0, 5).map((g) => (
                    <li key={g.gate} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-text-secondary">{g.gate}</span>
                      <span className="font-mono text-[10px] text-text-muted">{g.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Log with direction filter */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text-secondary">
                {date ? "That day's in/out" : "Recent in/out"} ({filtered.length})
              </p>
              <div className="flex gap-1">
                {(["ALL", "IN", "OUT"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDirFilter(f)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                      dirFilter === f
                        ? "bg-action-primary text-white"
                        : "bg-bg-elevated text-text-muted hover:text-text-primary"
                    }`}
                  >
                    {f === "ALL" ? "All" : f}
                  </button>
                ))}
              </div>
            </div>

            {filtered.length > 0 ? (
              <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                {filtered.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-bg-elevated px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <DirChip direction={m.direction} />
                      <span className="truncate text-text-primary">{m.gate ?? "Gate"}</span>
                      {m.reason && <span className="truncate text-[10px] text-text-muted">{m.reason}</span>}
                      {m.corrected && (
                        <span className="rounded bg-amber-500/15 px-1 text-[9px] font-semibold text-amber-600">
                          CORRECTED
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-medium text-text-secondary">{fmtTs(m.timestamp)}</p>
                      {m.operator && <p className="text-[10px] text-text-muted">by {m.operator}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">
                {dirFilter !== "ALL"
                  ? `No ${dirFilter} events found in this range.`
                  : date
                    ? "No in/out records for the selected date."
                    : "No gate movements recorded in the last 30 days."}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
