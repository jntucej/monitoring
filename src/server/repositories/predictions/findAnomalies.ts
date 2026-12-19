import { query } from "@/lib/postgres";

export interface AnomalyCandidate {
  metric: string;
  actual: number;
  expected: number;
  stdDev: number;
}

interface DailyAnomalyRow {
  day: string;
  actual: number;
  expected: number;
  std_dev: number;
}

/**
 * Real anomaly candidates derived from completed days of `movement_logs`.
 * A day is flagged when its scan total deviates by at least 2 standard
 * deviations from the trailing 14-day baseline. Returns [] when there is not
 * enough real history — never hardcoded sample metrics.
 */
export async function findAnomalyCandidates(): Promise<AnomalyCandidate[]> {
  const { rows } = await query<DailyAnomalyRow>(
    `WITH daily AS (
       SELECT date_trunc('day', timestamp)::date AS day, COUNT(*)::int AS total
       FROM movement_logs
       WHERE timestamp >= date_trunc('day', now()) - interval '15 days'
         AND timestamp < date_trunc('day', now())
       GROUP BY 1
     ),
     stats AS (
       SELECT AVG(total)::float8 AS mean, STDDEV_SAMP(total)::float8 AS sd
       FROM daily
     )
     SELECT to_char(day, 'YYYY-MM-DD') AS day,
            total AS actual,
            ROUND(mean::numeric, 1)::float8 AS expected,
            ROUND(sd::numeric, 2)::float8 AS std_dev
     FROM daily, stats
     WHERE sd > 0
       AND ABS(total - mean) / NULLIF(sd, 0) >= 2.0
     ORDER BY ABS(total - mean) / NULLIF(sd, 0) DESC
     LIMIT 5`,
  );

  return rows.map((r) => ({
    metric: `Daily gate scans (${r.day})`,
    actual: Number(r.actual),
    expected: Number(r.expected),
    stdDev: Number(r.std_dev),
  }));
}
