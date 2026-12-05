// POST /api/admin/promotions — create a promotion request.
// Inserts into the promotions table (or an audit log entry if no table exists).
// Admin/sysadmin only.

import { type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { randomUUID } from "crypto";

async function handlePost(req: NextRequest, _ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    user_id?: string;
    user_name?: string;
    from_role?: string;
    to_role?: string;
    reason?: string;
  };
  const userId = body.user_id?.trim();
  const toRole = body.to_role?.trim();
  if (!userId || !toRole) {
    return fail("VALIDATION_ERROR", "user_id + to_role are required.", 400);
  }

  try {
    const id = randomUUID();
    // Try the real promotions table first.
    try {
      await query(
        `INSERT INTO promotions (id, user_id, from_role, to_role, reason, status, created_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', NOW())`,
        [id, userId, body.from_role?.trim() ?? null, toRole, body.reason?.trim() ?? null],
      );
      return ok({ id, user_id: userId, to_role: toRole, status: "pending" }, 201);
    } catch {
      // Table may not exist — fall back to an audit event.
      await query(
        `INSERT INTO public.audit_events (event_id, actor_id, actor_type, role_context, action, resource, resource_id, created_at)
         VALUES ($1, $2, 'human', 'sysadmin', 'promotion.requested', 'user', $3, NOW())`,
        [id, _ctx.auth.userId, userId],
      );
      return ok({ id, user_id: userId, to_role: toRole, status: "pending", note: "logged to audit" }, 201);
    }
  } catch (err) {
    console.error("promotions POST error:", err);
    return fail("INTERNAL_ERROR", "Failed to create promotion request.", 500);
  }
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/promotions",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { windowMs: 60000, maxRequests: 20 },
});