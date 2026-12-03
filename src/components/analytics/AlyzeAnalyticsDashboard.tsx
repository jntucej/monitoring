'use client';

import React, { useEffect, useState } from 'react';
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
}: {
  title: string;
  rows: PillRow[];
  tone: 'orange' | 'blue' | 'green';
}) {
  const barColors = {
    orange: 'bg-orange-500/90 text-white',
    blue: 'bg-blue-600/90 text-white',
    green: 'bg-emerald-500/90 text-white',
  }[tone];

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold text-slate-800">{title}</h3>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3">
            <div className="relative h-7 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`flex h-full items-center rounded-full px-3 text-xs font-medium ${barColors}`}
                style={{ width: `${Math.max(24, row.pct)}%` }}
              >
                <span className="truncate">{row.label}</span>
              </div>
            </div>
            <span className="w-14 text-right text-xs font-semibold tabular-nums text-slate-700">
              {row.count.toLocaleString()}
            </span>
          </div>
        ))}
      </div>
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ surface, timeframe, dept });
    fetch(`/api/admin/analytics/alyze?${params.toString()}`)
      .then((r) => r.json())
      .then((json: AlyzeAnalyticsPayload) => {
        if (active) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surface, timeframe, dept]);

  const maxHour = Math.max(...(data?.hourlyBars.map((b) => b.count) ?? [1]));
  const activeFunnel = data?.sankey[funnelTab];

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
                  onClick={() => setTimeframe(tf.key)}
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
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {(data?.kpis ?? []).map((kpi) => {
            const isGood = kpi.positiveIsGood ? kpi.deltaPct >= 0 : kpi.deltaPct <= 0;
            return (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:border-orange-300"
              >
                <p className="truncate text-xs font-medium text-slate-500">{kpi.label}</p>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tabular-nums text-slate-900">
                    {loading ? '…' : kpi.value}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {kpi.deltaPct > 0 ? `+${kpi.deltaPct}%` : `${kpi.deltaPct}%`}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Row 2: 24h Activity Histogram + Top Routes */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Hourly Campus & Gate Activity (24h)</h3>
              <span className="text-xs text-slate-500">
                {hoveredHour !== null && data
                  ? `${data.hourlyBars[hoveredHour].hour} · ${data.hourlyBars[hoveredHour].count.toLocaleString()} events`
                  : 'Peaks: 08–10 AM, 01 PM, 08–09 PM'}
              </span>
            </div>
            <div className="flex h-48 items-end gap-1.5 pt-4">
              {(data?.hourlyBars ?? []).map((bar, idx) => {
                const heightPct = Math.max(8, Math.round((bar.count / maxHour) * 100));
                const active = hoveredHour === idx || bar.isPeak;
                return (
                  <div
                    key={bar.hour}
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
                      <span className="mt-1.5 text-[10px] tabular-nums text-slate-400">{bar.hour.slice(0, 2)}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <PillListCard title="Most Used Routes" rows={data?.topRoutes ?? []} tone="orange" />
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
              <div
                className="grid grid-cols-2 gap-2 transition-transform"
                style={{ transform: `scale(${mapZoom})`, transformOrigin: 'center' }}
              >
                {(data?.campusZones ?? []).map((zone) => (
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
            </div>
          </div>

          <PillListCard title="Top Departments & Hostel Blocks" rows={data?.topDeptsAndBlocks ?? []} tone="blue" />
          <PillListCard title="Entry Channels" rows={data?.entryChannels ?? []} tone="green" />
        </section>

        {/* Row 4: Devices & OS + Top Actions + Browsers */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Devices & OS Split</h3>
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-blue-50/70 p-3">
                <p className="text-xs text-slate-500">Mobile</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-blue-700">
                  {data?.devices.mobile.pct ?? 0}%
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 p-3">
                <p className="text-xs text-slate-500">Desktop / Kiosk</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                  {data?.devices.desktop.pct ?? 0}%
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(data?.devices.os ?? []).map((os) => (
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
          </div>

          <PillListCard title="Top Actions Triggered" rows={data?.topActions ?? []} tone="blue" />
          <PillListCard title="Client / Browser Breakdown" rows={data?.browsers ?? []} tone="green" />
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
                  onClick={() => setFunnelTab(key)}
                  className={`rounded-lg px-3 py-1 transition ${
                    funnelTab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {activeFunnel?.empty ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No funnel events recorded for the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="grid min-w-[720px] grid-cols-4 gap-4">
                {(activeFunnel?.steps ?? []).map((step) => (
                  <div key={step.step} className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {step.title}
                    </p>
                    <div className="rounded-2xl bg-gradient-to-br from-orange-500 to-orange-400 p-4 text-white shadow-sm">
                      <p className="text-xs font-medium opacity-90">{step.activeLabel}</p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {step.activeCount.toLocaleString()}
                      </p>
                    </div>
                    {step.dropOffLabel && (
                      <div className="rounded-xl bg-slate-200/80 p-3 text-slate-700">
                        <p className="text-[11px] font-medium text-slate-500">Drop Off · {step.dropOffLabel}</p>
                        <p className="mt-0.5 text-sm font-bold tabular-nums">
                          {step.dropOffCount?.toLocaleString()}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
