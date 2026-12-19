import { query } from "@/lib/postgres";

/**
 * Real gate-traffic source: `location_exceptions` (event_type × location_id × created_at).
 * This is the production replacement for `sampleTrafficDataset()` — it returns
 * actual recorded gate events, not synthetic data.
 */

export interface TrafficEventRow {
  event_type: string;
  location_id: string;
  severity: string;
  created_at: string;
}

/** Daily event counts for the trailing `days` (inclusive), ordered oldest→newest. */
export async function countEventsByDay(days = 14): Promise<{ day: string; total: number }[]> {
  const { rows } = await query<{ day: string; total: number }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
            COUNT(*)::int AS total
     FROM location_exceptions
     WHERE created_at >= now() - make_interval(days => $1)
     GROUP BY to_char(date_trunc('day', created_at), 'YYYY-MM-DD')
     ORDER BY day ASC`,
    [days],
  );
  // Fill any missing day with 0 so the chart series is continuous.
  const map = new Map(rows.map((r) => [r.day, r.total]));
  const out: { day: string; total: number }[] = [];
  const d = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(d);
    dt.setDate(d.getDate() - i);
    const key = dt.toISOString().slice(0, 10);
    out.push({ day: key, total: map.get(key) ?? 0 });
  }
  return out;
}

/** High/critical gate exceptions since `days` — these are the real "anomalies". */
export async function findAnomalies(days = 14): Promise<TrafficEventRow[]> {
  const { rows } = await query<TrafficEventRow>(
    `SELECT event_type, location_id, severity, created_at
     FROM location_exceptions
     WHERE created_at >= now() - make_interval(days => $1)
       AND severity IN ('high', 'critical')
     ORDER BY created_at DESC
     LIMIT 100`,
    [days],
  );
  return rows;
}
