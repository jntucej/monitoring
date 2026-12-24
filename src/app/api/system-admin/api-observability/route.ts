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
  const [rates, errors, latencies] = await Promise.all([
    promSafe('sum by (method, path, status_code) (rate(api_requests_total[5m]))'),
    promSafe('sum by (method, path) (rate(api_requests_total{status_code=~"5.."}[5m]))'),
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

  const errMap = new Map<string, number>();
  if (errors.ok && errors.data?.result) {
    for (const r of errors.data.result) {
      const m = r.metric?.method ?? "unknown";
      const p = r.metric?.path ?? "unknown";
      const key = `${m}:${p}`;
      errMap.set(key, (errMap.get(key) ?? 0) + (parseFloat(r.value?.[1] ?? "0") || 0));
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

  const endpoints: Array<{ method: string; path: string; status: number; rps: number; errorRate: number; p50Ms: number | null; statusClass: string }> = [];

  for (const [key, info] of rateMap) {
    const errRate = errMap.get(`${info.method}:${info.path}`) ?? 0;
    const total = info.rate + errRate;
    const statusClass =
      info.status >= 500 ? "critical" : info.status >= 400 ? "warning" : "healthy";
    endpoints.push({
      method: info.method,
      path: info.path,
      status: info.status,
      rps: Number(info.rate.toFixed(2)),
      errorRate: Number(total > 0 ? (errRate / total) * 100 : 0),
      p50Ms: latencyMap.get(`${info.method}:${info.path}`) ?? null,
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
      [...endpoints].reduce((sum, e) => sum + e.rps * 5, 0).toFixed(0)
    ),
    endpoints,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };
