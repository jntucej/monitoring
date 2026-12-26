/**
 * GET /api/students/weekly-attendance — weekly attendance calendar with daily records
 * 
 * Query params:
 *   daysBack — number of days back to look (default: 7)
 *   filterRole — filter by role (student, faculty, staff, hod)
 *   filterStatus — filter by status (present, absent, late, excused)
 * 
 * Returns:
 *   - students: Array of students with weekly attendance records
 *   - weekly_stats: summary stats for the week
 *   - week_range: start/end date of the week
 */
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function weeklyAttendanceGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const daysBack = Number(req.nextUrl.searchParams.get("daysBack") || 7);
  const filterRole = req.nextUrl.searchParams.get("filterRole") || null;
  const filterStatus = req.nextUrl.searchParams.get("filterStatus") || null;

  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - daysBack);
  const startStr = startDate.toISOString().split("T")[0];
  const todayStr = today.toISOString().split("T")[0];

  // Get students with attendance records
  const { rows: students } = await query<{
    student_id: string;
    name: string;
    roll: string;
    role: string | null;
    hostel_block: string | null;
    present_count: number;
    absent_count: number;
    daily_records: Array<{
      date: string;
      day_of_week: string;
      status: string;
      hours_spent: number | null;
      class_name: string | null;
      period_no: string | null;
    }>;
  }>(
    `WITH student_attendance AS (
      SELECT u.id AS student_id,
             u.name,
             u.unique_id AS roll,
             u.role,
             u.hostel_block,
             COUNT(CASE WHEN r.status = 'present' THEN 1 END) AS present_count,
             COUNT(CASE WHEN r.status = 'absent' THEN 1 END) AS absent_count
      FROM public.users u
      JOIN public.attendance_records r ON r.person_id = u.id
      WHERE r.date BETWEEN $1::date AND $2::date
      GROUP BY u.id, u.name, u.unique_id, u.role, u.hostel_block
    ),
    daily AS (
      SELECT r.person_id AS student_id,
             r.date AS date,
             r.date AS day_of_week,
             r.status,
             NULL::numeric AS hours_spent,
             NULL::text AS class_name,
             NULL::text AS period_no
      FROM public.attendance_records r
      WHERE r.date BETWEEN $1::date AND $2::date
    )
    SELECT s.student_id, s.name, s.roll, s.role, s.hostel_block,
           s.present_count, s.absent_count,
           COALESCE((
             SELECT jsonb_agg(jsonb_build_object(
               'date', d.date,
               'day_of_week', to_char(d.date::date, 'Mon'),
               'status', d.status,
               'hours_spent', d.hours_spent,
               'class_name', d.class_name,
               'period_no', d.period_no
             ))
             FROM daily d WHERE d.student_id = s.student_id
           ), '[]'::jsonb) AS daily_records
    FROM student_attendance s
    WHERE ($3::text IS NULL OR s.role = $3::text)
    ORDER BY s.present_count DESC
    LIMIT 200`,
    [startStr, todayStr, filterRole]
  );

  // Apply status filter if needed
  let filtered = students;
  if (filterStatus) {
    filtered = students.filter((s: any) => {
      return s.daily_records?.some((r: any) => r.status === filterStatus);
    });
  }

  return new Response(JSON.stringify({
    students: filtered || [],
    week_range: { start_date: startStr, end_date: todayStr },
    total_students: filtered?.length || 0,
    generated_at: new Date().toISOString(),
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(weeklyAttendanceGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});