// src/app/api/supervisor/route.ts
// GET /api/supervisor/ — supervisor overview backed by real tables:
// public.user_assignments, public.security_shifts and
// public.supervisor_department_feedback (the legacy supervisor_assignments
// table does not exist).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const isAdmin = ctx.auth.role === "admin" || ctx.auth.role === "sysadmin";
    const scopedUserId = isAdmin ? null : ctx.auth.userId;

    const [assignments, shifts, feedback] = await Promise.all([
      query<{
        id: string;
        user_id: string;
        role: string;
        scope_type: string;
        scope_id: string | null;
        status: string;
        valid_from: string;
        valid_until: string | null;
      }>(
        `SELECT id::text AS id, user_id::text AS user_id, role, scope_type, scope_id, status,
                valid_from::text AS valid_from, valid_until::text AS valid_until
           FROM public.user_assignments
          WHERE role = 'supervisor' OR ($1::uuid IS NOT NULL AND user_id = $1::uuid)
          ORDER BY granted_at DESC
          LIMIT 200`,
        [scopedUserId],
      ),
      query<{
        id: string;
        shift_date: string;
        starts_at: string;
        ends_at: string;
        supervisor_id: string;
        status: string;
      }>(
        `SELECT id::text AS id, shift_date::text AS shift_date,
                starts_at::text AS starts_at, ends_at::text AS ends_at,
                supervisor_id::text AS supervisor_id, status
           FROM public.security_shifts
          WHERE ($1::uuid IS NULL OR supervisor_id = $1::uuid)
          ORDER BY starts_at DESC
          LIMIT 50`,
        [scopedUserId],
      ),
      query<{
        id: string;
        supervisor_id: string;
        department_id: string | null;
        ticket_number: string | null;
        subject: string;
        message: string;
        created_at: string;
      }>(
        `SELECT id::text AS id, supervisor_id::text AS supervisor_id, department_id,
                ticket_number, subject, message, created_at::text AS created_at
           FROM public.supervisor_department_feedback
          WHERE ($1::uuid IS NULL OR supervisor_id = $1::uuid)
          ORDER BY created_at DESC
          LIMIT 100`,
        [scopedUserId],
      ),
    ]);

    return ok({
      assignments: assignments.rows,
      shifts: shifts.rows,
      feedback: feedback.rows,
      counts: {
        assignments: assignments.rows.length,
        activeAssignments: assignments.rows.filter((a) => a.status === "active").length,
        shifts: shifts.rows.length,
        feedback: feedback.rows.length,
      },
    });
  } catch (err) {
    console.error("supervisor GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load supervisor data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "admin", "sysadmin"],
});
