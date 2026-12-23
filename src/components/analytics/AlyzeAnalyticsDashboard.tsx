'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  AlyzeAnalyticsPayload,
  FunnelTabKey,
  LiveTrafficEvent,
  PillRow,
  SurfaceKey,
  TimeframeKey,
} from '@/types/analytics';

interface Props {
  mode: 'admin' | 'principal';
  canDrillDown: boolean;
}

const SURFACES: Array<{ key: SurfaceKey; label: string }> = [
  { key: 'all', label: 'All Campus' },
  { key: 'gate_kiosks', label: 'Gate Kiosks' },
  { key: 'student_parent', label: 'Student & Parent' },
  { key: 'faculty_academics', label: 'Faculty & Academics' },
  { key: 'hostel_mess', label: 'Hostel & Mess' },
  { key: 'agent_chat', label: 'Agent & Chat' },
];

const TIMEFRAMES: Array<{ key: TimeframeKey; label: string }> = [
  { key: '24h', label: '24h' },
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: 'semester', label: 'Semester' },
  { key: 'ay', label: 'AY' },
];

function LiveTrafficStrip() {
  const [live, setLive] = useState<LiveTrafficEvent | null>(null);

  useEffect(() => {
    const es = new EventSource('/api/admin/analytics/live');
    es.onmessage = (e) => {
      try {
        setLive(JSON.parse(e.data));
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700 ring-1 ring-emerald-200">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
        Live Campus Traffic: <strong className="tabular-nums">{live?.liveCampusTraffic ?? '—'}</strong>
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600 ring-1 ring-slate-200">
        Health Probes Excluded ({live?.probesExcluded ?? 0})
      </span>
    </div>
  );
}

function PillListCard({
  title,
  rows,
  tone,
  emptyHint,
}: {
  title: string;
  rows: PillRow[];
  tone: 'orange' | 'blue' | 'green';
  emptyHint?: string;
}) {
  const barColors = {
    orange: 'bg-orange-500/90 text-white',
    blue: 'bg-blue-600/90 text-white',
    green: 'bg-emerald-500/90 text-white',
  }[tone];

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title}</h3>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">{emptyHint ?? 'No data recorded yet.'}</p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <div className="relative h-7 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`flex h-full items-center rounded-full px-3 text-xs font-medium ${barColors}`}
                  style={{ width: `${Math.max(24, row.pct ?? 0)}%` }}
                >
                  <span className="truncate">{row.label}</span>
                </div>
              </div>
              <span className="w-14 text-right text-xs font-semibold tabular-nums text-slate-700">
                {row.count?.toLocaleString() ?? 0}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── KPI card (API shape: { label, value, delta, tone, sub }) ────────────────
function KpiCard({
  kpi,
  loading,
}: {
  kpi: { label: string; value: string; delta: string; tone: string; sub?: string };
  loading: boolean;
}) {
  const toneMap: Record<string, string> = {
    emerald: 'bg-emerald-50 text-emerald-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    rose: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-700',
    navy: 'bg-slate-100 text-slate-700',
  };
  const tone = toneMap[kpi.tone] ?? toneMap.navy;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-orange-300">
      <p className="truncate text-xs font-medium text-slate-500">{kpi.label}</p>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="text-xl font-bold tabular-nums text-slate-900">{loading ? '…' : kpi.value}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
          {kpi.delta}
        </span>
      </div>
      {kpi.sub && <p className="mt-1.5 text-[11px] text-slate-400">{kpi.sub}</p>}
    </div>
  );
}

// ── Sankey funnel step ────────────────────────────────────────────────────────
interface SankeyStep {
  step: string;
  count: number | null;
  source: string | null;
}

function FunnelStep({ step, idx, total }: { step: SankeyStep; idx: number; total: number }) {
  const notTracked = step.count === null;
  const pct = !notTracked && total > 0 && step.count !== null ? Math.round((step.count / total) * 100) : null;
  const stepColors = ['bg-orange-500', 'bg-orange-400', 'bg-amber-500', 'bg-amber-400'];
  const bg = stepColors[idx] ?? 'bg-orange-400';

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{step.step}</p>
      <div className={`rounded-2xl ${bg} p-4 text-white shadow-sm`}>
        <p className="text-xs font-medium opacity-90">
          {notTracked ? 'Not yet tracked' : `${pct}% of cohort`}
        </p>
        <p className="mt-1 text-xl font-bold tabular-nums">
          {notTracked ? '—' : (step.count ?? 0).toLocaleString()}
        </p>
      </div>
      {notTracked && (
        <p className="text-[10px] text-slate-400">
          {step.source ? `Source: ${step.source}` : 'Telemetry collection pending'}
        </p>
      )}
    </div>
  );
}

export default function AlyzeAnalyticsDashboard({ mode, canDrillDown }: Props) {
  const [surface, setSurface] = useState<SurfaceKey>('all');
  const [timeframe, setTimeframe] = useState<TimeframeKey>('24h');
  const [dept, setDept] = useState('all');
  const [funnelTab, setFunnelTab] = useState<FunnelTabKey>('gatePass');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const [data, setData] = useState<AlyzeAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ surface, timeframe, dept });
    fetch(`/api/admin/analytics/analyze?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((json) => {
        if (!active) return;
        // Accept both { data: {...} } and bare object shapes
        const payload = (json?.data ?? json) as AlyzeAnalyticsPayload;
        // Accept only objects with at least one expected analytics key —
        // reject error envelopes ({ success: false, error: ... }) explicitly.
        const isPayload = payload && typeof payload === 'object' && !Array.isArray(payload)
          && !('success' in payload && 'error' in payload);
        if (isPayload) {
          setData(payload);
          setLoadError(false);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surface, timeframe, dept]);

  // Safe normalised access — the API returns real data or null; never fabricate.
  // Guard against the envelope being set as data (json?.data ?? json fallback)
  // and against any field being explicitly null in the API response.
  const raw: Record<string, unknown> | null = data as Record<string, unknown> | null;
  const hourlyBars: Array<{ hour: string | number; label?: string; count: number | null; isPeak?: boolean }> =
    Array.isArray(raw?.hourlyBars) ? raw.hourlyBars : [];
  const maxHour = Math.max(...(hourlyBars.length > 0 ? hourlyBars.map((b) => b.count ?? 0) : [1]));

  const sankey: Record<string, SankeyStep[]> =
    (data?.sankey as unknown as Record<string, SankeyStep[]>) ?? {};
  const activeFunnel: SankeyStep[] | undefined = sankey[funnelTab];

  const kpis: Array<{ label: string; value: string; delta: string; tone: string; sub?: string }> =
    (data?.kpis as unknown as Array<{ label: string; value: string; delta: string; tone: string; sub?: string }>) ?? [];

  const topRoutes: PillRow[] = ((data as unknown as Record<string, unknown>)?.topRoutes as PillRow[]) ?? [];
  const topDeptsAndBlocks: PillRow[] = ((data as unknown as Record<string, unknown>)?.topDeptsAndBlocks as PillRow[]) ??
    ((data as unknown as Record<string, unknown>)?.topDepts as unknown as PillRow[] ?? []);
  const entryChannels: PillRow[] = ((data as unknown as Record<string, unknown>)?.entryChannels as PillRow[]) ?? [];
  const topActions: PillRow[] = ((data as unknown as Record<string, unknown>)?.topActions as PillRow[]) ?? [];
  const browsers: PillRow[] | null = ((data as unknown as Record<string, unknown>)?.browsers as PillRow[] | null) ?? null;

  const campusZones: Array<{ id: string; name: string; count: number; sharePct: number }> =
    ((data as unknown as Record<string, unknown>)?.campusZones as Array<{ id: string; name: string; count: number; sharePct: number }>) ??
    ((data as unknown as Record<string, unknown>)?.campusZones as Array<{ id: string; label: string; scans: number | null }>)?.map((z) => {
      const total = ((data as unknown as Record<string, unknown>)?.campusZones as Array<{ scans: number | null }>)?.reduce(
        (s, zz) => s + (zz.scans ?? 0),
        0,
      );
      const cnt = z.scans ?? 0;
      return { id: z.id, name: z.label ?? z.id, count: cnt, sharePct: total > 0 ? Math.round((cnt / total) * 100) : 0 };
    }) ?? [];

  const devices = (data?.devices ?? { mobile: { pct: 0 }, desktop: { pct: 0 }, os: [] }) as {
    mobile?: { pct: number };
    desktop?: { pct: number };
    os?: Array<{ name: string; pct: number }>;
  };

  // ── Error / not-loaded state ───────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-10 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
          <svg className="h-6 w-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9.75 1.5A9.75 9.75 0 0 1 21 12c0-5.384-4.384-9.75-9.75-9.75S1.5 6.616 1.5 12a9.75 9.75 0 0 0 3.75 7.688m12.962 0A9.75 9.75 0 0 1 12 21.75c-5.384 0-9.75-4.384-9.75-9.75m18.962 0h.008a.5.5 0 0 1 .496.583L21.25 17.5" />
          </svg>
        </div>
        <p className="text-sm font-semibold text-amber-800">Unable to load analytics data</p>
        <p className="max-w-sm text-xs text-amber-600">
          The analytics service may be temporarily unavailable. Check your connection and try again.
        </p>
        <button
          onClick={() => {
            setLoadError(false);
            setLoading(true);
            const params = new URLSearchParams({ surface, timeframe, dept });
            fetch(`/api/admin/analytics/analyze?${params.toString()}`)
              .then((r) => (r.ok ? r.json() : Promise.reject(r)))
              .then((json) => {
                const payload = (json?.data ?? json) as AlyzeAnalyticsPayload;
                if (payload && typeof payload === 'object') {
                  setData(payload);
                  setLoadError(false);
                } else {
                  setLoadError(true);
                }
              })
              .catch(() => setLoadError(true))
              .finally(() => setLoading(false));
          }}
          className="mt-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] p-4 text-slate-900 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-4">
        {/* Top Control Bar */}
        <header className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                {mode === 'principal' ? 'Governance Analytics' : 'Campus Analytics'}
              </h1>
              <p className="text-xs text-slate-500">
                monitor.ucej.in · {mode === 'principal' ? 'Read-Only Executive View · Zero PII' : canDrillDown ? 'SuperAdmin Diagnostics Enabled' : 'Aggregated Operations'}
              </p>
            </div>

            <select
              value={surface}
              onChange={(e) => setSurface(e.target.value as SurfaceKey)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              {SURFACES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="all">All Depts</option>
              <option value="IT">IT</option>
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="EEE">EEE</option>
              <option value="ME">ME</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.key}
                  onClick={() => setTimeframe(tf.key as TimeframeKey)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    timeframe === tf.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Isolated Live SSE Strip */}
        <LiveTrafficStrip />

        {/* 6 Top KPI Cards */}
        {kpis.length > 0 && (
          <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {kpis.map((kpi) => (
              <KpiCard key={kpi.label} kpi={kpi} loading={loading} />
            ))}
          </section>
        )}

        {/* Row 2: 24h Activity Histogram + Top Routes */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Hourly Campus &amp; Gate Activity (24h)</h3>
              <span className="text-xs text-slate-500">
                {hoveredHour !== null && hourlyBars[hoveredHour]
                  ? `${hourlyBars[hoveredHour].label ?? hourlyBars[hoveredHour].hour} · ${(hourlyBars[hoveredHour].count ?? 0).toLocaleString()} events`
                  : 'Hover a bar to see hourly detail'}
              </span>
            </div>
            {hourlyBars.length > 0 ? (
              <div className="flex h-48 items-end gap-1.5 pt-4">
                {hourlyBars.map((bar, idx) => {
                  const heightPct = Math.max(8, Math.round(((bar.count ?? 0) / maxHour) * 100));
                  const active = hoveredHour === idx || bar.isPeak;
                  const hourLabel = typeof bar.hour === 'string' ? bar.hour : String(bar.hour).padStart(2, '0');
                  return (
                    <div
                      key={idx}
                      onMouseEnter={() => setHoveredHour(idx)}
                      onMouseLeave={() => setHoveredHour(null)}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                    >
                      <div
                        className={`w-full rounded-full transition-all ${
                          active ? 'bg-orange-500' : 'bg-slate-200 group-hover:bg-orange-400'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                      {idx % 4 === 0 && (
                        <span className="mt-1.5 text-[10px] tabular-nums text-slate-400">{hourLabel.slice(0, 2)}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center text-xs text-slate-400">
                No activity recorded for this period yet.
              </div>
            )}
          </div>

          <PillListCard
            title="Most Used Routes"
            rows={topRoutes}
            tone="orange"
            emptyHint="No route telemetry recorded yet."
          />
        </section>

        {/* Row 3: UCEJ Campus Spatial Map + Top Depts/Blocks + Entry Channels */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">UCEJ Campus Spatial Map</h3>
              <div className="flex gap-1">
                <button
                  onClick={() => setMapZoom((z) => Math.min(1.4, +(z + 0.15).toFixed(2)))}
                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Zoom+
                </button>
                <button
                  onClick={() => setMapZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))}
                  className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Zoom-
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl bg-slate-50 p-3">
              {campusZones.length > 0 ? (
                <div
                  className="grid grid-cols-2 gap-2 transition-transform"
                  style={{ transform: `scale(${mapZoom})`, transformOrigin: 'center' }}
                >
                  {campusZones.map((zone) => (
                    <div
                      key={zone.id}
                      className="rounded-xl border border-slate-200 bg-white p-2.5 hover:border-orange-400"
                    >
                      <p className="truncate text-xs font-semibold text-slate-800">{zone.name}</p>
                      <p className="mt-1 text-xs tabular-nums text-slate-500">
                        {zone.count.toLocaleString()} · <span className="font-semibold text-orange-600">{zone.sharePct}%</span>
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex h-24 items-center justify-center text-xs text-slate-400">
                  No gate scan telemetry recorded yet.
                </div>
              )}
            </div>
          </div>

          <PillListCard
            title="Top Departments & Hostel Blocks"
            rows={topDeptsAndBlocks}
            tone="blue"
            emptyHint="No department breakdown recorded yet."
          />
          <PillListCard
            title="Entry Channels"
            rows={entryChannels}
            tone="green"
            emptyHint="Entry channel telemetry is not yet tracked."
          />
        </section>

        {/* Row 4: Devices & OS + Top Actions + Browsers */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Devices &amp; OS Split</h3>
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-blue-50/70 p-3">
                <p className="text-xs text-slate-500">Mobile</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-blue-700">
                  {devices.mobile?.pct ?? 0}%
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3">
                <p className="text-xs text-slate-500">Desktop / Kiosk</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                  {devices.desktop?.pct ?? 0}%
                </p>
              </div>
            </div>
            {devices.os && devices.os.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {devices.os.map((os) => (
                  <span
                    key={os.name}
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
                      os.name === 'iOS' || os.name === 'macOS'
                        ? 'bg-indigo-950 text-white'
                        : os.name === 'Android'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-blue-600 text-white'
                    }`}
                  >
                    {os.name} · {os.pct}%
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No OS breakdown recorded yet.</p>
            )}
          </div>

          <PillListCard
            title="Top Actions Triggered"
            rows={topActions}
            tone="blue"
            emptyHint="No audit actions recorded yet."
          />
          {browsers && browsers.length > 0 ? (
            <PillListCard title="Client / Browser Breakdown" rows={browsers} tone="green" />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-800">Client / Browser Breakdown</h3>
              <p className="py-6 text-center text-xs text-slate-400">No session data recorded yet.</p>
            </div>
          )}
        </section>

        {/* Row 5: Full-Width 3-Tab 4-Step Sankey Funnel */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-800">Operational Journey Map (4-Step Funnel)</h3>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-medium">
              {(
                [
                  ['gatePass', 'Gate Pass Funnel'],
                  ['circularNoted', 'Circular "Noted"'],
                  ['agentDoubt', 'Agent & Doubt'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFunnelTab(key as FunnelTabKey)}
                  className={`rounded-lg px-3 py-1 transition ${
                    funnelTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeFunnel && activeFunnel.length > 0 ? (
            <div className="overflow-x-auto pb-2">
              <div className="grid min-w-[720px] grid-cols-4 gap-4">
                {activeFunnel.map((step, idx) => (
                  <FunnelStep key={step.step} step={step} idx={idx} total={activeFunnel[0]?.count ?? 0} />
                ))}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-500">
              No funnel events recorded for the selected filters.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
