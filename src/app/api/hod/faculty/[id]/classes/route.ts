// /api/hod/faculty/[id]/classes
// GET — HOD drill-down: all classes a specific faculty member teaches
// in the HOD's department, with per-class attendance stats.
//
// Lets the HOD answer: "What is Dr. X teaching this week, and how is
// attendance looking across those classes?"

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface FacClass {
  classId: string;
  name: string | null;
  section: string;
  year: number;
  room: string | null;
  subjects: string[];
  studentCount: number;
  todayMarked: number;
  todayTotal: number;
}

async function implGet(_req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const { auth } = ctx;
  const segments = _req.nextUrl.pathname.split("/").filter(Boolean);
  const facultyId = decodeURIComponent(segments[segments.length - 2] ?? "");

  if (!facultyId) return fail("VALIDATION_ERROR", "facultyId missing", 400);

  // Verify faculty exists and is in one of the caller's departments
  // (M:1 — an HOD may chair multiple; home code + junction rows).
  const { rows: [fac] } = await query<{ id: string; name: string | null; department_id: string | null }>(
    `SELECT id, name, department_id FROM public.users WHERE id = $1::uuid AND role = 'faculty' LIMIT 1`,
    [facultyId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  if (!fac) return fail("NOT_FOUND", "Faculty not found", 404);
  if (auth.role === "hod" && auth.departmentId && fac.department_id !== auth.departmentId) {
    // Multi-dept HOD: check the junction table before denying.
    const { rows: extraDepts } = await query<{ department_id: string }>(
      `SELECT DISTINCT department_id FROM user_departments WHERE user_id = $1::uuid`,
      [auth.userId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { department_id: string }[] }; });
    const effective = new Set([auth.departmentId, ...extraDepts.map((r) => r.department_id)]);
    if (!(fac.department_id && effective.has(fac.department_id))) {
      return fail("FORBIDDEN", "Faculty is outside your departments", 403);
    }
  }

  // Get all classes this faculty teaches (as class_teacher or subject_faculty)
  const { rows: classes } = await query<{
    id: string;
    name: string | null;
    section: string;
    year: number;
    room_number: string | null;
  }>(
    `SELECT c.id, c.name, c.section, c.year, c.room_number
       FROM public.classes c
      WHERE (c.class_teacher_id = $1)
        OR EXISTS (
          SELECT 1 FROM public.faculty_assignments fa
           WHERE fa.class_id = c.id AND fa.faculty_id = $1 AND fa.is_active
        )
        AND c.is_active = TRUE
      ORDER BY c.year, c.section
      LIMIT 50`,
    [facultyId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  // For each class, count students and today's marked
  const out: FacClass[] = await Promise.all(
    classes.map(async (c) => {
      const studentCount = await query<{ n: number }>(
        `SELECT COUNT(*)::int AS n
           FROM public.student_details sd
           JOIN public.users u ON u.id = sd.user_id
          WHERE u.role = 'student' AND u.department_id = $1
            AND u.year = $2 AND u.section = $3`,
        [fac.department_id ?? "", c.year, c.section],
      ).then((r) => r.rows[0]?.n ?? 0).catch(() => 0);

      const todayStats = await query<{ marked: number; total: number }>(
        `SELECT COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present')::int AS marked,
                COUNT(*)::int AS total
           FROM public.attendance_records ar
           JOIN public.users u ON u.id = ar.person_id
          WHERE ar.meta->>'class_id' = $1::text
            AND ar.date = CURRENT_DATE
            AND u.department_id = $2`,
        [c.id, fac.department_id ?? ""],
      ).then((r) => ({ marked: r.rows[0]?.marked ?? 0, total: r.rows[0]?.total ?? 0 }))
        .catch(() => ({ marked: 0, total: 0 }));

      return {
        classId: c.id,
        name: c.name,
        section: c.section,
        year: c.year,
        room: c.room_number,
        subjects: [],
        studentCount,
        todayMarked: todayStats.marked,
        todayTotal: todayStats.total,
      };
    }),
  );

  return ok({
    facultyId,
    facultyName: fac.name ?? null,
    classes: out,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/faculty/[id]/classes",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin", "principal", "vice_principal"],
});
