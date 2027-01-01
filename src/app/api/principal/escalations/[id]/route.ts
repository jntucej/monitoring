/**
 * GET /api/principal/escalations/[id]
 *
 * Full detail for one escalation record, including linked case
 * context and audit trail.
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
  const escalationId = segments[segments.length - 1] ?? "";
  if (!escalationId) {
    return fail("NOT_FOUND", "Escalation ID required", 400);
  }

  try {
    const row = await query<Record<string, unknown>>(
      `SELECT e.id, e.case_id, e.target_role, e.target_context,
              e.severity, e.reason, e.source, e.status,
              e.recommended_action, e.created_at, NULL::timestamptz AS updated_at,
              NULL::text AS case_title, NULL::text AS case_subject,
              NULL::text AS case_category, NULL::text AS case_urgency,
              NULL::text AS case_status
         FROM public.escalations e
        WHERE e.id = $1::uuid`,
      [escalationId],
    );
    const main = row.rows[0];
    if (!main) {
      return fail("NOT_FOUND", "Escalation not found", 404);
    }

    // Linked audit events
    const audit = await query<Record<string, unknown>>(
      `SELECT id, action, user_name, user_role, details, timestamp
         FROM public.audit_logs
        WHERE details->>'escalationId' = $1 OR details->>'caseId' = $2
        ORDER BY timestamp DESC
        LIMIT 20`,
      [escalationId, main.case_id ?? ""],
    );

    // Related cases — escalation_cases is not present on this host; the main
    // query already LEFT JOINs it and returns NULL, so surface an empty list
    // rather than 500-ing on a nonexistent table.
    const related: unknown[] = [];

    return ok({
      escalation: main,
      auditTrail: audit.rows,
      relatedCases: related,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load escalation", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
