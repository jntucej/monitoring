/**
 * tests/unit/throughput-geometry.test.ts — P0 fix: no fabricated chart samples.
 *
 * The pre-fix useControlPlaneData hook appended `sampleNow(last.agent, 0, 0)`
 * when a poll's kernel counters were missing — fabricating a kernel=0 reading
 * that read as a real measurement. The fix records `null` for unavailable
 * polls and renders nulls as gaps.
 *
 * These tests lock the pure geometry contract:
 *   - null samples never become 0 in the value scale,
 *   - null samples break the path (a gap), not a point at y(0),
 *   - only real readings set the peak,
 *   - a series of only-null samples produces an empty path (honest "no data").
 */
import { describe, it, expect } from "vitest";
import {
  computeThroughputGeometry,
  type ThroughputSample,
} from "@/components/sysadmin/controlplane/throughput-geometry";

const H = 160;

function sample(t: string, agent: number | null, kernel: number | null): ThroughputSample {
  return { t, agent, kernel };
}

describe("computeThroughputGeometry — no fabricated samples", () => {
  it("renders real readings as connected path points", () => {
    const series = [sample("00:00:00", 1, 10), sample("00:00:30", 2, 20)];
    const g = computeThroughputGeometry(series, H);
    // Two real points → both curves start with M and continue with L.
    expect(g.agentPath.startsWith("M")).toBe(true);
    expect(g.kernelPath.startsWith("M")).toBe(true);
    expect(g.agentPath).toContain("L");
    expect(g.max).toBe(20);
  });

  it("does NOT coerce a null sample to 0 in the value scale", () => {
    // A single real reading of 50 plus a null poll. If null were treated as 0
    // it would not change max here, but the key assertion is the path: the
    // null must not add a point.
    const series = [sample("00:00:00", 50, 50), sample("00:00:30", null, null)];
    const g = computeThroughputGeometry(series, H);
    expect(g.max).toBe(50);
    // Only one real point → no L segment (a single point is M only).
    expect(g.agentPath).not.toContain("L");
    expect(g.kernelPath).not.toContain("L");
  });

  it("breaks the path at a null sample (gap), not a point at y(0)", () => {
    // real, null, real → the path must lift the pen at the null and resume
    // with a new M, never draw through a fabricated 0.
    const series = [
      sample("00:00:00", 10, 10),
      sample("00:00:30", null, null),
      sample("00:01:00", 20, 20),
    ];
    const g = computeThroughputGeometry(series, H);
    // Count move commands: 2 real segments separated by a gap → 2 M's.
    const mCount = (g.agentPath.match(/M/g) ?? []).length;
    expect(mCount).toBe(2);
    // The path must not contain a coordinate derived from a fabricated 0 for
    // the middle (null) index. A fabricated 0 would place a point at the
    // bottom of the chart; instead the middle index is absent entirely.
    // Verify the path has exactly the two real points' worth of commands.
    const coordCount = (g.agentPath.match(/[ML]/g) ?? []).length;
    expect(coordCount).toBe(2);
  });

  it("produces an empty path when every sample is null (honest no-data)", () => {
    const series = [sample("00:00:00", null, null), sample("00:00:30", null, null)];
    const g = computeThroughputGeometry(series, H);
    expect(g.agentPath).toBe("");
    expect(g.kernelPath).toBe("");
    expect(g.areaPath).toBe("");
    // Peak falls back to the 1 floor, not a fabricated measurement.
    expect(g.max).toBe(1);
  });

  it("only real readings contribute to the peak", () => {
    const series = [sample("00:00:00", 5, 7), sample("00:00:30", null, 3), sample("00:01:00", 9, null)];
    const g = computeThroughputGeometry(series, H);
    expect(g.max).toBe(9);
  });

  it("labels come from the series timestamps", () => {
    const series = [sample("00:00:00", 1, 1), sample("00:00:30", 2, 2), sample("00:01:00", 3, 3)];
    const g = computeThroughputGeometry(series, H);
    expect(g.labels).toEqual(["00:00:00", "00:00:30", "00:01:00"]);
  });
});