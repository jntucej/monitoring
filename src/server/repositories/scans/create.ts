import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

export interface CreateScanInput {
  scanId: string;
  userId: string;
  direction: "IN" | "OUT";
  reason: string | null;
  gateId: string;
  locationName: string;
  operatorId: string;
  operatorName: string;
  timestamp: string;
  isManual: boolean;
  dupWindowMinutes?: number;
}

export interface CreateScanResult {
  log: Record<string, unknown> | null;
  isDuplicate: boolean;
}

export async function createScan(input: CreateScanInput, client?: PoolClient): Promise<CreateScanResult> {
  // The Postgres process_location_scan is SECURITY DEFINER and re-derives the
  // caller from the app.current_user_id GUC; it must equal operator_id.
  // When called inside withSameDirectionGuard's transaction, the RPC MUST
  // run on that same client: the guard holds FOR UPDATE on the occupancy
  // row, and the RPC's occupancy trigger waits on that lock. Running the
  // RPC on a second pool connection deadlocked until
  // idle_in_transaction_session_timeout (10s) killed the guard tx — the
  // movement row committed via the other connection but consumption/audit
  // after the guard never ran. Same client = same tx = lock already held.
  const run = client
    ? (sql: string, params: unknown[]) => client.query(sql, params as never[])
    : (sql: string, params: unknown[]) => query(sql, params, { currentUserId: input.operatorId });
  const { rows } = await run(
    `SELECT inserted_log, is_duplicate
       FROM process_location_scan($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      input.scanId,
      input.userId,
      input.direction,
      input.reason,
      input.gateId,
      input.locationName,
      input.operatorId,
      input.operatorName,
      input.timestamp,
      input.isManual,
      input.dupWindowMinutes ?? 5,
    ],
  ) as { rows: Array<{ inserted_log: Record<string, unknown>; is_duplicate: boolean }> };
  const row = rows[0];
  return {
    log: row?.inserted_log ?? null,
    isDuplicate: row?.is_duplicate ?? false,
  };
}
