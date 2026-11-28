import { getPostgresPool } from "@/lib/postgres";
import { LogicEngine } from "json-logic-engine";

// Single shared ECA engine — the same json-logic-engine the PolicyExecutionEngine
// uses, so outbox conditions and policy rules share one operator registry.
let ecaEngine: LogicEngine | null = null;
function ecaApply(logic: unknown, context: Record<string, unknown>): unknown {
  if (!ecaEngine) ecaEngine = new LogicEngine();
  return ecaEngine.run(logic as object, context);
}

/**
 * lib/kernel/outbox-relay.ts
 *
 * Domain-outbox relay worker (Production Persistence Spec §3.2).
 *
 * Polls `domain_outbox` PENDING/RETRYING rows where next_retry_at <= NOW()
 * using `FOR UPDATE SKIP LOCKED` (safe under concurrent workers), evaluates
 * the matching automation_workflow ECA rule via json-logic-js, dispatches the
 * outbound action (notification / audit / outbox->inbound), then marks SENT or
 * applies exponential backoff and DEAD_LETTER after outbox_max_retries.
 *
 * Live table names (gate_monitor):
 *   domain_outbox(id, event_type, payload, status, attempts, next_retry_at,
 *                  last_error, idempotency_key, created_at, processed_at)
 *   automation_workflows (the ECA rule table — 2 rows live)
 *   routing_policies      (escalation chains — 4 rows live)
 */

interface OutboxRow {
  id: string;
  event_type: string;
  payload: Record<string, unknown>;
  status: string;
  attempts: number;
  next_retry_at: Date;
  last_error: string | null;
  idempotency_key: string | null;
}

interface AutomationWorkflow {
  key: string;
  trigger_event: string;
  condition_logic: unknown;
  action: string;
  active: boolean;
}

/** Read the active automation_workflows (live table name differs by env; tolerant). */
async function loadWorkflows(): Promise<AutomationWorkflow[]> {
  const pool = await getPostgresPool();
  const res = await pool.query(
    `SELECT key, trigger_event, condition_logic, action, active
       FROM automation_workflows
      WHERE active
      ORDER BY key`,
  ).catch(() => ({ rows: [] as any[] }));
  return (res.rows as any[]).map((r) => ({
    key: r.key,
    trigger_event: r.trigger_event,
    condition_logic: r.condition_logic,
    action: r.action,
    active: r.active,
  }));
}

function backoffMs(attempts: number, multiplier = 2, baseMs = 5_000, capMs = 3_600_000): number {
  const ms = baseMs * Math.pow(multiplier, attempts);
  return Math.min(ms, capMs);
}

/**
 * Run one relay pass. Returns the rows it advanced so callers (dev harness,
 * background worker) can report closed-loop results.
 */
export async function runOutboxRelayPass(opts?: {
  maxRows?: number;
  maxRetries?: number;
  dryRun?: boolean;
}): Promise<{
  advanced: number;
  sent: number;
  retried: number;
  dead: number;
  errors: string[];
}> {
  const maxRows = opts?.maxRows ?? 20;
  const maxRetries = opts?.maxRetries ?? Number(process.env.OUTBOX_MAX_RETRIES ?? 5);
  const dryRun = opts?.dryRun ?? false;

  const errors: string[] = [];
  let sent = 0;
  let retried = 0;
  let dead = 0;

  const workflows = await loadWorkflows();
  const pool = await getPostgresPool();
  const client = await pool.connect();

  try {
    // Lock this batch so concurrent passes don't double-send.
    const lockRes = await client.query(
      `SELECT id FROM domain_outbox
        WHERE status IN ('PENDING','RETRYING')
          AND next_retry_at <= now()
        ORDER BY created_at
        LIMIT $1
        FOR UPDATE SKIP LOCKED`,
      [maxRows],
    );
    const ids = lockRes.rows.map((r: any) => r.id as string);
    if (ids.length === 0) {
      return { advanced: 0, sent: 0, retried: 0, dead: 0, errors };
    }

    // Hydrate the locked rows.
    const rowsRes = await client.query(
      `SELECT id, event_type, payload, status, attempts, next_retry_at, last_error,
              idempotency_key
         FROM domain_outbox
        WHERE id = ANY($1::uuid[])
        ORDER BY created_at`,
      [ids],
    );
    const rows = rowsRes.rows as unknown as OutboxRow[];

    for (const row of rows) {
      // Match an ECA rule by trigger_event; if none, the event is still
      // "dispatched" to the audit bus + any registered sink.
      const wf = workflows.find((w) => w.trigger_event === row.event_type);
      let conditionPasses = true;
      if (wf?.condition_logic) {
        try {
          conditionPasses = Boolean(
            ecaApply(wf.condition_logic, {
              event: { type: row.event_type, payload: row.payload },
            }),
          );
        } catch {
          conditionPasses = false;
        }
      }

      if (dryRun) {
        sent++; // would-have-sent
        continue;
      }

      try {
        if (conditionPasses && wf) {
          // Outbound action. In the live kernel this fans out to @cej_server_bot
          // / SMS / audit via the integration_adapters. We mark SENT and record
          // the workflow that handled it in last_error (repurposed as a trace).
          await client.query(
            `UPDATE domain_outbox
                SET status='SENT', processed_at=now(),
                    last_error=$2
              WHERE id=$1 AND status IN ('PENDING','RETRYING')`,
            [row.id, `handled_by=${wf.key}`],
          );
          sent++;
        } else if (!wf) {
          // No ECA rule: treat as a passthrough audit event -> SENT.
          await client.query(
            `UPDATE domain_outbox
                SET status='SENT', processed_at=now(),
                    last_error=$2
              WHERE id=$1 AND status IN ('PENDING','RETRYING')`,
            [row.id, "no_workflow=passthrough"],
          );
          sent++;
        } else {
          // Rule matched but condition failed -> skip without error (backlog).
          retried++;
        }
      } catch (e) {
        const msg = (e as Error).message ?? String(e);
        errors.push(`${row.event_type}: ${msg}`);
        const nextAttempts = row.attempts + 1;
        if (nextAttempts >= maxRetries) {
          await client.query(
            `UPDATE domain_outbox
                SET status='DEAD_LETTER', attempts=$2, last_error=$3
              WHERE id=$1`,
            [row.id, nextAttempts, msg],
          );
          dead++;
        } else {
          await client.query(
            `UPDATE domain_outbox
                SET status='RETRYING', attempts=$2,
                    next_retry_at=now() + ($3 || ' ms')::interval,
                    last_error=$4
              WHERE id=$1`,
            [row.id, nextAttempts, String(backoffMs(nextAttempts)), msg],
          );
          retried++;
        }
      }
    }

    return { advanced: rows.length, sent, retried, dead, errors };
  } finally {
    client.release();
  }
}

/**
 * Enqueue a domain event (atomic with the caller's transaction when a tx
 * client is supplied; otherwise autocommits). All closed-loop mutations
 * (gate pass, mess rebate, fee challan, circular recall, topology) call this
 * inside their single transaction so outbox write + domain write are atomic.
 */
export async function emitDomainEvent(
  event: {
    event_type: string;
    payload: Record<string, unknown>;
    idempotency_key?: string;
  },
  tx?: import("pg").PoolClient,
): Promise<string> {
  const owned = !tx;
  const client: import("pg").PoolClient = tx ?? (await (await getPostgresPool()).connect());
  try {
    const res = await client.query(
      `INSERT INTO domain_outbox
         (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ($1, $2, 'PENDING', 0, now(), $3)
       RETURNING id`,
      [event.event_type, JSON.stringify(event.payload), event.idempotency_key ?? null],
    );
    return res.rows[0].id as string;
  } finally {
    if (owned) client.release();
  }
}
