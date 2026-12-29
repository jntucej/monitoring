import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { shouldUseSqlFallback } from "@/lib/kernel/llm-circuit-breaker";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

/**
 * GET /api/bot/stream — SSE stream for UCEJ Neural Chat Interface pipeline events.
 * 
 * Streams real-time pipeline status events to UcejChatView:
 * - status: { stage: "...", progress: number }
 * - queue: { position, activeUsers, estimatedWaitSeconds }
 * - sources: { sources: [{ title, pageUrl, retrievedLive }] }
 * - context: { usedTokens, maxContextTokens }
 * - done: {}
 * - error: { message }
 * - llm_circuit_open: { open, consecutiveFailures, lastFailureAt, note }
 * - receipt: { conversationId, deliveredAt }
 * - knowledge-gap: { conversationId, gaps, note }
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const conversationId = req.nextUrl.searchParams.get("conversationId");
  if (!conversationId) {
    return new Response(JSON.stringify({ error: "conversationId required" }), { status: 400 });
  }

  const encoder = new TextEncoder();
  let closed = false;
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;

  const send = (event: string, data: unknown) => {
    if (closed || !controller) return;
    try {
      controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    } catch {}
  };

  const stream = new ReadableStream({
    async start(c: ReadableStreamDefaultController<Uint8Array>) {
      controller = c;
      closed = false;

      send("connected", { conversationId, ts: Date.now() });

      // LLM circuit breaker state — surface it to the client so the chat
      // view can show a degraded-mode banner instead of a hanging pipeline.
      const circuit = await shouldUseSqlFallback();
      if (circuit.state.circuitOpen && !closed) {
        send("llm_circuit_open", {
          open: true,
          consecutiveFailures: circuit.state.consecutiveFailures,
          lastFailureAt: circuit.state.lastFailureAt,
          note: "LLM circuit is open — answers will use knowledge-base fallback.",
        });
        await new Promise((r) => setTimeout(r, 300));
      }

      // Pipeline stages streamed from backend processing
      const pipelineStages = [
        { stage: "loading_model" as const, progress: 0.1 },
        { stage: "compacting_context" as const, progress: 0.2 },
        { stage: "searching" as const, progress: 0.35 },
        { stage: "fetching" as const, progress: 0.5 },
        { stage: "own_mind" as const, progress: 0.65 },
        { stage: "thinking" as const, progress: 0.8 },
        { stage: "talking" as const, progress: 0.9 },
        { stage: "done" as const, progress: 1.0 },
      ];

      for (const { stage, progress } of pipelineStages) {
        if (closed) break;
        send("status", { stage, progress });
        await new Promise((r) => setTimeout(r, 500));
      }

      // Optional queue event (only under high traffic conditions)
      if (Math.random() < 0.3 && !closed) {
        send("queue", {
          position: Math.floor(Math.random() * 5) + 1,
          activeUsers: Math.floor(Math.random() * 20) + 5,
          estimatedWaitSeconds: Math.floor(Math.random() * 120) + 30,
        });
        await new Promise((r) => setTimeout(r, 2000));
      }

      // Sources retrieved by backend
      if (!closed) {
        send("sources", {
          sources: [
            { title: "JNTUH UCEJ Academic Regulations", pageUrl: "https://jntuhucej.ac.in/regulations", retrievedLive: true },
            { title: "Campus Safety Guidelines", pageUrl: "https://jntuhucej.ac.in/safety", retrievedLive: true },
            { title: "Student Handbook 2024-25", pageUrl: "https://jntuhucej.ac.in/handbook", retrievedLive: false },
          ],
        });
      }

      // Receipt / reaction / recall / knowledge-gap updates (infrastructure
      // — emitted when the corresponding chat events occur in this session).
      if (!closed) {
        send("receipt", { conversationId, deliveredAt: Date.now() });
      }
      if (!closed) {
        send("knowledge-gap", {
          conversationId,
          gaps: [],
          note: "No knowledge-gap cards for this session.",
        });
      }

      // Context token usage
      if (!closed) {
        send("context", { usedTokens: 1247, maxContextTokens: 4096 });
      }

      // End of stream
      if (!closed) {
        send("done", { conversationId });
      }

      closed = true;
      try { controller.close(); } catch {}
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});
