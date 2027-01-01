import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  createEnrollmentSchema,
  listEnrollmentsQuerySchema,
} from "@/lib/biometric/contracts/schemas";
import { createEnrollment, listEnrollments } from "@/lib/biometric/repository";

const ROLES = ["admin", "sysadmin"] as const;

async function handleGet(req: NextRequest) {
  const parsed = listEnrollmentsQuerySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid enrollment query", 400);
  const enrollments = await listEnrollments(parsed.data);
  return ok({ enrollments });
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return fail("PAYLOAD_TOO_LARGE", "Payload too large", 413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }
  const parsed = createEnrollmentSchema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid enrollment payload", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (!["admin", "sysadmin"].includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "Explicit enrollment permission is required", 403);
  }
  try {
    const enrollment = await createEnrollment(parsed.data, ctx.auth.userId);
    return ok({ enrollment }, 201);
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (status === 404) return fail("NOT_FOUND", (err as Error).message, 404);
    if ((err as { code?: string }).code === "USER_NOT_ACTIVE") {
      return fail("USER_NOT_ACTIVE", (err as Error).message, 422);
    }
    if ((err as { code?: string }).code === "23505") {
      return fail("CONFLICT", "Credential reference is already enrolled", 409);
    }
    throw err;
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/enrollments",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_enrollments_get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/biometric/enrollments",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "biometric_enrollments_post", maxRequests: 30, windowMs: 60_000 },
});
