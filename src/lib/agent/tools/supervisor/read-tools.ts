// src/lib/agent/tools/supervisor/read-tools.ts
// Supervisor Role Intelligence — READ-ONLY retrieval tools.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function retrievedAt(): string { return new Date().toISOString(); }
function source(module: string) { return { module, retrievedAt: retrievedAt() }; }
type ReadOutcome<T> = { ok: true; data: T; source: { module: string; retrievedAt: string } } | { ok: false; reason: string; message: string; source: { module: string; retrievedAt: string } };
function okResult<T>(module: string, data: T): ReadOutcome<T> { return { ok: true, data, source: source(module) }; }
function failResult(module: string, reason: string, message: string): ReadOutcome<never> { return { ok: false, reason, message, source: source(module) }; }

export async function getSupervisorContext(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows: profile } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.department FROM public.users u WHERE u.id = $1::uuid`,
      [auth.userId],
    );
    return okResult("supervisor.context", { profile: profile[0] ?? null });
  } catch (err) {
    return failResult("supervisor.context", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "context retrieval failed");
  }
}

export async function getSupervisorDashboard(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::text AS total_guards,
              (SELECT COUNT(*) FROM public.security_guard_locations WHERE updated_at >= NOW() - INTERVAL '1 hour')::text AS active_guards
         FROM public.users WHERE role IN ('operator','caretaker','worker')`,
    ).catch(() => ({ rows: [] as { total_guards: string; active_guards: string }[] }));
    return okResult("supervisor.dashboard", { guards: rows[0] ?? null });
  } catch (err) {
    return failResult("supervisor.dashboard", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "dashboard retrieval failed");
  }
}

export async function getSupervisorPending(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, kind, title, risk, status, created_at FROM public.operator_actions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 25`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("supervisor.pending", { pendingActions: rows });
  } catch (err) {
    return failResult("supervisor.pending", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "pending retrieval failed");
  }
}

export async function getSupervisorEscalations(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, kind, title, risk, status, created_at FROM public.operator_actions WHERE status IN ('pending','escalated') AND risk = 'high' ORDER BY created_at DESC LIMIT 25`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("supervisor.escalations", { escalations: rows });
  } catch (err) {
    return failResult("supervisor.escalations", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "escalations retrieval failed");
  }
}

export async function getSupervisorTeam(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, full_name, email, role, department FROM public.users WHERE role IN ('operator','caretaker','worker','guard') ORDER BY full_name LIMIT 50`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("supervisor.team", { team: rows });
  } catch (err) {
    return failResult("supervisor.team", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "team retrieval failed");
  }
}