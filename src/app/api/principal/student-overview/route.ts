// src/app/api/principal/student-overview/route.ts
import { NextRequest } from 'next/server';
import { query } from '@/lib/postgres';
import { ok } from '@/server/http/response';
import { withAuthorization, type AuthContext } from '@/middleware/authorization';
import { log } from "@/lib/log";

export const dynamic = 'force-dynamic';

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const dept = sp.get('dept') || 'all';
  const year = sp.get('year') || 'all';

  let deptClause = '';
  const params: any[] = [];
  if (dept !== 'all') {
    params.push(dept);
    deptClause = `WHERE department = $${params.length}`;
  }

  const { rows: statsRows } = await query<{
    total_students: string;
    avg_attendance: string;
    detained_count: string;
    condonation_count: string;
    eligible_count: string;
  }>(
    `SELECT 
        COUNT(*)::text AS total_students,
        COALESCE(AVG(attendance_pct), 0)::text AS avg_attendance,
        COUNT(*) FILTER (WHERE status = 'DETAINED')::text AS detained_count,
        COUNT(*) FILTER (WHERE status = 'CONDONATION')::text AS condonation_count,
        COUNT(*) FILTER (WHERE status = 'ELIGIBLE' OR status IS NULL)::text AS eligible_count
       FROM public.students ${deptClause}`,
    params
  );

  // No fabricated fallback: an empty aggregate means zero students.
  const stats = statsRows[0] || {
    total_students: '0',
    avg_attendance: '0',
    detained_count: '0',
    condonation_count: '0',
    eligible_count: '0',
  };

  const { rows: branchRows } = await query<{ branch: string; cnt: string; avg_att: string }>(
    `SELECT COALESCE(branch, 'General') AS branch, COUNT(*)::text AS cnt, COALESCE(AVG(attendance_pct), 0)::text AS avg_att
       FROM public.students
      GROUP BY branch
      ORDER BY cnt DESC`,
    []
  );

  const totalStudents = parseInt(stats.total_students, 10) || 0;
  const riskDistribution = [
    { band: 'Safe (>75%)', count: parseInt(stats.eligible_count, 10), pct: totalStudents ? Math.round((parseInt(stats.eligible_count, 10) / totalStudents) * 100) : 0, color: 'emerald' },
    { band: 'Condonation (65-75%)', count: parseInt(stats.condonation_count, 10), pct: totalStudents ? Math.round((parseInt(stats.condonation_count, 10) / totalStudents) * 100) : 0, color: 'amber' },
    { band: 'Detained (<65%)', count: parseInt(stats.detained_count, 10), pct: totalStudents ? Math.round((parseInt(stats.detained_count, 10) / totalStudents) * 100) : 0, color: 'red' },
  ];

  // Real recent disputes (previously hardcoded mock rows).
  const { rows: disputes } = await query<{ id: string; student: string; subject: string; status: string }>(
    `SELECT d.id::text AS id, COALESCE(s.name, 'Unknown') AS student,
            COALESCE(d.reason, '') AS subject, d.status
     FROM public.attendance_disputes d
     LEFT JOIN public.students s ON s.id = d.person_id
     ORDER BY d.created_at DESC LIMIT 5`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ id: string; student: string; subject: string; status: string }> }; });
  const disputeList = disputes.map((d) => ({
    id: d.id, student: d.student, subject: d.subject, status: d.status, hoursLeft: null as number | null,
  }));

  return ok({
    meta: {
      generatedAt: new Date().toISOString(),
      departmentFilter: dept,
      yearFilter: year,
    },
    summary: {
      totalStudents: parseInt(stats.total_students, 10),
      avgAttendancePct: parseFloat(stats.avg_attendance),
      detainedCount: parseInt(stats.detained_count, 10),
      condonationCount: parseInt(stats.condonation_count, 10),
      eligibleCount: parseInt(stats.eligible_count, 10),
    },
    branchBreakdown: branchRows.map((b) => ({
      branch: b.branch,
      count: parseInt(b.cnt, 10),
      avgAttendance: parseFloat(b.avg_att),
    })),
    riskDistribution,
    recentDisputes: disputeList,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ['principal', 'vice_principal', 'admin', 'sysadmin'] });
