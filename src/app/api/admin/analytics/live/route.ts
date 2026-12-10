import { NextRequest } from "next/server";
import { query } from "@/lib/postgres";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function getLiveStats() {
  const [trafficRes, kioskRes] = await Promise.all([
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM movement_logs
        WHERE timestamp >= now() - interval '1 hour'`,
    ).catch(() => ({ rows: [{ n: 0 }] })),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n
         FROM gates
        WHERE is_active = true`,
    ).catch(() => ({ rows: [{ n: 0 }] })),
  ]);
  return {
    liveCampusTraffic: trafficRes.rows[0]?.n ?? 0,
    probesExcluded: 0,
    activeKiosks: kioskRes.rows[0]?.n ?? 0,
    timestamp: new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = async () => {
        const event = await getLiveStats();
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      await send();
      const timer = setInterval(() => {
        void send();
      }, 5000);

      req.signal.addEventListener("abort", () => {
        clearInterval(timer);
        controller.close();
      });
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
