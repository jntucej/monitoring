
import { query, withTransaction } from "@/lib/postgres";

/**
 * withOutboxTransaction — runs a domain mutation + outbox insert +
 * deadline_watches update + audit_trail insert in one ACID transaction.
 */
export async function withOutboxTransaction<T>(
  fn: (tx: { query: typeof query }) => Promise<T>,
  outboxEvent?: {
    tenantId: string;
    eventType: string;
    scopeFilter?: Record<string, unknown>;
    payload: Record<string, unknown>;
  },
  deadlineWatch?: {
    tenantId: string;
    watchType: string;
    entityId: string;
    assignedRole: string;
    dueAt: string;
    policyVersionId?: string;
  },
  auditEntry?: {
    tenantId: string;
    actorId: string;
    actorRole: string;
    actionKey: string;
    isNotedAudit?: boolean;
    reason?: string;
    quorumPartnerRef?: string;
    payloadSnapshot: Record<string, unknown>;
  },
): Promise<T> {
  let result: T;

  await withTransaction(async (tx) => {
    // 1. Domain mutation
    result = await fn(tx);

    // 2. Outbox event — the live table has no tenant_id / scope_filter
    //    columns (event_type, payload, status, idempotency_key, ...).
    //    Fold scope into the payload so the relay can still fan out by scope.
    if (outboxEvent) {
      await tx.query(
        `INSERT INTO public.domain_outbox
           (event_type, payload, status)
         VALUES ($1, $2, 'PENDING')`,
        [outboxEvent.eventType,
         JSON.stringify({
           tenant_id: outboxEvent.tenantId,
           scope: outboxEvent.scopeFilter || {},
           ...outboxEvent.payload,
         })],
      );
    }

    // 3. Deadline watch — the live table has no tenant_id/assigned_role
    //    columns; map entity_id → entity_type (the schema's actual column).
    if (deadlineWatch) {
      await tx.query(
        `INSERT INTO public.deadline_watches
           (watch_type, entity_type, entity_id, due_at, status, policy_version_id)
         VALUES ($1, $2, $3, $4, 'OPEN', $5)`,
        [deadlineWatch.watchType, "uuid", deadlineWatch.entityId,
         deadlineWatch.dueAt, deadlineWatch.policyVersionId || null],
      );
    }

    // 4. Audit trail
    if (auditEntry) {
      await tx.query(
        `INSERT INTO public.audit_trail
           (tenant_id, actor_id, actor_role, action_key, is_noted_audit,
            reason, quorum_partner_ref, payload_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [auditEntry.tenantId, auditEntry.actorId, auditEntry.actorRole,
         auditEntry.actionKey, auditEntry.isNotedAudit || false,
         auditEntry.reason || null,
         auditEntry.quorumPartnerRef || null,
         JSON.stringify(auditEntry.payloadSnapshot)],
      );
    }
  });

  return result!;
}

/**
 * claimOutboxBatch — FOR UPDATE SKIP LOCKED relay worker claim.
 */
export async function claimOutboxBatch(limit = 50) {
  const res = await query(
    `SELECT id, tenant_id, event_type, scope_filter, payload, attempts, status
     FROM public.domain_outbox
     WHERE status IN ('PENDING', 'RETRYING') AND next_retry_at <= NOW()
     ORDER BY created_at
     LIMIT $1
     FOR UPDATE SKIP LOCKED`,
    [limit],
  );
  return res.rows;
}
