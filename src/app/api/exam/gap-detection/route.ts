/**
 * GET /api/exam/gap-detection — connects long absences to upcoming exams
 * for supplies/accommodations determination.
 * 
 * Query params:
 *   days — minimum continuous absence days (default: 3)
 *   examDaysThreshold — days before exam to check (default: 7)
 * 
 * Returns:
 *   - studentsAtExamRisk: Students absent continuously AND with upcoming exam
 *   - absenceDays: Continuous absence days
 *   - upcomingExamDate: Date of next exam
 *   - daysUntilExam: Days until exam
 *   - recommendedAccommodation: What support is needed (supplies, extra time, catch-up session)
 *   - riskLevel: "low" | "medium" | "high"
 */

import type { NextRequest } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
async function examGapDetectionGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const days = Number(req.nextUrl.searchParams.get("days") || 3);
  const examDaysThreshold = Number(req.nextUrl.searchParams.get("examDaysThreshold") || 7);

  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];

  // 1. Get students with 3+ continuous absence ending today
  const { rows: absentStudents } = await query<{
    student_id: string;
    name: string;
    roll: string;
    continuous_absence_days: number;
    first_absence: string;
    last_absence: string;
  }>(
    `WITH student_absence AS (
      SELECT u.id AS student_id, u.name, u.unique_id AS roll,
             MIN(CASE WHEN r.status = 'absent' THEN r.date END) AS first_absence,
             MAX(CASE WHEN r.status = 'absent' THEN r.date END) AS last_absence,
             COUNT(CASE WHEN r.status = 'absent' THEN 1 END) AS absence_count
      FROM public.users u
      JOIN public.attendance_records r ON r.person_id = u.id
      WHERE r.date BETWEEN ($1::date - INTERVAL '${days} days') AND $1::date
        AND r.status = 'absent'
      GROUP BY u.id, u.name, u.unique_id
      HAVING COUNT(CASE WHEN r.status = 'absent' THEN 1 END) >= $2
    )
    SELECT student_id, name, roll,
           absence_count AS continuous_absence_days,
           first_absence, last_absence
    FROM student_absence
    ORDER BY absence_count DESC`,
    [todayStr, days]
  );

  // 2. Get upcoming exams within threshold days
  // exam_day_state only carries (day, access_state, updated_by, updated_at);
  // there is no exam_type/academic_year/term here, so report the day + state.
  const { rows: upcomingExams } = await query<{
    exam_type: string;
    academic_year: number;
    term: string | null;
    exam_date: string;
    access_state: string;
  }>(
    `SELECT 'exam' AS exam_type, 0 AS academic_year, NULL::text AS term,
            day::text AS exam_date,
            access_state
       FROM public.exam_day_state
      WHERE day BETWEEN $1::date AND ($1::date + ${examDaysThreshold})::date
      ORDER BY day ASC`,
    [todayStr]
  );

  // 3. Build exam gap detection results
  const studentsAtExamRisk = absentStudents.map((student) => {
    const nearestExam = upcomingExams.length > 0 ? upcomingExams[0] : null;
    const daysUntilExam = nearestExam
      ? Math.ceil((new Date(nearestExam.exam_date).getTime() - today.getTime()) / (86400 * 1000))
      : null;

    // Determine accommodation based on absence duration + exam proximity
    let recommendedAccommodation = "";
    let riskLevel: "low" | "medium" | "high" = "low";

    if (student.continuous_absence_days >= 7) {
      riskLevel = "high";
      recommendedAccommodation = "catch-up session + extended supplies + possible exam deferral";
    } else if (student.continuous_absence_days >= 5) {
      riskLevel = "medium";
      recommendedAccommodation = "supplementary notes + extra supplies";
    } else if (student.continuous_absence_days >= 3 && nearestExam) {
      riskLevel = "medium";
      recommendedAccommodation = "class notes + standard supplies";
    } else if (student.continuous_absence_days >= 3) {
      riskLevel = "low";
      recommendedAccommodation = "class notes";
    }

    if (daysUntilExam !== null && daysUntilExam <= examDaysThreshold && student.continuous_absence_days >= 3) {
      riskLevel = "high";
      recommendedAccommodation += " + immediate exam accommodation";
    }

    return {
      ...student,
      upcomingExamDate: nearestExam?.exam_date || null,
      daysUntilExam,
      recommendedAccommodation,
      riskLevel,
    };
  });

  return new Response(JSON.stringify({
    studentsAtExamRisk,
    totalStudents: studentsAtExamRisk.length,
    daysChecked: days,
    examDaysThreshold,
    upcomingExams: upcomingExams.length,
    generatedAt: new Date().toISOString(),
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(examGapDetectionGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});