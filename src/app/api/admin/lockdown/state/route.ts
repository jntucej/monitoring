// src/app/api/admin/lockdown/state/route.ts
// GET /api/admin/lockdown/state — current lockdown state for admin/HOD surfaces.
// Reads the real rule-based lockdown engine (`lockdown_broadcasts`).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { findLockdownRulesForConsole } from "@/server/repositories/lockdown/findActive";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const rules = await findLockdownRulesForConsole();
    const activeRules = rules.filter((r) => r.status === "ACTIVE");
    const current =
      activeRules.find((r) => r.scope_type === "campus") ??
      activeRules[0] ??
      null;

    let updatedAt: string | null = null;
    if (current) {
      const res = await query<{ updated_at: string | null }>(
        `SELECT updated_at::text AS updated_at FROM lockdown_broadcasts WHERE id = $1 LIMIT 1`,
        [current.id],
      );
      updatedAt = res.rows[0]?.updated_at ?? current.started_at ?? null;
    }

    const departments =
      current && current.target_values.length > 0
        ? current.target_values.join(", ")
        : null;

    return ok({
      active: current !== null,
      frozen: current !== null,
      reason: current?.public_message ?? null,
      activatedBy: current?.initiated_by ?? null,
      activatedAt: current?.started_at ?? null,
      frozenBy: current?.initiated_by ?? null,
      frozenAt: current?.started_at ?? null,
      scope: current?.scope_type ?? null,
      departments,
      expiresAt: current?.expires_at ?? null,
      updatedAt,
      rules: rules.map((r) => ({
        id: r.id,
        scopeType: r.scope_type,
        status: r.status,
        message: r.public_message,
        initiatedBy: r.initiated_by,
        approvedBy: r.approved_by,
        expiresAt: r.expires_at,
        startedAt: r.started_at,
      })),
    });
  } catch (err) {
    console.error("admin/lockdown/state GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load lockdown state.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin", "hod", "supervisor"],
});
