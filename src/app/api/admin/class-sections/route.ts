import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/middleware/authorization";

/**
 * POST /api/admin/class-sections
 * Create a new class_section AND a matching classes row (department/year/section)
 * so that timetable + attendance + scope all share the same identity.
 * Body:
 *   academic_year: "2026-27"
 *   regulation_code: "JJR23"
 *   program_code: "B_TECH"
 *   branch_code: "CSE"
 *   year_of_study: 3
 *   semester_no: 5
 *   section_name: "A"
 *   home_room_code?: string
 *   standard_strength?: number
 *   max_strength?: number
 *   class_in_charge_id?: string (UUID faculty)
 *   hod_id?: string (UUID)
 */
export const POST = withMutationGuard(
  withApiChain(async (req: NextRequest, { auth }) => {
    const body = await req.json().catch(() => null);
    if (!body) return fail("INVALID_BODY", "Request body must be JSON", 400);

    const {
      academic_year,
      regulation_code,
      program_code,
      branch_code,
      year_of_study,
      semester_no,
      section_name,
      home_room_code,
      standard_strength = 60,
      max_strength = 80,
      class_in_charge_id,
      hod_id,
    } = body;

    // Basic validation
    if (!academic_year || !regulation_code || !program_code || !branch_code || !year_of_study || !semester_no || !section_name) {
      return fail("VALIDATION", "Missing required fields", 400);
    }

    // Map branch_code -> department_id for classes table
    const department_id = branch_code;

    // 1) Create or get the classes row (department, year, section)
    let classRow: { id: string } | null = null;
    try {
      const { rows } = await query<{ id: string }>(
        `INSERT INTO public.classes (department_id, year, section, name, class_teacher_id, room_number, capacity, is_active, created_by, last_modified_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $8)
         ON CONFLICT (department_id, year, section) DO UPDATE SET
           room_number = EXCLUDED.room_number,
           capacity = EXCLUDED.capacity,
           class_teacher_id = EXCLUDED.class_teacher_id,
           last_modified_by = EXCLUDED.last_modified_by
         RETURNING id`,
        [department_id, year_of_study, section_name, `${branch_code}-${year_of_study}${section_name}`, class_in_charge_id ?? null, home_room_code ?? null, max_strength, auth.userId]
      );
      classRow = rows[0];
    } catch (e) {
      console.error("[admin/class-sections] classes upsert failed:", e);
      return fail("DB_ERROR", "Could not create class", 500);
    }

    // 2) Create the class_section linked to that class_id
    let sectionRow: { section_id: string } | null = null;
    try {
      const { rows } = await query<{ section_id: string }>(
        `INSERT INTO public.class_sections (
            tenant_id, institution_id, academic_year, regulation_code, program_code,
            branch_code, year_of_study, semester_no, section_name,
            home_room_code, standard_strength, max_strength,
            auto_split_on_overflow, class_in_charge_id, hod_id, is_active
         ) VALUES (
            '00000000-0000-0000-0000-000000000000'::uuid,
            '00000000-0000-0000-0000-000000000000'::uuid,
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, true, $11, $12, true
         )
         ON CONFLICT (tenant_id, institution_id, academic_year, branch_code, year_of_study, semester_no, section_name) DO NOTHING
         RETURNING section_id`,
        [academic_year, regulation_code, program_code, branch_code, year_of_study, semester_no, section_name, home_room_code ?? null, standard_strength, max_strength, class_in_charge_id ?? null, hod_id ?? null]
      );
      sectionRow = rows[0] ?? null;
      // If conflict (section already exists), fetch its ID
      if (!sectionRow) {
        const { rows } = await query<{ section_id: string }>(
          `SELECT section_id FROM public.class_sections
           WHERE tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
             AND academic_year = $1 AND branch_code = $2 AND year_of_study = $3
             AND semester_no = $4 AND section_name = $5`,
          [academic_year, branch_code, year_of_study, semester_no, section_name]
        );
        sectionRow = rows[0] ?? null;
      }
    } catch (e) {
      console.error("[admin/class-sections] class_sections insert failed:", e);
      return fail("DB_ERROR", "Could not create section", 500);
    }

    await logAuditEvent("CLASS_SECTION_CREATED", auth.userId, {
      sectionId: sectionRow?.section_id,
      classId: classRow?.id,
      academic_year,
      branch_code,
      year_of_study,
      section_name,
    });

    return ok({
      classId: classRow?.id,
      sectionId: sectionRow?.section_id,
      message: "Class section created and linked to classes row",
    });
  }, {
    route: "/api/admin/class-sections",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: { keyPrefix: "admin-class-sections", maxRequests: 20, windowMs: 60_000 },
  })
);
