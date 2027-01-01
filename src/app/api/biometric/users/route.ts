import type { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

/** GET /api/biometric/users?q= — canonical CEJOS user lookup for enrollment. */
async function handleGet(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 80) {
    return fail("VALIDATION_ERROR", "q must be 2-80 characters", 400);
  }
  const res = await query<{
    id: string;
    name: string;
    unique_id: string;
    role: string;
    status: string;
  }>(
    `SELECT id, name, unique_id, role, status
       FROM public.users
      WHERE (name ILIKE $1 OR unique_id ILIKE $1 OR email ILIKE $1)
        AND deleted_at IS NULL
      ORDER BY name ASC
      LIMIT 20`,
    [`%${q}%`],
  );
  return ok({ users: res.rows });
}

export const GET = withApiChain(handleGet, {
  route: "/api/biometric/users",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "biometric_users_get", maxRequests: 60, windowMs: 60_000 },
});
