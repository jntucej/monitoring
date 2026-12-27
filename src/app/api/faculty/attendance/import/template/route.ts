// GET /api/faculty/attendance/import/template
// Returns a downloadable CSV template pre-filled with the selected class's
// student roll numbers.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

const FACULTY_ROLES = new Set([
  "faculty", "hod", "deputy_warden", "oie", "exam_superintendent",
  "vice_principal", "principal", "admin", "sysadmin", "supervisor", "dean",
]);

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!FACULTY_ROLES.has(auth.role)) {
    return fail("FORBIDDEN", "Only faculty members can download templates", 403);
  }

  const classId = req.nextUrl.searchParams.get("classId");
  if (!classId) {
    return fail("VALIDATION_ERROR", "classId query parameter is required", 400);
  }

  // Scope guard
  const { rows: allowed } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.classes c
      WHERE c.id = $1::uuid
        AND (
          c.class_teacher_id = $2
          OR EXISTS (
            SELECT 1 FROM public.faculty_assignments fa
             WHERE fa.class_id = c.id AND fa.faculty_id = $2 AND fa.is_active
          )
        )
      LIMIT 1`,
    [classId, auth.userId],
  );
  if (allowed.length === 0) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  const { rows } = await query<{ roll: string; name: string }>(
    `SELECT u.unique_id AS roll, u.name
       FROM public.student_profiles sp
       JOIN public.users u ON u.id = sp.person_id
      WHERE sp.class_id = $1
      ORDER BY u.unique_id`,
    [classId],
  );

  const lines = ["roll,date,status,period"];
  const today = new Date().toISOString().slice(0, 10);
  for (const r of rows) {
    lines.push(`${r.roll},${today},present,1`);
  }

  const csv = lines.join("\n");
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="attendance-template-${classId.slice(0, 8)}.csv"`,
    },
  });
}

export const GET = withAuthorization(implGet);
