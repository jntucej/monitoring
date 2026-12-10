import { query } from "@/lib/postgres";

/**
 * Real sustainability source: `sustainability_metrics` (paperless passes +
 * carbon saved per day).
 *
 * This is the production replacement for `sampleSustainabilityDataset()`.
 * Rows flagged `is_synthetic` are seed/demo rows and are excluded — only
 * genuine measured metrics count. Returns actual recorded values, not
 * synthetic data.
 */

export interface SustainabilityMetricRow {
  metric_date: string;
  paperless_passes_count: number;
  carbon_saved_kg: number;
}

/** Daily sustainability metrics for the trailing `days` (inclusive), ordered
 *  oldest→newest. Only non-synthetic rows. */
export async function findMetricsByDay(
  days = 14,
): Promise<{ day: string; paperlessPasses: number; carbonSaved: number }[]> {
  const { rows } = await query<{ day: string; paperless_passes_count: number; carbon_saved_kg: number }>(
    `SELECT metric_date::text AS day,
            paperless_passes_count,
            carbon_saved_kg
     FROM sustainability_metrics
     WHERE metric_date >= (now() - make_interval(days => $1))::date
       AND is_synthetic = false
     ORDER BY metric_date ASC`,
    [days],
  );
  const map = new Map(
    rows.map((r) => [r.day, { paperlessPasses: r.paperless_passes_count, carbonSaved: Number(r.carbon_saved_kg) }]),
  );
  const out: { day: string; paperlessPasses: number; carbonSaved: number }[] = [];
  const d = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(d);
    dt.setDate(d.getDate() - i);
    const key = dt.toISOString().slice(0, 10);
    out.push({ day: key, ...(map.get(key) ?? { paperlessPasses: 0, carbonSaved: 0 }) });
  }
  return out;
}

/** Worst-performing days (lowest carbon saved) — real outlier signals. */
export async function findOutliers(days = 14): Promise<SustainabilityMetricRow[]> {
  const { rows } = await query<SustainabilityMetricRow>(
    `SELECT metric_date::text AS metric_date,
            paperless_passes_count,
            carbon_saved_kg
     FROM sustainability_metrics
     WHERE metric_date >= (now() - make_interval(days => $1))::date
       AND is_synthetic = false
     ORDER BY carbon_saved_kg ASC
     LIMIT 100`,
    [days],
  );
  return rows;
}
