// src/lib/agent/tools/addl_controller_automation/read-tools.ts
// UaddlUcontrollerUautomation Role Intelligence — READ-ONLY retrieval tools.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function retrievedAt(): string { return new Date().toISOString(); }
function source(module: string) { return { module, retrievedAt: retrievedAt() }; }
type ReadOutcome<T> = { ok: true; data: T; source: { module: string; retrievedAt: string } } | { ok: false; reason: string; message: string; source: { module: string; retrievedAt: string } };
function okResult<T>(module: string, data: T): ReadOutcome<T> { return { ok: true, data, source: source(module) }; }
function failResult(module: string, reason: string, message: string): ReadOutcome<never> { return { ok: false, reason, message, source: source(module) }; }

export async function getUaddlUcontrollerUautomationContext(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows: profile } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.department FROM public.users u WHERE u.id = $1::uuid`,
      [auth.userId],
    );
    return okResult("addl_controller_automation.context", { profile: profile[0] ?? null });
  } catch (err) {
    return failResult("addl_controller_automation.context", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "context retrieval failed");
  }
}

export async function getUaddlUcontrollerUautomationDashboard(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::text AS total_users FROM public.users WHERE role = $1`,
      [auth.role],
    ).catch(() => ({ rows: [] as { total_users: string }[] }));
    return okResult("addl_controller_automation.dashboard", { summary: rows[0] ?? null });
  } catch (err) {
    return failResult("addl_controller_automation.dashboard", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "dashboard retrieval failed");
  }
}

export async function getUaddlUcontrollerUautomationPending(auth: AuthContext): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, kind, title, risk, status, created_at FROM public.operator_actions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 25`,
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return okResult("addl_controller_automation.pending", { pendingActions: rows });
  } catch (err) {
    return failResult("addl_controller_automation.pending", "RETRIEVAL_FAILED", err instanceof Error ? err.message : "pending retrieval failed");
  }
}
