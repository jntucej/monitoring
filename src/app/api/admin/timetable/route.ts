// src/app/api/admin/timetable/route.ts
// GET /api/admin/timetable — timetable overview for admin composite modules.
// Admin/sysadmin only. Reads from public.timetable_entries and related tables.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT t.id, t.class_id, c.name as class_name, t.subject_id,
              s.name as subject_name, t.faculty_id, f.full_name as faculty_name,
              t.day_of_week, t.period, t.start_time, t.end_time,
              t.academic_year_id, t.semester, t.section, t.room, t.is_active
       FROM public.timetable_entries t
       LEFT JOIN public.classes c ON c.id = t.class_id
       LEFT JOIN public.subjects s ON s.id = t.subject_id
       LEFT JOIN public.faculty f ON f.id = t.faculty_id
       WHERE t.is_active = true
       ORDER BY t.day_of_week, t.period
       LIMIT 500`
    ).catch((err) => {
      log.error({ msg: "admin.timetable.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    return ok({
      count: rows.length,
      entries: rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        classId: row.class_id,
        className: row.class_name,
        subjectId: row.subject_id,
        subjectName: row.subject_name,
        facultyId: row.faculty_id,
        facultyName: row.faculty_name,
        dayOfWeek: row.day_of_week,
        period: row.period,
        startTime: row.start_time,
        endTime: row.end_time,
        academicYearId: row.academic_year_id,
        semester: row.semester,
        section: row.section,
        room: row.room,
        isActive: row.is_active,
      })),
    });
  } catch (err) {
    console.error("admin/timetable GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load timetable.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
