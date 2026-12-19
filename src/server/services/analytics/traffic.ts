import type { TrafficDataset, TrafficPrediction, TrafficAnomaly } from "@/lib/traffic-analytics";
import { countEventsByDay, findAnomalies, type TrafficEventRow } from "@/server/repositories/analytics/traffic";

/**
 * Real traffic dataset built from `location_exceptions` (the production gate-event log).
 *
 * `predictions` — the trailing-14-day actual event counts, framed as a moving
 * baseline (low≈high band around the running mean; no fabricated ML forecast).
 * `anomalies`   — actual high/critical gate exceptions in the window.
 *
 * Returns an **empty** dataset (not synthetic data) when the table has no rows
 * in the window, so the UI renders an honest empty state rather than fake bars.
 */
export async function getTrafficDataset(days = 14): Promise<TrafficDataset> {
  const [byDay, anomalies] = await Promise.all([countEventsByDay(days), findAnomalies(days)]);

  const totals = byDay.map((d) => d.total);
  const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const band = mean === 0 ? 0 : mean * 0.25;

  const predictions: TrafficPrediction[] = byDay.map((d) => ({
    type: "daily_gate_events",
    target: d.day,
    predicted_value: d.total,
    confidence_interval_low: Math.max(0, Math.round(mean - band)),
    confidence_interval_high: Math.round(mean + band),
    timestamp: `${d.day}T00:00:00Z`,
    model_version: "baseline_v1", // moving baseline, not a trained model
  }));

  const anomalyRows: TrafficAnomaly[] = anomalies.map((r: TrafficEventRow) => ({
    id: r.created_at + ":" + r.location_id,
    metric: r.event_type,
    actual_value: 1,
    expected_value: 0,
    z_score: r.severity === "critical" ? 3.0 : 2.0,
    severity: r.severity === "critical" ? "critical" : r.severity === "high" ? "high" : "medium",
    timestamp: r.created_at,
    message: `Gate exception (${r.severity}) on gate ${r.location_id}`,
  }));

  return { predictions, anomalies: anomalyRows };
}
