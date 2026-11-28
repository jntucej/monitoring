import { getPostgresPool } from "@/lib/postgres";
import { emitDomainEvent } from "@/lib/kernel/outbox-relay";

/**
 * lib/kernel/deadline-ticker.ts
 *
 * 1-minute deadline & calendar sweep (Production Persistence Spec §3.3).
 *
 * Sweeps deadline_watches status='OPEN' AND due_at <= NOW():
 *   - CURFEW / VISITOR / return watches  -> flip BREACHED, emit
 *     CURFEW_OVERDUE / VISITOR_OVERSTAY to the outbox.
 *   - doubt / approval SLA watches       -> increment escalation_step,
 *     advance assigned_role along routing_policies.escalation_chain,
 *     schedule the next SLA watch.
 *
 * Live table names (gate_monitor):
 *   deadline_watches(id, watch_type, entity_type, entity_id, due_at, status,
 *                    escalation_step, policy_version_id, resolved_at, ...)
 *   routing_policies (the escalation-chain source — 4 rows live)
 */

interface WatchRow {
  id: string;
  watch_type: string;
  entity_type: string;
  entity_id: string;
  due_at: Date;
  status: string;
  escalation_step: number;
}

const OVERDUE_TYPES = new Set([
  "CURFEW_RETURN",
  "CURFEW_OVERDUE",
  "VISITOR_OVERSTAY",
  "VISITOR",
  "RETURN",
]);
const SLA_TYPES = new Set(["SLA_ESCALATION", "SLA", "DOUBT_SLA", "APPROVAL_SLA"]);

function eventForWatch(w: WatchRow): string {
  if (OVERDUE_TYPES.has(w.watch_type)) {
    if (w.watch_type.startsWith("VISITOR")) return "VISITOR_OVERSTAY";
    return "CURFEW_OVERDUE";
  }
  return "SLA_ESCALATED";
}

export async function runDeadlineSweepPass(opts?: {
  maxRows?: number;
  dryRun?: boolean;
}): Promise<{
  breached: number;
  escalated: number;
  outboxEmitted: number;
  errors: string[];
}> {
  const maxRows = opts?.maxRows ?? 50;
  const dryRun = opts?.dryRun ?? false;
  const pool = await getPostgresPool();
  const errors: string[] = [];
  let breached = 0;
  let escalated = 0;
  let outboxEmitted = 0;

  const client = await pool.connect();
  try {
    // Pull due, still-open watches (no lock needed for the sweep — the
    // status transition is a guarded UPDATE).
    const res = await client.query(
      `SELECT id, watch_type, entity_type, entity_id, due_at, status, escalation_step
         FROM deadline_watches
        WHERE status = 'OPEN' AND due_at <= now()
        ORDER BY due_at
        LIMIT $1`,
      [maxRows],
    );
    const rows = res.rows as unknown as WatchRow[];

    for (const w of rows) {
      try {
        if (SLA_TYPES.has(w.watch_type)) {
          // Advance the escalation chain from routing_policies (live). The
          // active policy is the latest DRY_RUN_VERIFIED/ACTIVE row; the chain
          // is a JSONB array of role codes advanced by escalation_step.
          const chainRes = await client.query(
            `SELECT escalation_chain FROM routing_policies
              WHERE status IN ('DRY_RUN_VERIFIED','ACTIVE')
              ORDER BY created_at DESC LIMIT 1`,
          ).catch(() => ({ rows: [] as any[] }));
          const chain =
            (chainRes.rows[0]?.escalation_chain as string[] | undefined) ?? [];
          const nextStep = w.escalation_step + 1;
          const nextRole =
            chain[nextStep] ?? (w.entity_type ? `default_admin` : null);
          await client.query(
            `UPDATE deadline_watches
                SET escalation_step = $2,
                    status = 'OPEN',
                    due_at = due_at + interval '15 minutes'
              WHERE id = $1 AND status = 'OPEN'`,
            [w.id, nextStep],
          );
          escalated++;
          if (!dryRun) {
            await emitDomainEvent(
              {
                event_type: eventForWatch(w),
                payload: {
                  watch_id: w.id,
                  watch_type: w.watch_type,
                  entity_id: w.entity_id,
                  escalation_step: nextStep,
                  next_role: nextRole ?? null,
                },
                idempotency_key: `${w.id}:SLA:${nextStep}`,
              },
              client,
            );
            outboxEmitted++;
          }
        } else {
          // Overdue curfew / visitor watch -> BREACH.
          await client.query(
            `UPDATE deadline_watches
                SET status = 'BREACHED', resolved_at = now()
              WHERE id = $1 AND status = 'OPEN'`,
            [w.id],
          );
          breached++;
          if (!dryRun) {
            await emitDomainEvent(
              {
                event_type: eventForWatch(w),
                payload: {
                  watch_id: w.id,
                  watch_type: w.watch_type,
                  entity_id: w.entity_id,
                  breached_at: new Date().toISOString(),
                },
                idempotency_key: `${w.id}:BREACH`,
              },
              client,
            );
            outboxEmitted++;
          }
        }
      } catch (e) {
        errors.push(`${w.watch_type}:${w.id}: ${(e as Error).message}`);
      }
    }

    return { breached, escalated, outboxEmitted, errors };
  } finally {
    client.release();
  }
}
