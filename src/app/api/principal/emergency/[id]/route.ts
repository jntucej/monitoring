/**
 * GET /api/principal/emergency/[id]
 *
 * Full detail for one emergency command record, including the
 * full history of commands for the same scope.
 */

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const emergencyId = segments[segments.length - 1] ?? "";
  if (!emergencyId) {
    return fail("NOT_FOUND", "Command ID required", 400);
  }

  try {
    const row = await query<Record<string, unknown>>(
      `SELECT id, state, review_status, actor_role, reason,
              created_at, NULL::timestamptz AS updated_at, scopes
         FROM public.emergency_commands
        WHERE id = $1`,
      [emergencyId],
    );
    const main = row.rows[0];
    if (!main) {
      return fail("NOT_FOUND", "Emergency command not found", 404);
    }

    // Recent commands for context
    const recent = await query<Record<string, unknown>>(
      `SELECT id, state, review_status, actor_role, reason, created_at
         FROM public.emergency_commands
        ORDER BY created_at DESC
        LIMIT 10`,
    );

    // Related audit events
    const audit = await query<Record<string, unknown>>(
      `SELECT id, action, user_name, user_role, details, timestamp
         FROM public.audit_logs
        WHERE action ILIKE '%emergency%' OR action ILIKE '%lockdown%'
        ORDER BY timestamp DESC
        LIMIT 20`,
    );

    return ok({
      command: main,
      recentCommands: recent.rows,
      auditTrail: audit.rows,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load emergency command", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
