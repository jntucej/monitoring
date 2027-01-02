import { NextResponse } from "next/server";
import { checkDependencies } from "@/lib/ops/health";

/**
 * GET /api/health/deps — Dependency health probe.
 *
 * Reports the health of downstream dependencies (PostgreSQL, Redis,
 * Keycloak) without exposing secrets or internal credentials.
 *
 *   - 200  = all dependencies healthy
 *   - 200  = degraded (non-critical dep down, e.g. Redis) — still serving
 *   - 503  = critical dependency down (e.g. PostgreSQL)
 */
export async function GET() {
  const result = await checkDependencies();
  const status =
    result.status === "unhealthy" ? 503 : result.status === "degraded" ? 200 : 200;
  return NextResponse.json(result, { status });
}
