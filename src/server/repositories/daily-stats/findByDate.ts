import { query } from "@/lib/postgres";
import type { DailyGateStats } from "@/lib/types";

export async function findByDate(
  date: string,
  gateId?: string,
): Promise<DailyGateStats | null> {
  const cols = `
    date,
    location_id         AS "gateId",
    location_code       AS "locationCode",
    entries,
    exits,
    peak_hour       AS "peakHour",
    peak_count      AS "peakCount",
    on_campus_last  AS "onCampusLast",
    updated_at      AS "updatedAt"
  `;

  const sql = gateId
    ? `SELECT ${cols} FROM daily_stats WHERE date = $1 AND location_id = $2`
    : `SELECT ${cols} FROM daily_stats WHERE date = $1`;

  const params = gateId ? [date, gateId] : [date];
  const { rows } = await query<DailyGateStats>(sql, params);
  return rows[0] ?? null;
}
