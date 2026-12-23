import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";

async function getLiveStats() {
  const [trafficRes, kioskRes] = await Promise.all([
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM movement_logs
        WHERE timestamp >= now() - interval '1 hour'`,
    ),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM locations
        WHERE is_active = true`,
    ),
  ]);
  return {
    liveCampusTraffic: trafficRes.rows[0]?.n ?? 0,
    probesExcluded: 0,
    activeKiosks: kioskRes.rows[0]?.n ?? 0,
    timestamp: new Date().toISOString(),
  };
}

async function handleGet(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = async () => {
        if (closed) return;
        try {
          const event = await getLiveStats();
          if (closed) return;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // DB error on a single tick — skip this tick, keep the stream alive.
          // Never fabricate zeros to mask an outage.
        }
      };

      await send();
      const timer = setInterval(() => {
        void send();
      }, 5000);

      const abort = () => {
        closed = true;
        clearInterval(timer);
        try { controller.close(); } catch { /* already closed */ }
      };
      req.signal.addEventListener("abort", abort);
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

export const GET = withApiChain(handleGet, {
  route: "/api/admin/analytics/live",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "analytics_live", maxRequests: 30 },
});
