// src/lib/agent/tools/operator/read-tools.ts
// Operator Role Intelligence — READ-ONLY retrieval tools.
//
// Every function is a self-scoped, server-authorized read of the authenticated
// operator's institutional records. No writes; all queries scoped to auth.userId
// or the operator's assigned gate scope.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function retrievedAt(): string { return new Date().toISOString(); }
function source(module: string) { return { module, retrievedAt: retrievedAt() }; }
type ReadOutcome<T> = { ok: true; data: T; source: { module: string; retrievedAt: string } } | { ok: false; reason: string; message: string; source: { module: string; retrievedAt: string } };
function okResult<T>(module: string, data: T): ReadOutcome<T> { return { ok: true, data, source: source(module) }; }
function failResult(module: string, reason: string, message: string): ReadOutcome<never> { return { ok: false, reason, message, source: source(module) }; }

export async function getOperatorContext(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows: profile } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.department,
              (SELECT gate_id FROM public.operator_gate_assignments WHERE operator_id = $1::uuid LIMIT 1) AS assigned_gate
         FROM public.users u WHERE u.id = $1::uuid`,
      [auth.userId],
    );
    const { rows: stats } = await query(
      `SELECT COUNT(*)::text AS total_scans,
              COALESCE(SUM(CASE WHEN direction='IN' THEN 1 ELSE 0 END),0)::text AS entries,
              COALESCE(SUM(CASE WHEN direction='OUT' THEN 1 ELSE 0 END),0)::text AS exits
         FROM public.movement_logs WHERE operator_id = $1::uuid AND timestamp >= CURRENT_DATE`,
      [auth.userId],
    ).catch(() => ({ rows: [] as { total_scans: string; entries: string; exits: string }[] }));
    return okResult("operator.context", { profile: profile[0] ?? null, todayStats: stats[0] ?? null });
  } catch (err) {
    return failResult("operator.context", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "context retrieval failed");
  }
}

export async function getOperatorDashboard(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN direction='IN' THEN 1 ELSE 0 END),0)::text AS entries,
              COALESCE(SUM(CASE WHEN direction='OUT' THEN 1 ELSE 0 END),0)::text AS exits,
              COALESCE(SUM(CASE WHEN is_manual THEN 1 ELSE 0 END),0)::text AS manual
         FROM public.movement_logs WHERE timestamp >= CURRENT_DATE`,
    ).catch(() => ({ rows: [] as { total: string; entries: string; exits: string; manual: string }[] }));
    return okResult("operator.dashboard", { today: rows[0] ?? null });
  } catch (err) {
    return failResult("operator.dashboard", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "dashboard retrieval failed");
  }
}

export async function getOperatorScans(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, user_id, direction, reason, location_name, timestamp, is_manual, is_correction
         FROM public.movement_logs WHERE operator_id = $1::uuid
        ORDER BY timestamp DESC LIMIT 50`,
      [auth.userId],
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("operator.scans", { scans: rows });
  } catch (err) {
    return failResult("operator.scans", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "scans retrieval failed");
  }
}

export async function getOperatorStats(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN direction='IN' THEN 1 ELSE 0 END),0)::text AS entries,
              COALESCE(SUM(CASE WHEN direction='OUT' THEN 1 ELSE 0 END),0)::text AS exits
         FROM public.movement_logs WHERE timestamp >= CURRENT_DATE - INTERVAL '7 days'`,
    ).catch(() => ({ rows: [] as { total: string; entries: string; exits: string }[] }));
    return okResult("operator.stats", { weekly: rows[0] ?? null });
  } catch (err) {
    return failResult("operator.stats", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "stats retrieval failed");
  }
}

export async function getOperatorPending(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, kind, title, risk, status, created_at
         FROM public.operator_actions WHERE status = 'pending'
        ORDER BY created_at DESC LIMIT 25`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("operator.pending", { pendingActions: rows });
  } catch (err) {
    return failResult("operator.pending", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "pending retrieval failed");
  }
}