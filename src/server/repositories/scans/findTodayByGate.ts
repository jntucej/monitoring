import { query } from "@/lib/postgres";

export interface MovementRow {
  id: string;
  user_id: string;
  direction: "IN" | "OUT";
  reason: string | null;
  location_id: string | null;
  location_name: string;
  timestamp: string;
}

export async function findTodayByGate(gateId?: string): Promise<MovementRow[]> {
  const sql = gateId
    ? `SELECT id, user_id, direction, reason, location_id, location_name, timestamp
       FROM movement_logs
       WHERE (timestamp AT TIME ZONE 'Asia/Kolkata')::date =
             (now() AT TIME ZONE 'Asia/Kolkata')::date
         AND location_id = $1
       ORDER BY timestamp ASC
       LIMIT 2000`
    : `SELECT id, user_id, direction, reason, location_id, location_name, timestamp
       FROM movement_logs
       WHERE (timestamp AT TIME ZONE 'Asia/Kolkata')::date =
             (now() AT TIME ZONE 'Asia/Kolkata')::date
       ORDER BY timestamp ASC
       LIMIT 2000`;

  const params = gateId ? [gateId] : [];
  const { rows } = await query<MovementRow>(sql, params);
  return rows;
}
