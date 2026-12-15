import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

/**
 * GET /api/admin/class-assignments
 * Returns every class with its department, year, section, class teacher,
 * faculty assignment count, enrollment count, and audit fields.
 * Optional query: ?department=CSE&year=3&active=true
 */
export const GET = withApiChain(async (req: NextRequest, { auth }) => {
  try {
    const sp = req.nextUrl.searchParams;
    const dept = sp.get("department");
    const year = sp.get("year");
    const active = sp.get("active") !== "false";

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (active) conditions.push("c.is_active = true");
    if (dept) { params.push(dept); conditions.push(`c.department_id = $${params.length}`); }
    if (year) { params.push(parseInt(year, 10)); conditions.push(`c.year = $${params.length}`); }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await query<{
      id: string;
      department_id: string;
      year: number;
      section: string;
      name: string | null;
      class_teacher_id: string | null;
      class_teacher_name: string | null;
      room_number: string | null;
      capacity: number | null;
      is_active: boolean;
      created_by: string | null;
      created_by_name: string | null;
      last_modified_by: string | null;
      last_modified_by_name: string | null;
      created_at: string;
      updated_at: string;
      faculty_assignment_count: number;
      enrolled_count: number;
    }>(
      `SELECT c.id, c.department_id, c.year, c.section, c.name,
              c.class_teacher_id, ct.name AS class_teacher_name,
              c.room_number, c.capacity, c.is_active,
              c.created_by, cb.name AS created_by_name,
              c.last_modified_by, lm.name AS last_modified_by_name,
              c.created_at, c.updated_at,
              (SELECT COUNT(*)::int FROM public.faculty_assignments fa WHERE fa.class_id = c.id) AS faculty_assignment_count,
              (SELECT COUNT(*)::int FROM public.student_details sd WHERE sd.class_id = c.id) AS enrolled_count
         FROM public.classes c
         LEFT JOIN public.users ct ON ct.id = c.class_teacher_id
         LEFT JOIN public.users cb ON cb.id = c.created_by
         LEFT JOIN public.users lm ON lm.id = c.last_modified_by
        ${where}
        ORDER BY c.department_id, c.year, c.section`,
      params
    );

    return ok(rows);
  } catch (e) {
    console.error("[admin/class-assignments] error:", e);
    return fail("INTERNAL_ERROR", "Failed to load class assignments", 500);
  }
}, {
  route: "/api/admin/class-assignments",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod"],
  rateLimit: { keyPrefix: "admin-class-assignments", maxRequests: 60, windowMs: 60_000 },
});
