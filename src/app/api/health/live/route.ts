import { NextResponse } from "next/server";
import { checkLiveness } from "@/lib/ops/health";

/**
 * GET /api/health/live — Liveness probe.
 *
 * Returns 200 if the Next.js process is alive. No dependency checks,
 * no database, no secrets. Safe for container orchestrators to poll
 * frequently (every few seconds).
 */
export async function GET() {
  const result = await checkLiveness();
  return NextResponse.json(result, { status: 200 });
}
