import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { revokeEnrollmentSchema } from "@/lib/biometric/contracts/schemas";
import { revokeEnrollment } from "@/lib/biometric/repository";

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const raw = await req.text();
  if (raw.length > 64 * 1024) return fail("PAYLOAD_TOO_LARGE", "Payload too large", 413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail("INVALID_JSON", "Request body must be valid JSON", 400);
  }
  const parsed = revokeEnrollmentSchema.safeParse(json);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Invalid revocation payload", 400, {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  try {
    const enrollment = await revokeEnrollment(
      parsed.data.enrollment_id,
      ctx.auth.userId,
      parsed.data.reason,
    );
    return ok({ enrollment });
  } catch (err) {
    if ((err as { status?: number }).status === 404) {
      return fail("NOT_FOUND", "Enrollment not found or already revoked", 404);
    }
    throw err;
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/biometric/enrollments/revoke",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "biometric_enrollments_revoke", maxRequests: 30, windowMs: 60_000 },
});
