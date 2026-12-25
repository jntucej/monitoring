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

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, { requiredRole: ["admin", "sysadmin"] });
export { wrapped as GET };
