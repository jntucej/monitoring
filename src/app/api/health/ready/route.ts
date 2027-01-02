import { NextResponse } from "next/server";
import { checkReadiness } from "@/lib/ops/health";

/**
 * GET /api/health/ready — Readiness probe.
 *
 * Returns 200 if the application can serve requests (database + auth
 * signing key available). Returns 503 if a critical dependency is down.
 * Used by load balancers and orchestrators before sending traffic.
 */
export async function GET() {
  const result = await checkReadiness();
  const status = result.status === "healthy" ? 200 : 503;
  return NextResponse.json(result, { status });
}
