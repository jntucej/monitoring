// src/app/api/admin/lockdown/state/route.ts
// GET /api/admin/lockdown/state — current lockdown state for admin composite modules.
// Admin/sysadmin only. Reads from public.lockdown_state.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, is_active, reason, activated_by, activated_at,
              scope, departments, expires_at, updated_at
       FROM public.lockdown_state
       ORDER BY activated_at DESC
       LIMIT 1`
    ).catch((err) => {
      log.error({ msg: "admin.lockdown.state.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    const state = rows.length > 0 ? rows[0] : null;

    return ok({
      active: state ? Boolean(state.is_active) : false,
      reason: state?.reason ?? null,
      activatedBy: state?.activated_by ?? null,
      activatedAt: state?.activated_at ?? null,
      scope: state?.scope ?? null,
      departments: state?.departments ?? null,
      expiresAt: state?.expires_at ?? null,
      updatedAt: state?.updated_at ?? null,
    });
  } catch (err) {
    console.error("admin/lockdown/state GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load lockdown state.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
