import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { buildIdentityQr } from "@/lib/student/qr";

async function handleGet(_req: Request, { auth }: { auth: AuthContext }) {
  const res = await buildIdentityQr(auth.userId);
  if (!res.ok) {
    return res.reason === "inactive"
      ? fail("ACCOUNT_INACTIVE", "Account is not active", 403)
      : fail("NOT_FOUND", "Student roll number not found", 404);
  }
  return ok({ qr: res.qr, roll: res.roll, salt_day: res.salt_day });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "admin", "sysadmin"],
});
