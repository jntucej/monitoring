// src/app/api/system-admin/api-observability/route.ts
// Endpoint-level API observability from Prometheus telemetry (rate_5m counts).
// Never fabricates endpoints: only endpoints with real traffic appear.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { promQuery } from "@/lib/monitoring";

async function promSafe(query: string) {
  try {
    const result = await promQuery(query);
    return { ok: true, data: result.data } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const method = searchParams.get("method") ?? undefined;
  const path = searchParams.get("path") ?? undefined;

  // ── Drill-down: per-endpoint status breakdown + latency quantiles ──
  if (method && path) {
    const [rates, p50, p95, p99] = await Promise.all([
      promSafe(`sum by (status_code) (rate(api_requests_total{method="${method}",path="${path}"}[5m]))`),
      promSafe(`http_request_duration_seconds{method="${method}",path="${path}",quantile="0.5"}`),
      promSafe(`http_request_duration_seconds{method="${method}",path="${path}",quantile="0.95"}`),
      promSafe(`http_request_duration_seconds{method="${method}",path="${path}",quantile="0.99"}`),
    ]);

    const statusMap = new Map<number, number>();
    if (rates.ok && rates.data?.result) {
      for (const r of rates.data.result) {
        const s = Number(r.metric?.status_code ?? 0);
        const v = parseFloat(r.value?.[1] ?? "0") || 0;
        statusMap.set(s, v);
      }
    }

    const quantile = (res: { ok: boolean; data?: any }): number | null => {
      if (!res.ok || !res.data?.result?.[0]) return null;
      return parseFloat(res.data.result[0].value?.[1] ?? "0") || null;
    };

    return NextResponse.json({
      schema: "system-admin.api-observability.drilldown.v1",
      generatedAt: new Date().toISOString(),
      source: rates.ok ? "prometheus" : "unavailable",
      error: rates.ok ? undefined : rates.error,
      method,
      path,
      statuses: [...statusMap.entries()].map(([statusCode, rate]) => ({ statusCode, rate: Number(rate.toFixed(2)) })).sort((a, b) => a.statusCode - b.statusCode),
      latencies: {
        p50: quantile(p50),
        p95: quantile(p95),
        p99: quantile(p99),
      },
    });
  }

  const [rates, latencies] = await Promise.all([
    promSafe('sum by (method, path, status_code) (rate(api_requests_total[5m]))'),
    promSafe('avg by (method, path) (http_request_duration_seconds{quantile="0.5"})'),
  ]);

  const rateMap = new Map<string, { rate: number; status: number; method: string; path: string }>();
  if (rates.ok && rates.data?.result) {
    for (const r of rates.data.result) {
      const m = r.metric?.method ?? "unknown";
      const p = r.metric?.path ?? "unknown";
      const s = Number(r.metric?.status_code ?? 0);
      const v = parseFloat(r.value?.[1] ?? "0") || 0;
      const key = `${m}:${p}:${s}`;
      rateMap.set(key, { rate: v, status: s, method: m, path: p });
    }
  }

  const latencyMap = new Map<string, number>();
  if (latencies.ok && latencies.data?.result) {
    for (const r of latencies.data.result) {
      const m = r.metric?.method ?? "unknown";
      const p = r.metric?.path ?? "unknown";
      const key = `${m}:${p}`;
      latencyMap.set(key, parseFloat(r.value?.[1] ?? "0") || 0);
    }
  }

  // Aggregate per endpoint (method:path), deriving 5xx errors from the
  // per-status rateMap so errors are never double-counted.
  const epMap = new Map<string, { rps: number; errors: number; status: number; method: string; path: string }>();
  for (const info of rateMap.values()) {
    const epKey = `${info.method}:${info.path}`;
    const cur = epMap.get(epKey) || { rps: 0, errors: 0, status: 0, method: info.method, path: info.path };
    cur.rps += info.rate;
    if (info.status >= 500) cur.errors += info.rate;
    if (info.status > cur.status) cur.status = info.status;
    epMap.set(epKey, cur);
  }

  const endpoints: Array<{ method: string; path: string; status: number; rps: number; errorRate: number; p50Ms: number | null; statusClass: string }> = [];

  for (const cur of epMap.values()) {
    const total = cur.rps;
    const statusClass =
      cur.status >= 500 ? "critical" : cur.status >= 400 ? "warning" : "healthy";
    endpoints.push({
      method: cur.method,
      path: cur.path,
      status: cur.status,
      rps: Number(cur.rps.toFixed(2)),
      errorRate: Number(total > 0 ? (cur.errors / total) * 100 : 0),
      p50Ms: latencyMap.get(`${cur.method}:${cur.path}`) ?? null,
      statusClass,
    });
  }

  endpoints.sort((a, b) => b.rps - a.rps);

  return NextResponse.json({
    schema: "system-admin.api-observability.v1",
    generatedAt: new Date().toISOString(),
    source: rates.ok ? "prometheus" : "unavailable",
    error: rates.ok ? undefined : rates.error,
    totalRequestsPerMinute: Number(
      [...endpoints].reduce((sum, e) => sum + e.rps * 60, 0).toFixed(0)
    ),
    endpoints,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };
