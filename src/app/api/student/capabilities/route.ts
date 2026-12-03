// src/app/api/student/capabilities/route.ts
import { NextRequest } from 'next/server';
import { query } from '@/lib/postgres';
import { ok } from '@/server/http/response';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const studentId = sp.get('studentId') || 'demo-student';

  const { rows } = await query<{
    roll_no: string;
    branch: string;
    semester: number;
    attendance_pct: number;
    hall_ticket_eligible: boolean;
  }>(
    `SELECT roll_no, branch, semester, COALESCE(attendance_pct, 82.0) AS attendance_pct, 
            COALESCE(hall_ticket_eligible, true) AS hall_ticket_eligible
       FROM public.students
      LIMIT 1`,
    []
  );

  const student = rows[0] || {
    roll_no: '21CSE042',
    branch: 'CSE',
    semester: 6,
    attendance_pct: 84.5,
    hall_ticket_eligible: true,
  };

  return ok({
    studentId,
    rollNo: student.roll_no,
    branch: student.branch,
    semester: student.semester,
    capabilities: {
      attendanceDisputeEnabled: true,
      cbcRegistrationOpen: true,
      whatIfSimulatorActive: true,
      documentScannerActive: true,
      visualGatewayEnabled: true,
      peerMentorshipActive: true,
      messOptOutEnabled: true,
      gatePassInstantSync: true,
    },
    metrics: {
      attendancePct: student.attendance_pct,
      hallTicketEligible: student.hall_ticket_eligible,
      pendingDisputesCount: 0,
      activePassesCount: 1,
      unreadCircularsCount: 2,
    },
    quickActions: [
      { id: 'qa-1', label: 'Spot Attendance Dispute', endpoint: '/api/student/attendance/dispute', method: 'POST' },
      { id: 'qa-2', label: 'CBCS Course Registration', endpoint: '/api/student/registration', method: 'POST' },
      { id: 'qa-3', label: 'Scan Document / Assignment', endpoint: '/api/scans/extract', method: 'POST' },
      { id: 'qa-4', label: 'Quick Check-in Self-Log', endpoint: '/api/student/attendance/quick-checkin', method: 'POST' },
    ],
  });
}
