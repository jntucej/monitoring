// src/server/services/autonomous/master-executor.ts
import { withTransaction } from "@/lib/postgres";
import { createHash } from "crypto";

export interface MasterEventInput {
  tenantId?: string;
  eventType: string;
  deviceId?: string;
  cardUid?: string;
  payload: Record<string, unknown>;
}

export async function executeMasterTransaction(input: MasterEventInput) {
  const idempotencyKey = createHash("sha256")
    .update(`${input.deviceId ?? ""}:${input.cardUid ?? ""}:${JSON.stringify(input.payload)}`)
    .digest("hex");

  return await withTransaction(async (client) => {
    // 1. Idempotency Gate
    const { rows: processed } = await client.query(
      `INSERT INTO public.processed_events (idempotency_key, event_type, payload)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id::text`,
      [idempotencyKey, input.eventType, JSON.stringify(input.payload)]
    );

    if (processed.length === 0) {
      return { success: true, duplicate: true, message: "Event already processed (idempotent skip)." };
    }

    // 2. Write Domain Outbox Event
    const { rows: outbox } = await client.query(
      `INSERT INTO public.domain_outbox (event_type, payload, status)
       VALUES ($1, $2::jsonb, 'PENDING')
       RETURNING id::text`,
      [input.eventType, JSON.stringify(input.payload)]
    );

    // 3. Write Audit Trail
    await client.query(
      `INSERT INTO public.audit_trail (actor_id, action, entity_type, details)
       VALUES ($1::uuid, $2, $3, $4::jsonb)`,
      [input.payload.actorId ?? '00000000-0000-0000-0000-000000000000', input.eventType, 'MASTER_EVENT', JSON.stringify(input.payload)]
    );

    return { success: true, duplicate: false, outboxId: outbox[0]?.id };
  });
}
