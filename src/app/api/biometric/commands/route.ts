import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { listCommandsQuerySchema } from "@/lib/biometric/contracts/schemas";
import { listCommands } from "@/lib/biometric/repository";

async function handleGet(req: NextRequest) {
  const parsed = listCommandsQuerySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid command query", 400);
  const commands = await listCommands(parsed.data);
  return ok({ commands });
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/commands",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "biometric_commands_get", maxRequests: 120, windowMs: 60_000 },
});
