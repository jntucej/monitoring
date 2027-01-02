// src/lib/studio/studioEvents.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream C — server-side Studio event publisher.
//
// `publishStudioEvent` does two things in one call:
//   1. Records the event into the in-memory SSE ring buffer under a coarse
//      key so connected /api/sysadmin/studio-events streams see it live.
//   2. (Optionally) persists it to `public.studio_events` for replay.
//
// It is the single publish point. Existing outbox writers do NOT call this
// directly; the SSE route derives studio events from domain_outbox rows, and
// mutation routes that already emit outbox events are picked up automatically.
// The brainstorm save route calls `publishStudioEvent` explicitly for
// `brainstorm.board.updated`.
//
// No authorization is granted by an event — it is a notification only.
// ─────────────────────────────────────────────────────────────────────────────
import { query } from "@/lib/postgres";
import { recordSseEvent } from "@/lib/sse-ring-buffer";
import { log } from "@/lib/log";
import type { StudioEvent } from "./events";

/** Coarse per-route SSE key — matches the /api/sysadmin/studio-events stream. */
export const STUDIO_SSE_KEY = "studio-events";

/** Record into the in-memory ring buffer so live streams observe it. */
export function recordStudioSseEvent(event: StudioEvent): number {
  // The SSE `event:` name MUST be the canonical event type, not a coarse label:
  // consumers subscribe with `source.addEventListener(<type>, …)` (see
  // useStudioEvents), and the EventSource dispatches only on a matching
  // `event:` field. Recording under "studio" would mean live-emitted events
  // never reach any typed subscriber — only the DB poll (which uses the real
  // type) would deliver them. This was a real integration defect fixed in
  // Phase 5.
  return recordSseEvent(STUDIO_SSE_KEY, event, event.type);
}

/**
 * Persist a studio event to `public.studio_events` (idempotent via dedup_key).
 * Returns true when a new row was written, false on duplicate / on failure.
 * Never throws — a persistence failure must not break the emitting mutation.
 */
export async function persistStudioEvent(
  event: StudioEvent,
  dedupKey: string
): Promise<boolean> {
  try {
    await query(
      `INSERT INTO public.studio_events
         (event_type, schema_version, entity_id, correlation_id, source, payload,
          provenance, dedup_key, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, NOW())
       ON CONFLICT (dedup_key) DO NOTHING`,
      [
        event.type,
        event.schemaVersion,
        event.entityId,
        event.correlationId,
        event.source,
        JSON.stringify(event.payload),
        event.provenance,
        dedupKey,
      ]
    );
    return true;
  } catch (err) {
    log.error({
      msg: "sysadmin.studio_event.persist.failed",
      type: event.type,
      dedupKey,
      err: String(err),
    });
    return false;
  }
}
