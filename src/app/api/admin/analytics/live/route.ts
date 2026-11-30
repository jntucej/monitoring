import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/admin/analytics/live — isolated SSE stream.
 *
 * Emits a lightweight event every 5s with:
 *   { liveCampusTraffic, probesExcluded, activeKiosks }
 *
 * Completely isolated from the main bento grid so live ticks
 * never re-render charts or SVG diagrams.
 */
export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        while (true) {
          const [traffic, probes, kiosks] = await Promise.all([
            query(`SELECT COUNT(*) as c FROM public.api_metrics WHERE created_at > NOW() - INTERVAL '5 minutes'`),
            query(`SELECT COUNT(*) as c FROM public.api_metrics WHERE user_agent LIKE '%Uptime%' OR user_agent LIKE '%healthcheck%' AND created_at > NOW() - INTERVAL '5 minutes'`),
            query(`SELECT COUNT(DISTINCT gate_id) as c FROM public.gate_devices WHERE status = 'active'`),
          ]);

          const payload = JSON.stringify({
            liveCampusTraffic: parseInt(traffic.rows[0]?.c ?? "0", 10),
            probesExcluded: parseInt(probes.rows[0]?.c ?? "0", 10),
            activeKiosks: parseInt(kiosks.rows[0]?.c ?? "0", 10),
          });

          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          await new Promise((r) => setTimeout(r, 5000));
        }
      } catch (err) {
        try { controller.close(); } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
