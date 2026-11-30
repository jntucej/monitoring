"use client";

/**
 * ThroughputChart + RadialGauge — pure SVG, zero dependency, data-driven.
 *
 * ThroughputChart renders the dual-curve Agent/Kernel outbox series
 * (agent = in-flight + dead-letter events, kernel = cumulative sent) as two
 * polylines with a gradient area fill. RadialGauge renders a 270° arc ring
 * with a value label for the campus-node / H0201-hub gauges. Both accept raw
 * data via props; no constants are invented here — series and percentages
 * come from the caller.
 */
import { useMemo } from "react";

export function ThroughputChart({
  series,
  height = 160,
}: {
  series: Array<{ t: string; agent: number; kernel: number }>;
  height?: number;
}) {
  const width = 600;
  const pad = 8;
  const { agentPath, kernelPath, areaPath, max, labels } = useMemo(() => {
    const n = Math.max(series.length, 2);
    const vals = series.flatMap((p) => [p.agent, p.kernel]);
    const maxV = Math.max(1, ...vals);
    const x = (i: number) => pad + (i * (width - 2 * pad)) / (n - 1);
    const y = (v: number) => height - pad - (v / maxV) * (height - 2 * pad);
    const toPath = (get: (i: number) => number) =>
      series.map((_, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(get(i)).toFixed(1)}`).join(" ");
    const a = toPath((i) => series[i]?.agent ?? 0);
    const k = toPath((i) => series[i]?.kernel ?? 0);
    const area =
      `${a} L${x(Math.max(series.length - 1, 0)).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
    return {
      agentPath: a,
      kernelPath: k,
      areaPath: area,
      max: maxV,
      labels: series.slice(0, 3).map((p) => p.t),
    };
  }, [series, height]);

  if (series.length < 2) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border text-xs text-text-tertiary">
        Collecting throughput samples… (two polls required)
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-[11px] text-text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Agent in-flight + DLQ
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-400" /> Kernel sent (cumulative)
        </span>
        <span className="ml-auto tabular-nums">peak {max}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Dual-curve Agent and Kernel throughput over time"
        className="w-full"
      >
        <defs>
          <linearGradient id="cp-agent-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#cp-agent-fill)" />
        <path d={kernelPath} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
        <path d={agentPath} fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      {labels.length > 0 && (
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-text-tertiary">
          {labels.map((l, i) => (
            <span key={`${l}-${i}`}>{l}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A 270° radial gauge ring. `percent` is the fraction of the ring that is
 * "active" (0–100, clamped); `display` is the value shown in the center.
 * Color derives from status, not from hardcoded tiers.
 */
export function RadialGauge({
  label,
  sublabel,
  percent,
  display,
  tone = "ok",
}: {
  label: string;
  sublabel?: string;
  percent: number;
  display: string;
  tone?: "ok" | "warn" | "error" | "muted";
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const arc = c * 0.75; // 270°
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const filled = (arc * clamped) / 100;
  const color =
    tone === "error" ? "#f87171" : tone === "warn" ? "#fbbf24" : tone === "muted" ? "#a1a1aa" : "#34d399";

  return (
    <div className="flex min-w-[120px] flex-col items-center gap-1.5">
      <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-[225deg]" role="img" aria-label={`${label}: ${display}`}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border-default, #3f3f46)" strokeWidth="8" strokeDasharray={`${arc} ${c}`} strokeLinecap="round" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={`${filled} ${c}`}
          strokeLinecap="round"
          style={{ transition: "stroke-dasharray 600ms ease" }}
        />
      </svg>
      <div className="-mt-10 flex flex-col items-center">
        <span className="text-lg font-semibold tabular-nums text-text-primary">{display}</span>
      </div>
      <div className="text-center">
        <div className="text-xs font-medium text-text-primary">{label}</div>
        {sublabel && <div className="text-[10px] text-text-tertiary">{sublabel}</div>}
      </div>
    </div>
  );
}
