// /api/hod/classes
// GET — HOD's class list: every active class in the HOD's department, with
// today's session state (live / ended / not started) and a roster size.
// Feeds the HOD classes list page and the "All Classes" link that the
// class-attendance drill-down (/hod/classes/[id]/attendance) navigates back to.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface ClassListRow {
  id: string;
  name: string | null;
  year: number;
  section: string;
  program: string | null;
  room_number: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  capacity: number | null;
  roster_size: number | null;
  session_state: string | null;
}

async function implGet(
  _req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD or admin role required", 403);
  }

  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  const deptClause =
    !isPrivileged && auth.role === "hod" && auth.departmentId
      ? "AND c.department_id = $1"
      : "";
  const deptParams: unknown[] =
    !isPrivileged && auth.role === "hod" && auth.departmentId
      ? [auth.departmentId]
      : [];

  const { rows } = await query<ClassListRow>(
    `SELECT
       c.id, c.name, c.year, c.section, c.program, c.room_number,
       c.class_teacher_id AS teacher_id, u.name AS teacher_name, c.capacity,
       (SELECT COUNT(*) FROM public.student_details sd
         WHERE LOWER(sd.year::text) = LOWER(c.year::text)
           AND LOWER(sd.section) = LOWER(c.section)
       )::int AS roster_size,
       (
         SELECT CASE WHEN COUNT(*) > 0 THEN 'live' ELSE 'ended' END
         FROM public.class_session_markers cs
         WHERE cs.class_id = c.id AND cs.session_date = CURRENT_DATE
       ) AS session_state,
       NULL AS next_session_at
     FROM public.classes c
     LEFT JOIN public.users u ON u.id = c.class_teacher_id
     WHERE c.is_active = true ${deptClause}
     ORDER BY c.year, c.section
     LIMIT 500`,
    deptParams,
  );

  return ok({
    role: auth.role,
    department: isPrivileged ? null : auth.departmentId ?? null,
    classes: rows.map((r) => ({
      id: r.id,
      name: r.name ?? `${r.year}${r.section}`,
      year: r.year,
      section: r.section,
      program: r.program,
      room: r.room_number,
      teacherId: r.teacher_id,
      teacherName: r.teacher_name,
      capacity: r.capacity,
      rosterSize: r.roster_size,
      sessionState: r.session_state ?? "not_started",
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/classes",
  auth: "user",
  requiredRole: ["hod", "dean", "principal", "vice_principal", "supervisor", "admin", "sysadmin"],
});
