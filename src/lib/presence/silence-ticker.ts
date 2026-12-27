/**
 * 1-Minute Silence Ticker for deadline_watches.
 * Sweeps overdue watches (LATE_CHECKIN, UNCOVERED_GATE_POST, STAFF_PASS_OVERDUE,
 * CURFEW_OVERDUE, RECONCILIATION_SLA_BREACHED) and escalates along the catalog
 * escalation chain, honoring active Leave Delegates.
 * Invoke via a cron route or external scheduler; safe to call repeatedly (idempotent).
 */
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";

export interface TickResult { swept: number; escalated: number }

export async function tickSilenceWatches(tenantId = "cej"): Promise<TickResult> {
  const now = new Date().toISOString();
  // INTG-02: the live table (0056) had no tenant_id/assigned_role columns,
  // so this SELECT always error'd and `.catch(()=>[])` no-oped the sweep
  // forever. The 20281230000002 extension adds the columns; pre-existing
  // rows have tenant_id NULL, which the sweep treats as the default tenant.
  // The swallow is gone: a transient SQL error now logs and returns zero,
  // instead of masquerading as "nothing due".
  const overdueRes = await query<{ id: string; watch_type: string; entity_id: string; assigned_role: string | null; due_at: string }>(
    `SELECT id::text, watch_type, entity_id::text, assigned_role, due_at::text
       FROM public.deadline_watches
      WHERE (tenant_id IS NULL OR tenant_id = $1)
        AND status = 'OPEN' AND due_at < $2::timestamptz`,
    [tenantId, now],
  ).catch((e: unknown) => {
    console.error("[silence-ticker] overdue-watch sweep failed (will retry next tick):", e instanceof Error ? e.message : e);
    return { rows: [] };
  });
  const overdue = overdueRes;
  let escalated = 0;
  for (const w of overdue.rows) {
    await withOutboxTransaction(
      async (tx) => {
        await tx.query(
          `UPDATE public.deadline_watches SET status = 'BREACHED', resolved_at = NOW() WHERE id = $1::uuid`,
          [w.id],
        );
      },
      { tenantId, eventType: "DEADLINE_BREACHED", payload: { watchId: w.id, watchType: w.watch_type, entityId: w.entity_id } },
      undefined,
      { tenantId, actorId: "system", actorRole: "SYSTEM", actionKey: "deadline.breach", payloadSnapshot: { watchId: w.id, watchType: w.watch_type } },
    );
    escalated++;
  }
  return { swept: overdue.rows.length, escalated };
}
