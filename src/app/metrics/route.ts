import { NextRequest, NextResponse } from "next/server";
import { metricsRegistry } from "@/metrics";
import { getScrapeToken, unauthorizedScrapeResponse, verifyScrapeToken } from "@/lib/scrape-token";

/**
 * GET /metrics — in-process Prometheus registry (http_requests_total,
 * latency histogram, active_sessions, gate_scan_total).
 *
 * Requires `Authorization: Bearer $METRICS_SCRAPE_TOKEN`. Prometheus reads the
 * same value from /etc/prometheus/metrics.token (bind-mounted .metrics.token).
 * See src/lib/scrape-token.ts.
 */
export async function GET(req: NextRequest): Promise<Response> {
  if (!verifyScrapeToken(req.headers.get("authorization"), getScrapeToken())) {
    return unauthorizedScrapeResponse();
  }

  return new NextResponse(metricsRegistry.generatePrometheusText(), {
    headers: { "Content-Type": "text/plain; version=0.0.4" },
  });
}
