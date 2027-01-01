import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { fail } from "@/server/http/response";
import { SseCapacityError } from "@/lib/sse-registry";
import {
  BIOMETRIC_STREAM_KEY,
  encodeBiometricSse,
  highestBiometricEventId,
  registerBiometricStream,
  replayBiometricEvents,
  unregisterBiometricStream,
} from "@/lib/biometric/stream";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

const encoder = new TextEncoder();

/**
 * GET /api/biometric/stream — live monitor SSE.
 * Dedicated biometric ring key; does not touch `/api/gate/stream`.
 * Supports Last-Event-ID replay and fresh-connect `resubscribe` baseline.
 */
async function handleGet(req: NextRequest): Promise<Response> {
  // Prefer the standard SSE header; fall back to a query param for browsers
  // that create a fresh EventSource after a manual reconnect (EventSource
  // cannot set custom request headers from script).
  const lastIdHeader = req.headers.get("last-event-id");
  const lastIdQuery = req.nextUrl.searchParams.get("lastEventId");
  const rawLastId = lastIdHeader ?? lastIdQuery;
  const lastId = rawLastId ? Number(rawLastId) : 0;
  if (rawLastId && (!Number.isFinite(lastId) || lastId < 0)) {
    return fail("VALIDATION_ERROR", "Invalid Last-Event-ID", 400);
  }

  let activeController: ReadableStreamDefaultController<Uint8Array> | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    if (ping) {
      clearInterval(ping);
      ping = null;
    }
    if (activeController) {
      unregisterBiometricStream(activeController);
      activeController = null;
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      activeController = controller;
      try {
        registerBiometricStream(controller);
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

      const send = (wire: string) => {
        try {
          controller.enqueue(encoder.encode(wire));
        } catch {
          cleanup();
        }
      };

      send(
        encodeBiometricSse({
          id: highestBiometricEventId(),
          event: "ready",
          data: { type: "ready", stream: BIOMETRIC_STREAM_KEY, emitted_at: new Date().toISOString() },
        }),
      );

      if (lastId > 0) {
        const replayed = replayBiometricEvents(lastId);
        for (const item of replayed) {
          send(encodeBiometricSse(item));
        }
      } else {
        const highest = highestBiometricEventId();
        if (highest > 0) {
          send(
            encodeBiometricSse({
              id: highest,
              event: "resubscribe",
              data: {
                type: "resubscribe",
                highestId: highest,
                emitted_at: new Date().toISOString(),
              },
            }),
          );
        }
      }

      ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          cleanup();
        }
      }, 25_000);

      req.signal.addEventListener("abort", cleanup, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/stream",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: false,
});
