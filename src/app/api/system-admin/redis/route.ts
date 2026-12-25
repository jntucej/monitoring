// src/app/api/system-admin/redis/route.ts
// Redis monitoring from the real health-engine `checkSystemHealth`.
// Reports honestly when Redis is unreachable; never fabricates metrics.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { checkSystemHealth } from "@/lib/health";

async function GET(req: NextRequest) {
  let health: any;
  try {
    health = await checkSystemHealth();
  } catch (err) {
    return NextResponse.json(
      {
        schema: "system-admin.redis.v1",
        generatedAt: new Date().toISOString(),
        available: false,
        source: "health-engine",
        error: err instanceof Error ? err.message : "health engine unavailable",
        redis: { status: "unhealthy", latency: null, error: err instanceof Error ? err.message : "health engine unavailable" },
      },
      { status: 503 }
    );
  }

  const redis = health.components?.redis;
  const available = redis?.status === "healthy";

  return NextResponse.json({
    schema: "system-admin.redis.v1",
    generatedAt: new Date().toISOString(),
    available,
    source: "health-engine",
    error: redis?.error,
    redis: {
      status: redis?.status ?? "unhealthy",
      latency: redis?.latency ?? null,
      error: redis?.error,
    },
  });
}

/** ── POST: re-ping Redis (health refresh; non-destructive) ── */
async function POST(req: NextRequest) {
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { action } = body;
  if (action !== "ping") {
    return NextResponse.json({ error: 'action must be "ping"' }, { status: 400 });
  }

  // Re-run the full health check to refresh the Redis status. This is safe and
  // idempotent: it only pings Redis and never mutates data.
  let health: any;
  try {
    health = await checkSystemHealth();
  } catch (err) {
    return NextResponse.json(
      {
        schema: "system-admin.redis.v1",
        action: "ping",
        available: false,
        source: "health-engine",
        error: err instanceof Error ? err.message : "health engine unavailable",
        redis: { status: "unhealthy", latency: null, error: err instanceof Error ? err.message : "health engine unavailable" },
      },
      { status: 503 }
    );
  }

  const redis = health.components?.redis;
  return NextResponse.json({
    schema: "system-admin.redis.v1",
    action: "ping",
    generatedAt: new Date().toISOString(),
    source: "health-engine",
    available: redis?.status === "healthy",
    redis: {
      status: redis?.status ?? "unhealthy",
      latency: redis?.latency ?? null,
      error: redis?.error,
    },
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, { requiredRole: ["admin", "sysadmin"] });
export { wrapped as GET, wrapped as POST };
