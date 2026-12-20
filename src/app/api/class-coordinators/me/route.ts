// src/app/api/class-coordinators/me/route.ts
// GET /api/class-coordinators/me — the caller's own active coordinator
// appointments (scope_type='class'). A student is a CR/ICR iff this returns
// at least one row. Staff use the multi-class target lane, not this check.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const allowed = ["faculty", "hod", "vice_principal", "admin", "sysadmin", "student"];
  if (!allowed.includes(auth.role)) {
    return fail("FORBIDDEN", "Not permitted to view coordinators", 403);
  }
  const { rows } = await query<{
    id: string;
    studentId: string;
    scopeId: string;
    status: string;
    appointmentType: string;
    representativeType: string;
    constituency: string | null;
    validFrom: string;
    validTo: string;
    name?: string;
  }>(
    `SELECT r.id, r.student_id AS "studentId", r.scope_id AS "scopeId",
            r.status, COALESCE(r.appointment_type,'appointed') AS "appointmentType",
            COALESCE(r.representative_type,'CR') AS "representativeType",
            r.constituency,
            r.valid_from::text AS "validFrom", r.valid_to::text AS "validTo",
            u.name
       FROM public.student_representatives r
       JOIN public.users u ON u.id = r.student_id
      WHERE r.student_id = $1::uuid AND r.scope_type = 'class'
        AND r.status = 'active' AND r.valid_to >= CURRENT_DATE
      ORDER BY r.representative_type, r.constituency NULLS FIRST`,
    [auth.userId],
  );
  return ok({ coordinators: rows });
}

export const GET = withAuthorization(implGet, {});
