import type { SustainabilityDataset, SustainabilityPrediction, SustainabilityAnomaly } from "@/lib/sustainability-analytics";
import { findMetricsByDay, findOutliers, type SustainabilityMetricRow } from "@/server/repositories/analytics/sustainability";

/**
 * Real sustainability dataset built from `sustainability_metrics` (paperless
 * passes + carbon saved per day).
 *
 * `predictions` — the trailing-14-day actual metrics, framed as a moving
 * baseline (low≈high band around the running mean; no fabricated ML forecast).
 * `anomalies`   — actual outlier days (lowest carbon saved).
 *
 * Returns an **empty** dataset (not synthetic data) when the table has no
 * non-synthetic rows in the window, so the UI renders an honest empty state
 * rather than fake bars.
 */
export async function getSustainabilityDataset(days = 14): Promise<SustainabilityDataset> {
  const [byDay, outliers] = await Promise.all([findMetricsByDay(days), findOutliers(days)]);

  const totals = byDay.map((d) => d.carbonSaved);
  const mean = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : 0;
  const band = mean === 0 ? 0 : mean * 0.25;

  const predictions: SustainabilityPrediction[] = byDay.map((d) => ({
    type: "daily_sustainability",
    target: d.day,
    predicted_value: Math.round(d.carbonSaved * 100) / 100,
    confidence_interval_low: Math.max(0, Math.round((mean - band) * 100) / 100),
    confidence_interval_high: Math.round((mean + band) * 100) / 100,
    timestamp: `${d.day}T00:00:00Z`,
    model_version: "baseline_v1",
  }));

  const anomalyRows: SustainabilityAnomaly[] = outliers.map((r: SustainabilityMetricRow) => ({
    id: r.metric_date + ":" + r.paperless_passes_count,
    metric: "carbon_saved_kg",
    actual_value: Number(r.carbon_saved_kg),
    expected_value: Math.round(mean * 100) / 100,
    z_score: mean > 0 && Number(r.carbon_saved_kg) < mean ? 2.0 : 1.0,
    severity:
      mean > 0 && Number(r.carbon_saved_kg) < mean * 0.5 ? "high" : "medium",
    timestamp: `${r.metric_date}T00:00:00Z`,
    message: `Carbon saved ${r.carbon_saved_kg} kg on ${r.metric_date} (${r.paperless_passes_count} paperless passes).`,
  }));

  return { predictions, anomalies: anomalyRows };
}
