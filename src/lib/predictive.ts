import { query } from "@/lib/postgres";

export interface PredictionItem {
  id?: string;
  type: "traffic" | "attendance" | "pass_volume";
  target: string;
  predicted_value: number;
  confidence_interval_low: number;
  confidence_interval_high: number;
  timestamp: string;
  model_version: string;
}

function exponentialSmoothing(series: number[], alpha: number = 0.3): number {
  if (series.length === 0) return 0;
  let smoothed = series[0];
  for (let i = 1; i < series.length; i++) {
    smoothed = alpha * series[i] + (1 - alpha) * smoothed;
  }
  return Math.round(smoothed * 10) / 10;
}

/**
 * Rebuilds the traffic forecast baseline from real hourly `movement_logs`
 * (trailing 48h). Returns [] when there is no real source data — no fabricated
 * fallback curves or synthetic attendance/pass-volume figures.
 */
export async function generatePredictions(): Promise<PredictionItem[]> {
  const modelVersion = "v1.2-exp-smooth";
  const now = new Date();

  const { rows } = await query<{ bucket: string; count: number }>(
    `SELECT date_trunc('hour', timestamp) AS bucket, COUNT(*)::int AS count
       FROM movement_logs
      WHERE timestamp >= now() - interval '48 hours'
      GROUP BY 1
      ORDER BY 1 ASC`,
  );

  if (rows.length === 0) return [];

  const counts = rows.map((r) => Number(r.count));
  const level = Math.round(exponentialSmoothing(counts, 0.35));
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
  const variance = counts.reduce((s, c) => s + (c - mean) ** 2, 0) / counts.length;
  const band = Math.max(1, Math.round(Math.sqrt(variance) * 1.96));

  const predictions: PredictionItem[] = [];
  for (let h = 1; h <= 6; h++) {
    predictions.push({
      type: "traffic",
      target: "gate",
      predicted_value: level,
      confidence_interval_low: Math.max(0, level - band),
      confidence_interval_high: level + band,
      timestamp: new Date(now.getTime() + h * 3600 * 1000).toISOString(),
      model_version: modelVersion,
    });
  }

  const columnsPerRow = 7;
  const placeholders = predictions
    .map((_, i) => {
      const base = i * columnsPerRow;
      return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7})`;
    })
    .join(", ");
  const params = predictions.flatMap((p) => [
    p.type,
    p.target,
    p.predicted_value,
    p.confidence_interval_low,
    p.confidence_interval_high,
    p.timestamp,
    p.model_version,
  ]);

  await query(
    `INSERT INTO predictions
       (type, target, predicted_value, confidence_interval_low, confidence_interval_high, timestamp, model_version)
     VALUES ${placeholders}`,
    params,
  );

  return predictions;
}
