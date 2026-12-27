// src/lib/agent/tools/sysadmin/read-tools.ts
// Sysadmin Role Intelligence — READ-ONLY retrieval tools.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function retrievedAt(): string { return new Date().toISOString(); }
function source(module: string) { return { module, retrievedAt: retrievedAt() }; }
type ReadOutcome<T> = { ok: true; data: T; source: { module: string; retrievedAt: string } } | { ok: false; reason: string; message: string; source: { module: string; retrievedAt: string } };
function okResult<T>(module: string, data: T): ReadOutcome<T> { return { ok: true, data, source: source(module) }; }
function failResult(module: string, reason: string, message: string): ReadOutcome<never> { return { ok: false, reason, message, source: source(module) }; }

export async function getSysadminContext(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows: profile } = await query(
      `SELECT u.id, u.full_name, u.email, u.role FROM public.users u WHERE u.id = $1::uuid`,
      [auth.userId],
    );
    return okResult("sysadmin.context", { profile: profile[0] ?? null });
  } catch (err) {
    return failResult("sysadmin.context", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "context retrieval failed");
  }
}

export async function getSysadminDashboard(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows: users } = await query(
      `SELECT COUNT(*)::text AS total_users, COUNT(DISTINCT role)::text AS distinct_roles FROM public.users`,
    ).catch(() => ({ rows: [] as { total_users: string; distinct_roles: string }[] }));
    const { rows: pending } = await query(
      `SELECT COUNT(*)::text AS pending_actions FROM public.operator_actions WHERE status = 'pending'`,
    ).catch(() => ({ rows: [] as { pending_actions: string }[] }));
    return okResult("sysadmin.dashboard", { users: users[0] ?? null, pending: pending[0] ?? null });
  } catch (err) {
    return failResult("sysadmin.dashboard", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "dashboard retrieval failed");
  }
}

export async function getSysadminPending(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, kind, title, risk, status, created_at, approver_role FROM public.operator_actions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("sysadmin.pending", { pendingActions: rows });
  } catch (err) {
    return failResult("sysadmin.pending", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "pending retrieval failed");
  }
}

export async function getSysadminAudit(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, action, actor_id, created_at, details FROM public.audit_logs ORDER BY created_at DESC LIMIT 50`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("sysadmin.audit", { auditEntries: rows });
  } catch (err) {
    return failResult("sysadmin.audit", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "audit retrieval failed");
  }
}