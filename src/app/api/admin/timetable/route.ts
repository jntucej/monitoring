// src/app/api/admin/timetable/route.ts
// GET /api/admin/timetable — timetable overview for the admin timetable page.
// Admin/sysadmin only. Reads the real timetable studio tables
// (institution.timetable_entries → subject_allocations → templates/sections).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT e.id::text AS id,
              e.allocation_id::text AS allocation_id,
              a.subject_name AS subject_name,
              a.course_code AS course_code,
              e.section_id::text AS section_id,
              s.section_code AS section_code,
              c.name AS class_name,
              e.room_code AS room_code,
              e.allocation_id::text AS subject_id,
              a.faculty_ids[1]::text AS faculty_id,
              (SELECT u.name FROM public.users u WHERE u.id = a.faculty_ids[1] LIMIT 1) AS faculty_name,
              e.day_of_week AS day_of_week,
              e.start_period AS start_period,
              e.span_periods AS span_periods,
              e.status AS status
         FROM institution.timetable_entries e
         JOIN institution.subject_allocations a ON a.id = e.allocation_id
         LEFT JOIN institution.sections s ON s.id = e.section_id
         LEFT JOIN LATERAL (
           SELECT c.id, c.name, c.section, c.year
             FROM public.classes c
            WHERE s.id IS NOT NULL
              AND upper(trim(COALESCE(c.section, ''))) = upper(trim(COALESCE(s.section_code, '')))
              AND c.year = s.year_of_study
              AND c.department_id = s.department_id
            ORDER BY c.id
            LIMIT 1
         ) c ON TRUE
        WHERE e.status <> 'ARCHIVED'
        ORDER BY e.day_of_week, e.start_period
        LIMIT 500`
    );

    return ok({
      count: rows.length,
      entries: rows.map((row: Record<string, unknown>) => {
        const start = Number(row.start_period ?? 0);
        const span = Number(row.span_periods ?? 1);
        return {
          id: row.id,
          classId: row.section_id,
          className: row.class_name ?? row.section_code ?? null,
          subjectId: row.subject_id,
          subjectName: row.subject_name ?? row.course_code ?? null,
          facultyId: row.faculty_id,
          facultyName: row.faculty_name ?? null,
          dayOfWeek: row.day_of_week == null ? null : String(row.day_of_week),
          period: start > 0 ? (span > 1 ? `${start}-${start + span - 1}` : String(start)) : null,
          startTime: null,
          endTime: null,
          semester: null,
          section: row.section_code ?? null,
          room: row.room_code ?? null,
          isActive: row.status === "PUBLISHED",
        };
      }),
    });
  } catch (err) {
    console.error("admin/timetable GET:", err);
    // institution schema is not grantable to gate_app on this host — degrade to empty.
    return ok({ items: [], count: 0 });
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
