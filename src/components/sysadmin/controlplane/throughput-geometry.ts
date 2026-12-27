/**
 * throughput-geometry.ts — pure chart-geometry for the dual-curve throughput
 * chart. Extracted from Charts.tsx so the no-fabrication contract is unit
 * testable without a DOM.
 *
 * Honesty contract: a `null` sample means "no real reading this poll". It is
 * rendered as a GAP (the path lifts the pen), never coerced to 0. Only real
 * (non-null) readings contribute to the value scale.
 */

export interface ThroughputSample {
  t: string;
  agent: number | null;
  kernel: number | null;
}

export interface ThroughputGeometry {
  agentPath: string;
  kernelPath: string;
  areaPath: string;
  max: number;
  labels: string[];
}

const WIDTH = 600;
const PAD = 8;

/** Build an SVG path that breaks (lifts the pen) at null samples. */
function buildPath(
  series: ThroughputSample[],
  get: (p: ThroughputSample) => number | null,
  x: (i: number) => number,
  y: (v: number) => number,
): string {
  let d = "";
  let pen = false;
  series.forEach((p, i) => {
    const v = get(p);
    if (v == null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    pen = true;
  });
  return d.trim();
}

export function computeThroughputGeometry(series: ThroughputSample[], height: number): ThroughputGeometry {
  const n = Math.max(series.length, 2);
  // Only real readings contribute to the scale — nulls are gaps, never 0.
  const vals = series.flatMap((p) => [p.agent, p.kernel]).filter((v): v is number => v != null);
  const maxV = Math.max(1, ...vals);
  const x = (i: number) => PAD + (i * (WIDTH - 2 * PAD)) / (n - 1);
  const y = (v: number) => height - PAD - (v / maxV) * (height - 2 * PAD);

  const agentPath = buildPath(series, (p) => p.agent, x, y);
  const kernelPath = buildPath(series, (p) => p.kernel, x, y);

  // Area fill only where the agent curve has real points; skip nulls.
  const agentPoints = series.map((p, i) => ({ p, i })).filter(({ p }) => p.agent != null);
  const areaPath =
    agentPoints.length > 1
      ? agentPoints
          .map(({ p, i }, idx) => `${idx === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.agent as number).toFixed(1)}`)
          .join(" ") +
        ` L${x(agentPoints[agentPoints.length - 1].i).toFixed(1)},${y(0).toFixed(1)} L${x(agentPoints[0].i).toFixed(1)},${y(0).toFixed(1)} Z`
      : "";

  return {
    agentPath,
    kernelPath,
    areaPath,
    max: maxV,
    labels: series.slice(0, 3).map((p) => p.t),
  };
}