/* eslint-disable */
/**
 * Assignment audit history (Phase E follow-through).
 *
 * GET /api/sysadmin/assignments/[id]/history — audit log entries related to
 * this assignment (granted/revoke events). Backend-authoritative: sysadmin only.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { isSuperAdmin } from "@/lib/roles";

function getIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 2]);
}

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  if (!isSuperAdmin(auth.role)) return fail("FORBIDDEN", "Sysadmin only", 403);

  const id = getIdFromPath(_req);
  try {
    const { rows } = await query(
      `SELECT action, user_id, user_name, user_role, details, timestamp
         FROM public.audit_logs
        WHERE (details->>'assignmentId' = $1)
           OR (details->>'targetAssignmentId' = $1)
        ORDER BY timestamp DESC
        LIMIT 100`,
      [id],
    );
    return ok({ history: rows });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load history", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/sysadmin/assignments/[id]/history",
  auth: "user",
  rateLimit: { keyPrefix: "sysadmin_assignments_history", maxRequests: 60 },
});
EOF
mkdir -p "src/app/api/sysadmin/assignments/[id]/history"
mv "src/app/api/sysadmin/assignments/[id]/history/route.ts" 2>/dev/null; echo "placeholder" > /dev/null