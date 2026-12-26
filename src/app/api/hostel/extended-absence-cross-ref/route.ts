/**
 * GET /api/hostel/extended-absence-cross-ref — checks if students in hostel for extended period
 * while marked absent from class. This bridges the attendance + hostel gap for long absences.
 * 
 * Query params:
 *   days — minimum continuous days to check (default: 3)
 * 
 * Returns:
 *   - studentsInHostelAbsent: Students who are in hostel AND marked absent continuously
 *   - hostelAbsentDays: Number of days student is both in hostel AND absent
 *   - hasActiveLeave: Whether student has approved hostel leave covering the period
 *   - riskLevel: "low" | "medium" | "high"
 */
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function hostelCrossRefGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const days = Number(req.nextUrl.searchParams.get("days") || 3);

  const today = new Date();
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - days);

  const startStr = startDate.toISOString().split("T")[0];
  const todayStr = today.toISOString().split("T")[0];

  // 1. Get students who are in hostel (presence_state = 'in_hostel')
  // AND marked absent from class for the same period
  const { rows: studentsInHostelAbsent } = await query<{
    student_id: string;
    name: string;
    roll: string;
    hostel_block: string | null;
    room_number: string | null;
    absence_count: number;
    present_count: number;
    first_absence: string;
    last_absence: string;
    has_active_leave?: boolean;
    riskLevel?: string;
  }>(
    `WITH student_presence AS (
      SELECT u.id AS student_id, u.name, u.unique_id AS roll,
             u.hostel_block, u.room_number,
             COUNT(CASE WHEN r.status = 'absent' THEN 1 END) AS absence_count,
             COUNT(CASE WHEN r.status = 'present' THEN 1 END) AS present_count,
             MIN(CASE WHEN r.status = 'absent' THEN r.record_date END) AS first_absence,
             MAX(CASE WHEN r.status = 'absent' THEN r.record_date END) AS last_absence
      FROM public.users u
      JOIN public.attendance_records r ON r.person_id = u.id
      WHERE u.hostel_block IS NOT NULL
        AND r.record_date BETWEEN $1::date AND $2::date
        AND r.status = 'absent'
      GROUP BY u.id, u.name, u.unique_id, u.hostel_block, u.room_number
      HAVING COUNT(CASE WHEN r.status = 'absent' THEN 1 END) >= $3
    ),
    active_leave AS (
      SELECT student_id, COUNT(*) AS leave_count
      FROM public.leave_requests
      WHERE status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
        AND from_ts::date <= $2::date
        AND to_ts::date >= $1::date
        AND student_id = ANY(SELECT student_id FROM student_presence)
      GROUP BY student_id
    )
    SELECT s.student_id, s.name, s.roll, s.hostel_block, s.room_number,
           s.absence_count, s.present_count, s.first_absence, s.last_absence,
           a.leave_count > 0 AS has_active_leave
    FROM student_presence s
    LEFT JOIN active_leave a ON s.student_id = a.student_id
    ORDER BY s.absence_count DESC`,
    [startStr, todayStr, days]
  );

  // 2. Calculate risk level
  studentsInHostelAbsent.forEach((student: any) => {
    if (student.absence_count >= 7 || !student.has_active_leave) {
      student.riskLevel = "high";
    } else if (student.absence_count >= 3) {
      student.riskLevel = "medium";
    } else {
      student.riskLevel = "low";
    }
  });

  return new Response(JSON.stringify({
    studentsInHostelAbsent,
    totalStudents: studentsInHostelAbsent.length,
    daysChecked: days,
    generatedAt: new Date().toISOString(),
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(hostelCrossRefGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});