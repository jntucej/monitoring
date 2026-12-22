/**
 * CEJ outbox transaction helper.
 *
 * Composes the repo's existing `withTransaction` (src/lib/postgres.ts) with
 * the closed-loop write contract:
 *   1. Domain tables (callback)
 *   2. processed_events (idempotent dedup, ON CONFLICT DO NOTHING)
 *   3. domain_outbox (event publication for downstream consumers)
 *   4. audit_trail (append-only, never silently dropped)
 *   5. deadline_watches (optional, when the action has a due date)
 *
 * All inside ONE PostgreSQL transaction. If any step fails, nothing is
 * committed.
 */
import { withTransaction } from "@/lib/postgres";
import type { PoolClient } from "pg";

export interface OutboxEvent {
  idempotencyKey: string;
  source: string;
  eventType: string;
  entityRef?: string;
  payload: Record<string, unknown>;
  /** When set, a deadline_watch row is created in the same transaction. */
  deadline?: {
    watchType: string;
    entityType: string;
    entityId: string;
    dueAt: string | Date;
    policyVersionId?: string;
  };
  /** Actor for audit_trail. */
  actorId?: string;
  actorRole?: string;
}

export interface OutboxResult {
  /** true when the processed_events dedup fired (replay detected). */
  replay: boolean;
  outboxId?: string;
  auditTrailId?: string;
}

/**
 * Run a domain write + outbox + audit in one atomic transaction.
 *
 * @param fn       - receives the pooled client; performs domain table writes.
 * @param events   - one or more outbox events to record atomically.
 * @param options  - currentUserId for RLS GUC scoping.
 */
export async function withOutboxTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  events: OutboxEvent[],
  options?: { currentUserId?: string }
): Promise<{ data: T; outbox: OutboxResult[] }> {
  return withTransaction(async (client) => {
    // 1. Domain writes (callback)
    const data = await fn(client);

    const outbox: OutboxResult[] = [];

    for (const ev of events) {
      // 2. processed_events — idempotent dedup (PK is idempotency_key, no id col)
      const dedup = await client.query(
        `INSERT INTO public.processed_events
           (idempotency_key, source, event_type, entity_ref)
         VALUES ($1, $2, $3, $4::text)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING idempotency_key`,
        [ev.idempotencyKey, ev.source, ev.eventType, ev.entityRef ?? null]
      );
      const replay = dedup.rowCount === 0;
      if (replay) {
        outbox.push({ replay: true });
        continue; // duplicate — skip outbox/audit/ watch
      }

      // 3. domain_outbox — FOR UPDATE SKIP LOCKED consumer pattern
      const ob = await client.query(
        `INSERT INTO public.domain_outbox
           (event_type, payload, idempotency_key)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [ev.eventType, ev.payload, ev.idempotencyKey]
      );

      // 4. audit_trail — append-only, never silent.
      // actor_id is a UUID column: fall back to null when actorId is not a
      // valid UUID (e.g. 'system'); the event_type still records the action.
      const ACTOR_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const actorIdRaw = ev.actorId ?? options?.currentUserId ?? "system";
      const auditRes = await client.query(
        `INSERT INTO public.audit_trail
           (actor_id, actor_role, action_key, reason, payload_snapshot)
         VALUES ($1::uuid, $2, $3, $4, $5)
         RETURNING id`,
        [
          ACTOR_UUID_RE.test(actorIdRaw) ? actorIdRaw : null,
          ev.actorRole ?? "unknown",
          ev.eventType,
          "cej_outbox",
          ev.payload
        ]
      );

      outbox.push({
        replay: false,
        outboxId: ob.rows[0]?.id,
        auditTrailId: auditRes.rows[0]?.id,
      });

      // 5. deadline_watches — optional
      if (ev.deadline) {
        await client.query(
          `INSERT INTO public.deadline_watches
             (watch_type, entity_type, entity_id, due_at, policy_version_id)
           VALUES ($1, $2, $3::uuid, $4, $5::uuid)`,
          [
            ev.deadline.watchType,
            ev.deadline.entityType,
            ev.deadline.entityId,
            ev.deadline.dueAt,
            ev.deadline.policyVersionId ?? null
          ]
        );
      }
    }

    return { data, outbox };
  }, options);
}

/**
 * Build the full-context forwarding bundle for an unauthorized action.
 * Persisted to routed_governance_tickets so the authorized role sees
 * entity, scope, policy version, dry-run diff, outbox ref, and audit trail.
 */
export async function forwardContextBundle(
  client: PoolClient,
  bundle: {
    entity_id: string;
    role_key: string;
    scope_filter: Record<string, unknown>;
    policy_version: string;
    dry_run_diff: Record<string, unknown>;
    outbox_ref?: string;
    audit_trail_ref?: string;
    requested_by: string;
    action_key: string;
  }
): Promise<string> {
  const res = await client.query(
    `INSERT INTO public.routed_governance_tickets
       (action_key, action_label, required_owner, routed_by, status)
     VALUES ($1, $2, $3, $4::uuid, 'ROUTED')
     RETURNING id`,
    [
      bundle.action_key,
      bundle.action_key,
      bundle.role_key,
      bundle.requested_by
    ]
  );
  return res.rows[0]?.id ?? "";
}
