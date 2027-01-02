// src/app/api/sysadmin/studio-events/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/sysadmin/studio-events — the Studio's unified live event stream.
//
// Reuses the existing SSE ring-buffer + registry infra (no new broker). The
// stream:
//   1. Replays buffered studio events since the client's Last-Event-ID.
//   2. Polls `public.studio_events` (the persisted, dedup'd log) on a 5s tick
//      and pushes any new rows.
//
// Authorization: sysadmin + admin only (the stream exposes operational state —
// policy failures, agent manifest updates, knowledge gaps — that no lower role
// is entitled to see). Rate-limited.
//
// An event is a *notification* that a read model may be stale; it is not an
// authorization to execute anything. Consumers re-fetch through the
// auth-gated studioClient.
// ─────────────────────────────────────────────────────────────────────────────
import { type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import {
  recordSseEvent,
  replaySince,
  highestSseId,
  sseWire,
} from "@/lib/sse-ring-buffer";
import { registerSse, unregisterSse, SseCapacityError } from "@/lib/sse-registry";
import { STUDIO_SSE_KEY } from "@/lib/studio/studioEvents";
import type { StudioEvent } from "@/lib/studio/events";

export const dynamic = "force-dynamic";
// Long-lived SSE is correct in this self-hosted topology; 1h cap, client
// reconnects with Last-Event-ID and the ring buffer replays the gap.
export const maxDuration = 3600;

const POLL_MS = 5_000;

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        registerSse("studio-events", controller);
      } catch (err) {
        if (err instanceof SseCapacityError) {
          try {
            controller.close();
          } catch {
            /* already closed */
          }
          return;
        }
        throw err;
      }

      // Replay anything buffered since the client's Last-Event-ID.
      const lastEventIdHeader = req.headers.get("last-event-id");
      const lastId = lastEventIdHeader ? Number(lastEventIdHeader) : 0;
      if (lastId > 0) {
        for (const e of replaySince(STUDIO_SSE_KEY, lastId)) {
          try {
            controller.enqueue(encoder.encode(sseWire(e)));
          } catch {
            /* already closed */
          }
        }
      } else {
        const highest = highestSseId(STUDIO_SSE_KEY);
        if (highest > 0) {
          const id = recordSseEvent(
            STUDIO_SSE_KEY,
            { event: "resubscribe", highestId: highest, timestamp: new Date().toISOString() },
            "resubscribe"
          );
          try {
            controller.enqueue(
              encoder.encode(sseWire({ id, event: "resubscribe", data: { event: "resubscribe", highestId: highest } }))
            );
          } catch {
            /* already closed */
          }
        }
      }

      // Track the highest persisted row we have already emitted so the poll
      // only pushes genuinely new events (idempotent, gap-safe on reorder).
      let waterMark = 0;
      try {
        const w = await query<{ max_id: number }>(
          "SELECT COALESCE(MAX(id), 0) AS max_id FROM public.studio_events"
        );
        waterMark = Number(w.rows[0]?.max_id ?? 0);
      } catch {
        waterMark = 0;
      }

      const pushNewRows = async () => {
        try {
          const { rows } = await query<{
            id: number;
            event_type: string;
            schema_version: number;
            entity_id: string | null;
            correlation_id: string | null;
            source: string;
            payload: string;
            provenance: string | null;
            occurred_at: string;
          }>(
            `SELECT id, event_type, schema_version, entity_id, correlation_id,
                    source, payload, provenance, occurred_at::text AS occurred_at
               FROM public.studio_events
              WHERE id > $1
              ORDER BY id ASC
              LIMIT 200`,
            [waterMark]
          );

          for (const r of rows) {
            if (controller.desiredSize === null) return;
            const event: StudioEvent = {
              id: String(r.id),
              type: r.event_type as StudioEvent["type"],
              schemaVersion: Number(r.schema_version),
              timestamp: r.occurred_at,
              source: r.source,
              entityId: r.entity_id,
              correlationId: r.correlation_id,
              payload: safeParse(r.payload),
              provenance: r.provenance ?? "studio_events",
            };
            const id = recordSseEvent(STUDIO_SSE_KEY, event, r.event_type);
            try {
              controller.enqueue(encoder.encode(sseWire({ id, event: r.event_type, data: event })));
            } catch {
              /* already closed */
            }
            waterMark = Math.max(waterMark, Number(r.id));
          }
        } catch {
          // Poll tick failure is non-fatal — retry on the next tick.
        }
      };

      await pushNewRows();
      const interval = setInterval(pushNewRows, POLL_MS);

      req.signal.addEventListener("abort", () => {
        unregisterSse("studio-events", controller);
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function safeParse(json: string): Record<string, unknown> {
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/sysadmin/studio-events",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "sysadmin_studio_events", maxRequests: 60 },
});
