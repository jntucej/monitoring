"use client";
// Audit infographics — a compact analytics band that sits above the log table
// on /sysadmin?view=audit. Pure-SVG, no chart library, colours via CSS vars
// (see @/components/sysadmin/kit/viz/theme).
//
// Data source: GET /api/admin/audit/stats (aggregated server-side), fetched
// through useStatsFetch and keyed on the time-window preset.
//
// Renders:
//   1. KPI tile row   — total events, active actors, last event, login success
//   2. Activity spark — per-day event volume (byDay) as an area sparkline
//   3. Action mix     — top actions as a horizontal pill bar list
//   4. Role mix       — events by actor role as a donut
//   5. Activity clock — 24-hour distribution (byHour) as heat cells

import { useMemo } from "react";
import { Activity, UserCog, Clock, ShieldCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { HeatStrip, HorizontalPillBarList } from "@/components/sysadmin/kit/viz";
import type { HeatCell, VizStatus } from "@/components/sysadmin/kit/viz";

import { useStatsFetch } from "@/components/sysadmin/mission/useAuditStats";

export type AuditWindow = "24h" | "7d" | "30d";

export interface AuditStatsData {
  total: number;
  byAction: { action: string; count: number }[];
  byActorRole: { role: string; count: number }[];
  byDay: { day: string; count: number }[];
  byHour: { hour: number; count: number }[];
  logins: { success: number; failed: number };
  activeActors: number;
  lastEventAt: string | null;
}

const WINDOW_DAYS: Record<AuditWindow, number> = { "24h": 1, "7d": 7, "30d": 30 };

// CSS-var names we rely on for status tints.
const STATUS_VAR: Record<string, string> = {
  ok: "var(--action-primary)",
  warn: "var(--action-warning)",
  error: "var(--action-danger)",
  info: "var(--action-info)",
  neutral: "var(--text-muted)",
};

function roleStatus(role: string): keyof typeof STATUS_VAR {
  if (role === "sysadmin") return "error";
  if (role === "admin") return "warn";
  if (role === "system") return "neutral";
  if (role === "operator" || role === "supervisor") return "info";
  return "ok";
}

function prettyAction(a: string): string {
  return a.toLowerCase().replace(/_/g, " ");
}

function relTime(iso: string | null): string {
  if (!iso) return "no events";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "unknown";
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

// ── area sparkline (SVG) ─────────────────────────────────────────────────────
function AreaSparkline({ values, label }: { values: number[]; label: string }) {
  const w = 240, h = 56, pad = 3;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : w;
  const pts = values.map((v, i) => {
    const x = pad + i * step;
    const y = h - pad - (v / max) * (h - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${(pad + (values.length - 1) * step).toFixed(1)},${h - pad} L${pad},${h - pad} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" role="img" aria-label={label}>
      <defs>
        <linearGradient id="audit-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={STATUS_VAR.ok} stopOpacity="0.35" />
          <stop offset="100%" stopColor={STATUS_VAR.ok} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#audit-spark)" />
      <path d={line} fill="none" stroke={STATUS_VAR.ok} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      {pts.length > 0 && <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.5} fill={STATUS_VAR.ok} />}
    </svg>
  );
}

function KpiTile({ icon: Icon, label, value, sub, accent }: {
  icon: any; label: string; value: string; sub?: string; accent: string;
}) {
  return (
    <div className="min-w-[140px] rounded-xl border border-border bg-bg-surface p-3">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <Icon className="h-3.5 w-3.5" style={{ color: accent }} />
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums" style={{ color: accent }}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-text-muted">{sub}</div>}
    </div>
  );
}

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-border bg-bg-surface p-3 ${className}`}>
      <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-muted">{title}</h3>
      {children}
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <div className="flex h-14 items-center justify-center text-xs text-text-muted">{text}</div>;
}

// Role-mix donut: a single SVG ring, segment-stacked by role share.
function RoleDonut({ data, total }: { data: { role: string; count: number; status: keyof typeof STATUS_VAR }[]; total: number }) {
  const size = 120, stroke = 16, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-28 w-28 shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={STATUS_VAR.neutral} strokeWidth={stroke} opacity={0.15} />
        {data.map((d) => {
          const frac = total ? d.count / total : 0;
          const dash = frac * c;
          const off = -acc * c;
          acc += frac;
          return (
            <circle
              key={d.role}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={STATUS_VAR[d.status]}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={off}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
        })}
        <text x="50%" y="46%" textAnchor="middle" className="fill-[var(--text-primary)] text-base font-semibold" style={{ fontSize: 16 }}>
          {total}
        </text>
        <text x="50%" y="60%" textAnchor="middle" className="fill-[var(--text-muted)]" style={{ fontSize: 9 }}>
          events
        </text>
      </svg>
      <div className="min-w-0 flex-1 space-y-1">
        {data.map((d) => (
          <div key={d.role} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_VAR[d.status] }} />
            <span className="flex-1 truncate text-text-primary">{d.role}</span>
            <span className="tabular-nums text-text-muted">{total ? Math.round((d.count / total) * 100) : 0}%</span>
          </div>
        ))}
        {data.length === 0 && <EmptyNote text="No role breakdown" />}
      </div>
    </div>
  );
}

export function AuditInfographics({ window: win, onWindowChange }: {
  window: AuditWindow;
  onWindowChange: (w: AuditWindow) => void;
}) {
  const api = useApi();
  const { data, loading, error } = useStatsFetch(api, win);

  const loginRate = useMemo(() => {
    if (!data) return null;
    const { success, failed } = data.logins;
    const total = success + failed;
    return total === 0 ? null : Math.round((success / total) * 100);
  }, [data]);

  const actionBars = useMemo(() => {
    if (!data) return [];
    const max = Math.max(1, ...data.byAction.map((a) => a.count));
    return data.byAction.slice(0, 8).map((a, i) => ({
      label: prettyAction(a.action),
      value: (a.count / max) * 100,
      valueLabel: a.count.toLocaleString(),
      status: (i === 0 ? "info" : "neutral") as VizStatus,
      unit: "count" as const,
    }));
  }, [data]);

  const hourCells = useMemo<HeatCell[]>(() => {
    if (!data) return [];
    return Array.from({ length: 24 }, (_, hour) => {
      const rec = data.byHour.find((h) => h.hour === hour);
      return { value: rec?.count ?? 0, label: `${String(hour).padStart(2, "0")}:00` };
    });
  }, [data]);

  const byDayValues = useMemo(() => {
    if (!data) return [];
    const days = WINDOW_DAYS[win];
    const map = new Map(data.byDay.map((d) => [d.day, d.count]));
    const out: number[] = [];
    const end = data.byDay.length ? new Date(data.byDay[data.byDay.length - 1].day) : new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - i);
      out.push(map.get(d.toISOString().slice(0, 10)) ?? 0);
    }
    return out;
  }, [data, win]);

  const roleDonut = useMemo(() => {
    if (!data) return [];
    return data.byActorRole.slice(0, 6).map((r) => ({ ...r, status: roleStatus(r.role) }));
  }, [data]);

  return (
    <div className="space-y-3">
      {/* window switcher + status */}
      <div className="flex items-center justify-between">
        <div className="text-xs text-text-muted">Activity & posture overview</div>
        <div className="flex gap-1 rounded-lg border border-border bg-bg-elevated p-0.5">
          {(["24h", "7d", "30d"] as AuditWindow[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onWindowChange(w)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                w === win ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-muted hover:text-text-primary"
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-lg border border-border bg-bg-elevated p-3 text-xs text-text-muted">{error}</div>}

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : data ? (
        <>
          {/* KPI row */}
          <div className="flex flex-wrap gap-3">
            <KpiTile icon={Activity} label="Events in window" value={data.total.toLocaleString()} sub={`${data.byDay.length} active days`} accent={STATUS_VAR.ok} />
            <KpiTile icon={UserCog} label="Active actors" value={String(data.activeActors)} sub="distinct user ids" accent={STATUS_VAR.info} />
            <KpiTile icon={Clock} label="Last event" value={relTime(data.lastEventAt)} sub={data.lastEventAt ? new Date(data.lastEventAt).toLocaleString() : undefined} accent={STATUS_VAR.neutral} />
            <KpiTile
              icon={ShieldCheck}
              label="Login success"
              value={loginRate === null ? "—" : `${loginRate}%`}
              sub={`${data.logins.success} ok · ${data.logins.failed} failed`}
              accent={loginRate !== null && loginRate < 95 ? STATUS_VAR.warn : STATUS_VAR.ok}
            />
          </div>

          {/* viz grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Card title="Daily volume">
              {byDayValues.length ? <AreaSparkline values={byDayValues} label="Events per day" /> : <EmptyNote text="No daily events in window" />}
            </Card>

            <Card title="Top actions">
              {actionBars.length ? <HorizontalPillBarList label="Top actions" items={actionBars} /> : <EmptyNote text="No actions recorded" />}
            </Card>

            <Card title="Events by role">
              <RoleDonut data={roleDonut} total={data.total} />
            </Card>

            <Card title="Hour-of-day" className="md:col-span-2 xl:col-span-1">
              <HeatStrip cells={hourCells} label="Events per hour of day" height={24} />
              <div className="mt-1.5 flex justify-between text-[10px] text-text-muted">
                <span>00</span><span>06</span><span>12</span><span>18</span><span>23</span>
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
