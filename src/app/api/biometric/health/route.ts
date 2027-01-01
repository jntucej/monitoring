import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { listDeviceHealth, listDevices } from "@/lib/biometric/repository";

async function handleGet(req: NextRequest) {
  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "100");
  if (!Number.isInteger(limitParam) || limitParam < 1 || limitParam > 200) {
    return fail("VALIDATION_ERROR", "limit must be an integer between 1 and 200", 400);
  }
  const [health, devices] = await Promise.all([listDeviceHealth(limitParam), listDevices()]);
  return ok({ health, devices });
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/health",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "biometric_health_get", maxRequests: 120, windowMs: 60_000 },
});
