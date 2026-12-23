/**
 * GET /api/students/extended-absence — detects students with 3+ day continuous absence
 * 
 * Query params:
 *   days — minimum continuous absence days (default: 3)
 *   includeHostelCheck — whether to cross-reference with hostel leave (default: true)
 *   includeExamCheck — whether to check against upcoming exams (default: false)
 *   examDaysThreshold — days before exam to check (default: 7)
 * 
 * Returns: 
 *   - absentStudents: Array of students with continuous absence records
 *   - continuousAbsenceDays: Number of continuous days absent for each student
 *   - hostelCrossRef: Whether student has active hostel leave covering the absence
 *   - examRisk: Whether student misses upcoming exam(s)
 *   - riskLevel: "low" | "medium" | "high" based on absence duration + exam proximity
 */
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const days = Number(req.nextUrl.searchParams.get("days") || 3);
  const includeHostelCheck = req.nextUrl.searchParams.get("includeHostelCheck") !== "false";
  const includeExamCheck = req.nextUrl.searchParams.get("includeExamCheck") !== "false";
  const examDaysThreshold = Number(req.nextUrl.searchParams.get("examDaysThreshold") || 7);

  // 1. Get students with recent attendance records for last N days
  const attendanceDays = days + 2; // buffer for overlap detection

  const { rows: attendanceRecords } = await query<{
    user_id: string;
    record_date: string;
    status: string; // 'present' | 'absent' | 'late'
  }>(
    `SELECT u.id AS user_id, u.name, u.unique_id AS roll,
            r.record_date, r.status
       FROM public.attendance_records r
       JOIN public.users u ON u.id = r.person_id
      WHERE r.record_date >= NOW() - INTERVAL '${attendanceDays} days'
      ORDER BY u.id, r.record_date ASC`
  );

  // 2. Group by student to find continuous absence streaks
  const studentRecords = attendanceRecords.reduce((acc, rec) => {
    const key = rec.user_id;
    if (!acc[key]) acc[key] = [];
    acc[key].push({
      date: rec.record_date,
      status: rec.status,
      name: (rec as any).name,
    });
    return acc;
  }, {} as Record<string, Array<{ date: string; status: string; name: string }>>);

  // 3. Detect 3+ continuous absence per student
  const absentStudents = Object.entries(studentRecords).reduce((acc, [userId, records]) => {
    // Sort by date
    const sorted = records.sort((a, b) => a.date.localeCompare(b.date));

    // Find continuous absence streaks
    let currentStreak = 0;
    let inAbsence = false;
    let absenceStart = '';

    for (const rec of sorted) {
      if (rec.status === 'absent' || rec.status === 'late') {
        if (!inAbsence) {
          inAbsence = true;
          absenceStart = rec.date;
        }
        currentStreak++;
      } else {
        if (inAbsence && currentStreak >= days) {
          acc.push({
            userId,
            name: records.find(r => r.date === absenceStart)?.name || '',
            roll: userId,
            continuousAbsenceDays: currentStreak,
            absenceStart,
            absenceEnd: sorted[sorted.length - 1].date,
          });
        }
        inAbsence = false;
        currentStreak = 0;
      }
    }

    // Check final streak
    if (inAbsence && currentStreak >= days) {
      acc.push({
        userId,
        name: records.find(r => r.date === absenceStart)?.name || '',
        roll: userId,
        continuousAbsenceDays: currentStreak,
        absenceStart,
        absenceEnd: sorted[sorted.length - 1].date,
      });
    }

    return acc;
  }, [] as Array<{
    userId: string;
    name: string;
    roll: string;
    continuousAbsenceDays: number;
    absenceStart: string;
    absenceEnd: string;
    hostelCrossRef?: boolean;
    examRisk?: boolean;
    riskLevel?: 'low' | 'medium' | 'high';
  }>);

  // 4. Cross-reference with hostel leave if requested
  if (includeHostelCheck && absentStudents.length > 0) {
    const absentStudentIds = absentStudents.map((s) => s.userId);

    const { rows: leaveRows } = await query<{
      student_id: string;
      leave_id: string;
      from_ts: string;
      to_ts: string;
      status: string;
    }>(
      `SELECT student_id, id::text AS leave_id, from_ts::text AS from_ts, to_ts::text AS to_ts, status
         FROM public.leave_requests
        WHERE student_id = ANY($1::uuid[])
          AND status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
          AND from_ts::date <= CURRENT_DATE AND to_ts::date >= CURRENT_DATE
        LIMIT 50`,
      [absentStudentIds]
    );

    const leaveByStudent = new Map<string, any[]>();
    for (const lr of leaveRows) {
      const arr = leaveByStudent.get(lr.student_id) ?? [];
      arr.push({ leaveId: lr.leave_id, from: lr.from_ts, to: lr.to_ts, status: lr.status });
      leaveByStudent.set(lr.student_id, arr);
    }

    // Attach hostel cross-ref to each absent student
    absentStudents.forEach((student) => {
      const studentLeaves = leaveByStudent.get(student.userId) || [];
      student.hostelCrossRef = studentLeaves.length > 0;
    });
  }

  // 5. Check exam risk if requested
  if (includeExamCheck && absentStudents.length > 0) {
    // Get upcoming exam dates from exam_day_state and exam schedule
    const today = new Date();
    const examCheckDate = new Date(today);
    examCheckDate.setDate(today.getDate() + examDaysThreshold);

    const { rows: examSessions } = await query<{
      exam_type: string;
      academic_year: number;
      term: string | null;
      date: string;
      access_state: string;
    }>(
      `SELECT DISTINCT exam_type, academic_year, term, date, access_state
         FROM public.exam_day_state
        WHERE date >= $1::date AND date <= $2::date
      ORDER BY date ASC`,
      [today.toISOString().split('T')[0], examCheckDate.toISOString().split('T')[0]]
    );

    // Flag students at risk of missing exams
    absentStudents.forEach((student) => {
      student.examRisk = examSessions.length > 0;
    });
  }

  // 6. Determine risk level
  absentStudents.forEach((student) => {
    if (student.continuousAbsenceDays >= 7) {
      student.riskLevel = "high";
    } else if (student.continuousAbsenceDays >= 3) {
      student.riskLevel = "medium";
    } else {
      student.riskLevel = "low";
    }
  });

  return new Response(JSON.stringify({
    absentStudents,
    totalAbsent: absentStudents.length,
    daysChecked: days,
    includeHostelCheck,
    includeExamCheck,
    generatedAt: new Date().toISOString(),
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});