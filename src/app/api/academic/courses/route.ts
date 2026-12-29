import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicCourse, CreateCourseInput } from "@/contracts/classes";

interface CourseDbRow {
  code: string;
  title: string;
  branch_code: string;
  regulation_code: string;
  semester_number: number;
  credits: number;
  is_active: boolean;
  effective_from: string;
  effective_to: string | null;
}

function toCourse(r: CourseDbRow): AcademicCourse {
  return {
    code: r.code,
    title: r.title,
    branchCode: r.branch_code,
    regulationCode: r.regulation_code,
    semesterNumber: r.semester_number,
    credits: r.credits,
    isActive: r.is_active,
    effectiveFrom: r.effective_from,
    effectiveTo: r.effective_to,
  };
}

export const GET = withMutationGuard(async (req) => {
  const branch = req.nextUrl.searchParams.get("branch");
  const regulation = req.nextUrl.searchParams.get("regulation");
  const semester = req.nextUrl.searchParams.get("semester");

  let sql = `
    SELECT code, title, branch_code, regulation_code, semester_number, credits, is_active, effective_from, effective_to
    FROM public.academic_courses
    WHERE is_active = TRUE
  `;
  const params: unknown[] = [];

  if (branch) { sql += ` AND branch_code = $${params.length + 1}`; params.push(branch.toUpperCase()); }
  if (regulation) { sql += ` AND regulation_code = $${params.length + 1}`; params.push(regulation.toUpperCase()); }
  if (semester) { sql += ` AND semester_number = $${params.length + 1}`; params.push(parseInt(semester)); }

  sql += ` ORDER BY branch_code, semester_number, code`;

  const res = await query<CourseDbRow>(sql, params);
  return ok(res.rows.map(toCourse));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateCourseInput;

  if (!body.code || !body.title || !body.branchCode || !body.regulationCode || !body.semesterNumber) {
    return fail("VALIDATION_ERROR", "code, title, branchCode, regulationCode, and semesterNumber are required", 400);
  }

  // Verify branch and regulation exist
  const branchCheck = await query(
    `SELECT 1 FROM public.academic_branches WHERE code = $1 AND is_active = TRUE`,
    [body.branchCode.toUpperCase()]
  );
  if (branchCheck.rows.length === 0) {
    return fail("NOT_FOUND", `Branch ${body.branchCode} not found or inactive`, 404);
  }

  const regCheck = await query(
    `SELECT 1 FROM public.academic_regulations WHERE code = $1 AND is_active = TRUE`,
    [body.regulationCode.toUpperCase()]
  );
  if (regCheck.rows.length === 0) {
    return fail("NOT_FOUND", `Regulation ${body.regulationCode} not found or inactive`, 404);
  }

  const { rows } = await query<CourseDbRow>(
    `INSERT INTO public.academic_courses (code, title, branch_code, regulation_code, semester_number, credits, effective_from, effective_to)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING code, title, branch_code, regulation_code, semester_number, credits, is_active, effective_from, effective_to`,
    [
      body.code.toUpperCase(),
      body.title,
      body.branchCode.toUpperCase(),
      body.regulationCode.toUpperCase(),
      body.semesterNumber,
      body.credits ?? 3.0,
      body.effectiveFrom ?? new Date().toISOString().split("T")[0],
      body.effectiveTo ?? null,
    ]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Course already exists", 409);
  }

  // Auto-expand: create class rows for all sections in this branch for the course's semester/year
  // We create classes for all years (1-4) and sections (A-F) in the branch where
  // the semester matches the year progression (semester 1-2 = year 1, etc.)
  await query(
    `INSERT INTO public.classes (department_id, year, section, name, is_active)
     SELECT $1, y.year, s.section,
            $1 || '-' || y.year || s.section,
            TRUE
     FROM generate_series(1, 4) AS y(year)
     CROSS JOIN (VALUES ('A'),('B'),('C'),('D'),('E'),('F')) AS s(section)
     WHERE NOT EXISTS (
       SELECT 1 FROM public.classes c2
       WHERE c2.department_id = $1 AND c2.year = y.year AND c2.section = s.section
     )`,
    [body.branchCode.toUpperCase()]
  );

  return ok(toCourse(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
