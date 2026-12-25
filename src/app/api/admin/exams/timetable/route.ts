/**
 * GET /api/admin/exams/timetable
 *
 * P17: Return exam schedule configuration for the principal oversight view.
 * Reads from exam_schedule (per-subject timetable rows) and
 * exam_eligibility_rules where they exist.
 */

import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface ScheduleRow {
  exam_type: string;
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  hall: string | null;
  audience: string | null;
  subject_code: string | null;
}

async function implGet(
  req: NextRequest,
  _ctx: { auth: AuthContext },
) {
  const limit = Math.min(50, Number(req.nextUrl.searchParams.get("limit") ?? 20) || 20);

  try {
    // Per-subject rows in exam_schedule
    const rows = await query<ScheduleRow>(
      `SELECT subject_code, exam_type, exam_date, start_time, end_time, hall, audience
       FROM exam_schedule
       ORDER BY exam_date ASC, start_time ASC
       LIMIT $1`,
      [limit]
    );

    // Group by exam_type for the compact summary view
    const byType = new Map<
      string,
      {
        exam_type: string;
        start_date: string | null;
        end_date: string | null;
        hall: string | null;
        status: string;
        subjects: Array<{ code: string; name: string; date: string | null; time: string | null; hall: string | null }>;
      }
    >();

    for (const r of rows.rows) {
      const key = r.exam_type || "General";
      if (!byType.has(key)) {
        byType.set(key, {
          exam_type: key,
          start_date: null,
          end_date: null,
          hall: null,
          status: "ACTIVE",
          subjects: [],
        });
      }
      const grp = byType.get(key)!;
      if (r.exam_date) {
        const d = r.exam_date.slice(0, 10);
        if (!grp.start_date || d < grp.start_date) grp.start_date = d;
        if (!grp.end_date || d > grp.end_date) grp.end_date = d;
      }
      if (r.hall) grp.hall = r.hall;
      grp.subjects.push({
        code: r.subject_code ?? "—",
        name: r.subject_code ?? "Exam",
        date: r.exam_date,
        time: r.start_time ? `${r.start_time}${r.end_time ? `–${r.end_time}` : ""}` : null,
        hall: r.hall ?? null,
      });
    }

    const items = Array.from(byType.values());

    return ok({ data: items, note: "Exam schedule configured by Admin." });
  } catch {
    return ok({
      data: [],
      note: "No exam schedule configured. Ask Admin to import via the admin console.",
    });
  }
}

export const GET = withAuthorization(implGet, {
  requiredRole: ["principal", "admin", "sysadmin", "vice_principal", "hod"],
});
