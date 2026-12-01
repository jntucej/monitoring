import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { generateQrToken } from "@/lib/qr-token";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/qr/me/rotating
 *
 * The student's live identity token: a signed JWT that the UI replaces every
 * 60 seconds. This is deliberately a separate endpoint/token type from the
 * static roll QR (`/api/qr/me/identity`) and from the mess token
 * (`MESS|...`, `/api/gate/scan/mess`), so a scanner can tell them apart by
 * payload shape and route each to the correct verifier.
 *
 * TTL is 90s while the client refreshes at 60s — the 30s cushion means a
 * slow refresh never presents an already-expired token at the gate.
 */
const TOKEN_TTL_SECONDS = 90;
const REFRESH_IN_SECONDS = 60;

async function handleGet(_req: Request, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{ unique_id: string | null; status: string }>(
    `SELECT unique_id, status
       FROM public.users
      WHERE id = $1::uuid
        AND deleted_at IS NULL
      LIMIT 1`,
    [auth.userId],
  );
  const user = rows[0];
  if (!user?.unique_id) return fail("NOT_FOUND", "Student roll number not found", 404);
  if (String(user.status).toUpperCase() !== "ACTIVE") {
    return fail("ACCOUNT_INACTIVE", "Account is not active", 403);
  }

  const token = await generateQrToken(user.unique_id, auth.userId, TOKEN_TTL_SECONDS);
  return ok({
    token,
    purpose: "qr_verification",
    expires_in_s: TOKEN_TTL_SECONDS,
    refresh_in_s: REFRESH_IN_SECONDS,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "admin", "sysadmin"],
});
