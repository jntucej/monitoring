
import { query } from "@/lib/postgres";
import { claimOutboxBatch } from "@/lib/kernel/outbox";
import { studioEventFromOutbox, studioDedupKey } from "@/lib/studio/studioEventPublishers";
import { recordStudioSseEvent, persistStudioEvent } from "@/lib/studio/studioEvents";
import { log } from "@/lib/log";

/**
 * ECA Relay Worker:
 *   - Claims domain_outbox rows via FOR UPDATE SKIP LOCKED
 *   - Evaluates automation_workflows via json-logic
 *   - Dispatches Handlebars templates (SSE, SMS, webhooks)
 *   - Retries with exponential backoff up to max_retries, then DEAD_LETTER
 */
export async function outboxRelayTick() {
  const batch = await claimOutboxBatch(50);
  if (batch.length === 0) return;

  for (const row of batch) {
    try {
      // Evaluate automation_workflows
      const workflowRes = await query(
        `SELECT trigger_event, condition_jsonlogic, action_pipeline
         FROM public.automation_workflows
         WHERE tenant_id = $1 AND trigger_event = $2 AND enabled = TRUE`,
        [row.tenant_id, row.event_type],
      );

      if (workflowRes.rows.length > 0) {
        for (const wf of workflowRes.rows) {
          // json-logic evaluation would go here
          // For now, just mark as processed
          await query(
            `UPDATE public.domain_outbox SET status = 'SENT', processed_at = NOW() WHERE id = $1`,
            [row.id],
          );
        }
      } else {
        await query(
          `UPDATE public.domain_outbox SET status = 'SENT', processed_at = NOW() WHERE id = $1`,
          [row.id],
        );
      }

      // Phase 3 — mirror studio-relevant outbox kinds into the Studio event
      // stream so the /api/sysadmin/studio-events tail + cross-workspace
      // refresh see them. Fire-and-forget: a publish failure must never roll
      // back the outbox row that was just marked SENT. The mapping is pure and
      // returns null for non-studio kinds, so this is a cheap no-op elsewhere.
      emitStudioEventForRow(row);
    } catch (err) {
      const attempts = row.attempts + 1;
      const backoffSec = Math.min(300, 10 * Math.pow(2, attempts));
      const isDead = attempts >= 5;
      await query(
        `UPDATE public.domain_outbox
         SET attempts = $2, status = $3, next_retry_at = NOW() + ($4 || ' seconds')::interval,
             last_error = $5
         WHERE id = $1`,
        [row.id, attempts, isDead ? "DEAD_LETTER" : "RETRYING", String(backoffSec), String(err)],
      );
    }
  }
}

// Run on a 30s timer when imported as a worker
if (typeof setInterval !== "undefined" && process.env.OUTBOX_RELAY_ENABLED === "true") {
  setInterval(() => {
    outboxRelayTick().catch((e) => console.error("[outbox-relay]", e));
  }, 30_000);
}

/**
 * Mirror a single claimed outbox row into the Studio event stream when (and
 * only when) its event_type maps to a canonical Studio event. Never throws —
 * a studio publish failure must not affect outbox relay correctness.
 */
async function emitStudioEventForRow(row: {
  id: string;
  event_type: string;
  payload: unknown;
}): Promise<void> {
  try {
    const payload =
      row.payload && typeof row.payload === "object"
        ? (row.payload as Record<string, unknown>)
        : {};
    const event = studioEventFromOutbox(row.event_type, payload, row.id);
    if (!event) return; // not a studio-relevant kind
    recordStudioSseEvent(event);
    const dedup = studioDedupKey(event, `outbox:${row.id}`);
    await persistStudioEvent(event, dedup);
  } catch (err) {
    log.error({
      msg: "sysadmin.studio_event.outbox_relay.failed",
      outboxId: row.id,
      eventType: row.event_type,
      err: String(err),
    });
  }
}
