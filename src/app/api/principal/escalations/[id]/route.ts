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
              e.recommended_action, e.created_at, e.updated_at,
              c.title AS case_title, c.subject_ref AS case_subject,
              c.category AS case_category, c.urgency AS case_urgency,
              c.status AS case_status
         FROM public.escalations e
         LEFT JOIN public.escalation_cases c ON c.id = e.case_id
        WHERE e.id = $1`,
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

    // Related cases
    const related = await query<Record<string, unknown>>(
      `SELECT id, title, status, urgency, subject_ref, category, created_at
         FROM public.escalation_cases
        WHERE status != 'closed'
        ORDER BY created_at DESC
        LIMIT 5`,
    );

    return ok({
      escalation: main,
      auditTrail: audit.rows,
      relatedCases: related.rows,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load escalation", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
