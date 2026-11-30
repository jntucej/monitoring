"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";
import { useAuthStore } from "@/stores/authStore";

// ── Types matching the /api/admin/analytics/alyze payload ─────────────
interface KpiCard { value: number; deltaPct: number; }
interface AlyzePayload {
  meta: { cached: boolean; generatedAt: string; filtersApplied: Record<string, string> };
  kpis: {
    activeSessionsAndScans: KpiCard;
    avgSessionOrApprovalTimeSec: KpiCard;
    dropOffOrRejectionRatePct: KpiCard;
    circularsNotedRatePct: KpiCard;
    formAndAgentInteractions: KpiCard;
    frictionAndFailedScans: KpiCard;
  };
  hourlyBars: Array<{ hour: string; count: number; isPeak: boolean }>;
  topRoutes: Array<{ route: string; count: number; pct: number }>;
  campusZones: Array<{ id: string; name: string; count: number; sharePct: number }>;
  topDeptsAndBlocks: Array<{ label: string; count: number; pct: number }>;
  entryChannels: Array<{ channel: string; count: number; pct: number }>;
  devices: {
    mobile: { count: number; pct: number };
    desktop: { count: number; pct: number };
    os: Array<{ name: string; count: number; pct: number }>;
  };
  topActions: Array<{ action: string; count: number; pct: number }>;
  browsers: Array<{ name: string; count: number; pct: number }>;
  sankey: {
    gatePass: SankeyFunnel;
    circularNoted: SankeyFunnel;
    agentDoubt: SankeyFunnel;
  };
}

interface SankeyFunnel {
  empty: boolean;
  steps: Array<{
    label: string;
    value: number;
    dropOff?: { label: string; value: number };
  }>;
}

// ── Color tokens (matching the HTML theme) ────────────────────────────
const COLORS = {
  orange: "#FF551A",
  orangeLight: "#FF844B",
  blue: "#3B82F6",
  blueLight: "#4F7DF3",
  green: "#10B981",
  greenLight: "#22C55E",
  indigo: "#1E1B4B",
  indigoLight: "#312E81",
  gray: "#94A3B8",
  grayLight: "#CBD5E1",
  card: "#FFFFFF",
  border: "#EAECEF",
  canvas: "#F6F7F9",
  text: "#0F172A",
  textMuted: "#64748B",
} as const;

// ── Sub-components ────────────────────────────────────────────────────

function KpiCardBlock({ label, value, delta }: { label: string; value: string; delta?: number }) {
  const deltaColor = delta !== undefined && delta > 0 ? COLORS.green : delta !== undefined && delta < 0 ? COLORS.orange : COLORS.textMuted;
  const deltaSign = delta !== undefined && delta > 0 ? "+" : "";
  return (
    <div
      className="rounded-2xl border p-4 transition-all hover:shadow-md"
      style={{ background: COLORS.card, borderColor: COLORS.border }}
    >
      <div className="text-xs font-medium" style={{ color: COLORS.textMuted }}>{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums" style={{ color: COLORS.text }}>{value}</div>
      {delta !== undefined && (
        <div className="mt-1 text-xs font-semibold tabular-nums" style={{ color: deltaColor }}>
          {deltaSign}{delta.toFixed(1)}%
        </div>
      )}
    </div>
  );
}

function PillBarList({ title, items, color, keyField = "label" }: {
  title: string;
  items: Array<Record<string, unknown> & { count: number; pct: number }>;
  color: string;
  keyField?: string;
}) {
  return (
    <div
      className="rounded-2xl border p-4"
      style={{ background: COLORS.card, borderColor: COLORS.border }}
    >
      <h3 className="mb-3 text-sm font-semibold" style={{ color: COLORS.text }}>{title}</h3>
      <div className="space-y-2">
        {items.slice(0, 8).map((item: any) => (
          <div key={String(item[keyField])} className="flex items-center gap-2">
            <div
              className="relative flex h-6 min-w-0 flex-1 items-center overflow-hidden rounded-full text-xs font-medium text-white"
              style={{ width: `${Math.max(item.pct, 4)}%` }}
            >
              <div className="absolute inset-0 rounded-full" style={{ background: color }} />
              <span className="relative z-10 truncate px-2">{String(item[keyField])}</span>
            </div>
            <span className="shrink-0 text-xs tabular-nums" style={{ color: COLORS.textMuted }}>
              {item.count}
            </span>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs" style={{ color: COLORS.textMuted }}>No data</p>}
      </div>
    </div>
  );
}

function HourlyBars({ bars }: { bars: AlyzePayload["hourlyBars"] }) {
  const max = Math.max(1, ...bars.map((b) => b.count));
  return (
    <div
      className="rounded-2xl border p-4"
      style={{ background: COLORS.card, borderColor: COLORS.border }}
    >
      <h3 className="mb-3 text-sm font-semibold" style={{ color: COLORS.text }}>
        24-Hour Campus & Gate Activity
      </h3>
      <div className="flex h-32 items-end gap-1">
        {bars.map((bar) => (
          <div key={bar.hour} className="group relative flex-1">
            <div
              className="w-full rounded-t transition-all"
              style={{
                height: `${(bar.count / max) * 100}%`,
                minHeight: bar.count > 0 ? 4 : 2,
                background: bar.isPeak
                  ? `linear-gradient(180deg, ${COLORS.orange} 0%, ${COLORS.orangeLight} 100%)`
                  : COLORS.grayLight,
              }}
            />
            <div className="pointer-events-none absolute -top-8 left-1/2 hidden -translate-x-1/2 rounded bg-gray-900 px-2 py-1 text-xs text-white group-hover:block">
              {bar.hour}: {bar.count}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs" style={{ color: COLORS.textMuted }}>
        <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
      </div>
    </div>
  );
}

function SankeyDiagram({ funnel, title }: { funnel: SankeyFunnel; title: string }) {
  if (funnel.empty) {
    return (
      <div
        className="flex h-40 items-center justify-center rounded-2xl border"
        style={{ background: COLORS.card, borderColor: COLORS.border }}
      >
        <p className="text-sm" style={{ color: COLORS.textMuted }}>No flow data</p>
      </div>
    );
  }

  const steps = funnel.steps;
  const maxVal = Math.max(1, ...steps.map((s) => s.value));
  const barWidth = 100 / Math.max(steps.length, 1);

  return (
    <div
      className="rounded-2xl border p-4"
      style={{ background: COLORS.card, borderColor: COLORS.border }}
    >
      <h3 className="mb-3 text-sm font-semibold" style={{ color: COLORS.text }}>{title}</h3>
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {steps.map((step, i) => (
          <div key={i} className="flex flex-col items-center gap-1" style={{ minWidth: 80 }}>
            <div className="text-xs font-medium tabular-nums" style={{ color: COLORS.text }}>
              {step.value.toLocaleString()}
            </div>
            <div
              className="w-16 rounded-lg"
              style={{
                height: `${Math.max((step.value / maxVal) * 80, 8)}px`,
                background: i === 0
                  ? `linear-gradient(90deg, ${COLORS.orange}, ${COLORS.orangeLight})`
                  : `linear-gradient(90deg, ${COLORS.blue}, ${COLORS.blueLight})`,
              }}
            />
            <div className="text-center text-xs" style={{ color: COLORS.textMuted }}>
              {step.label}
            </div>
            {step.dropOff && (
              <div className="text-xs" style={{ color: COLORS.orange }}>
                -{step.dropOff.value} ({step.dropOff.label})
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveTrafficIndicator() {
  const [live, setLive] = useState<{ traffic: number; kiosk: number; probes: number } | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/admin/analytics/live");
    sourceRef.current = es;
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        setLive({ traffic: data.liveCampusTraffic, kiosk: data.activeKiosks, probes: data.probesExcluded });
      } catch {}
    };
    es.onerror = () => { es.close(); };
    return () => es.close();
  }, []);

  return (
    <div className="flex items-center gap-4 rounded-xl px-4 py-2 text-xs" style={{ background: COLORS.canvas }}>
      <div className="flex items-center gap-2">
        <div className="h-2 w-2 animate-pulse rounded-full" style={{ background: COLORS.green }} />
        <span style={{ color: COLORS.textMuted }}>Live Traffic</span>
      </div>
      {live ? (
        <>
          <span className="tabular-nums" style={{ color: COLORS.text }}>{live.traffic} req/5s</span>
          <span className="tabular-nums" style={{ color: COLORS.text }}>{live.kiosk} kiosks</span>
          <span className="tabular-nums" style={{ color: COLORS.textMuted }}>{live.probes} probes excluded</span>
        </>
      ) : (
        <span style={{ color: COLORS.textMuted }}>connecting…</span>
      )}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────

export function AlyzeAnalyticsDashboard({
  mode,
  canDrillDown,
}: {
  mode: "admin" | "principal";
  canDrillDown: boolean;
}) {
  const [surface, setSurface] = useState("all");
  const [timeframe, setTimeframe] = useState("24h");
  const [roleFilter, setRoleFilter] = useState("");
  const [persona, setPersona] = useState("");
  const [dept, setDept] = useState("");
  const [block, setBlock] = useState("");
  const [activeSankeyTab, setActiveSankeyTab] = useState<"gatePass" | "circularNoted" | "agentDoubt">("gatePass");

  const params = new URLSearchParams({
    surface,
    timeframe,
    ...(roleFilter ? { role: roleFilter } : {}),
    ...(persona ? { persona } : {}),
    ...(dept ? { dept } : {}),
    ...(block ? { block } : {}),
  });

  const { data: payload, loading, error, refresh } = useApiResource<AlyzePayload>(
    `/api/admin/analytics/analyze?${params.toString()}`,
  );

  const kpis = payload?.kpis;

  return (
    <div className="min-h-dvh p-4" style={{ background: COLORS.canvas }}>
      {/* Top Control Bar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select
          value={surface}
          onChange={(e) => setSurface(e.target.value)}
          className="rounded-lg border px-3 py-1.5 text-xs"
          style={{ background: COLORS.card, borderColor: COLORS.border }}
        >
          <option value="all">All Surfaces</option>
          <option value="gate_kiosks">Gate Kiosks</option>
          <option value="student_parent">Student / Parent</option>
          <option value="faculty_academics">Faculty / Academics</option>
          <option value="hostel_mess">Hostel / Mess</option>
          <option value="agent_chat">Agent / Chat</option>
        </select>

        <div className="flex gap-1">
          {["24h", "today", "7d", "30d", "semester", "ay"].map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              style={{
                background: timeframe === tf ? COLORS.orange : COLORS.card,
                color: timeframe === tf ? "#fff" : COLORS.textMuted,
                border: `1px solid ${COLORS.border}`,
              }}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>

        {canDrillDown && (
          <select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
            className="rounded-lg border px-3 py-1.5 text-xs"
            style={{ background: COLORS.card, borderColor: COLORS.border }}
          >
            <option value="">All Depts</option>
            {["IT", "CSE", "ECE", "EEE", "ME"].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        )}

        <div className="ml-auto">
          <LiveTrafficIndicator />
        </div>
      </div>

      {loading && !payload && (
        <div className="flex h-64 items-center justify-center text-sm" style={{ color: COLORS.textMuted }}>
          Loading analytics…
        </div>
      )}

      {error && (
        <div className="rounded-xl p-4 text-sm" style={{ background: "#FEF2F2", color: "#DC2626" }}>
          {error}
        </div>
      )}

      {payload && (
        <div className="space-y-4">
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <KpiCardBlock label="Active Sessions & Scans" value={String(kpis?.activeSessionsAndScans.value ?? 0)} delta={kpis?.activeSessionsAndScans.deltaPct} />
            <KpiCardBlock label="Avg Approval Time (s)" value={String(kpis?.avgSessionOrApprovalTimeSec.value ?? 0)} delta={kpis?.avgSessionOrApprovalTimeSec.deltaPct} />
            <KpiCardBlock label="Drop-Off / Rejection %" value={`${kpis?.dropOffOrRejectionRatePct.value ?? 0}%`} delta={kpis?.dropOffOrRejectionRatePct.deltaPct} />
            <KpiCardBlock label="Circulars Noted %" value={`${kpis?.circularsNotedRatePct.value ?? 0}%`} delta={kpis?.circularsNotedRatePct.deltaPct} />
            <KpiCardBlock label="Form & Agent Interactions" value={String(kpis?.formAndAgentInteractions.value ?? 0)} delta={kpis?.formAndAgentInteractions.deltaPct} />
            <KpiCardBlock label="Friction / Failed Scans" value={String(kpis?.frictionAndFailedScans.value ?? 0)} delta={kpis?.frictionAndFailedScans.deltaPct} />
          </div>

          {/* Hourly Bars + Top Routes */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <HourlyBars bars={payload.hourlyBars} />
            <PillBarList title="Top Routes" items={payload.topRoutes} color={COLORS.orange} keyField="route" />
          </div>

          {/* Depts/Blocks + Entry Channels + Devices */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <PillBarList title="Top Departments & Blocks" items={payload.topDeptsAndBlocks} color={COLORS.blue} />
            <PillBarList title="Entry Channels" items={payload.entryChannels} color={COLORS.green} keyField="channel" />
            <div
              className="rounded-2xl border p-4"
              style={{ background: COLORS.card, borderColor: COLORS.border }}
            >
              <h3 className="mb-3 text-sm font-semibold" style={{ color: COLORS.text }}>Devices & Browsers</h3>
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-xs" style={{ color: COLORS.textMuted }}>
                    Mobile {payload.devices.mobile.pct}% · Desktop {payload.devices.desktop.pct}%
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full">
                    <div style={{ width: `${payload.devices.mobile.pct}%`, background: COLORS.green }} />
                    <div style={{ width: `${payload.devices.desktop.pct}%`, background: COLORS.blue }} />
                  </div>
                </div>
                <div className="space-y-1">
                  {payload.devices.os.slice(0, 4).map((o) => (
                    <div key={o.name} className="flex items-center justify-between text-xs">
                      <span style={{ color: COLORS.textMuted }}>{o.name}</span>
                      <span className="tabular-nums" style={{ color: COLORS.text }}>{o.pct}%</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  {payload.browsers.slice(0, 4).map((b) => (
                    <div key={b.name} className="flex items-center justify-between text-xs">
                      <span style={{ color: COLORS.textMuted }}>{b.name}</span>
                      <span className="tabular-nums" style={{ color: COLORS.text }}>{b.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Sankey Funnel Tabs */}
          <div
            className="rounded-2xl border p-4"
            style={{ background: COLORS.card, borderColor: COLORS.border }}
          >
            <div className="mb-3 flex gap-2">
              {([
                ["gatePass", "Gate Pass"],
                ["circularNoted", "Circular 'Noted'"],
                ["agentDoubt", "Agent & Doubt"],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setActiveSankeyTab(key)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    background: activeSankeyTab === key ? COLORS.indigo : COLORS.canvas,
                    color: activeSankeyTab === key ? "#fff" : COLORS.textMuted,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <SankeyDiagram
              funnel={payload.sankey[activeSankeyTab]}
              title={
                activeSankeyTab === "gatePass"
                  ? "Gate Pass: Draft → Consent → Approval → Scan"
                  : activeSankeyTab === "circularNoted"
                  ? "Circular: Published → Viewed → Noted → Action Met"
                  : "Agent: Opened → KB Hit → Draft → Confirmed"
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
