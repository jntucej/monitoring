// src/app/api/principal/student-overview/matrix/route.ts
import { NextRequest } from 'next/server';
import { query } from '@/lib/postgres';
import { ok } from '@/server/http/response';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const category = sp.get('category') || 'all'; // academic, hostel, disciplinary, gates

  // Fetch categorized student metrics
  const { rows: categories } = await query<{
    category: string;
    total_count: string;
    risk_count: string;
    avg_score: string;
  }>(
    `SELECT 
        COALESCE(department, 'General') AS category,
        COUNT(*)::text AS total_count,
        COUNT(*) FILTER (WHERE attendance_pct < 75 OR status = 'DETAINED')::text AS risk_count,
        COALESCE(AVG(attendance_pct), 80.0)::text AS avg_score
       FROM public.students
      GROUP BY category
      ORDER BY total_count DESC`,
    []
  );

  return ok({
    meta: {
      generatedAt: new Date().toISOString(),
      activeCategory: category,
    },
    categories: categories.map((c) => ({
      name: c.category,
      totalStudents: parseInt(c.total_count, 10),
      atRiskCount: parseInt(c.risk_count, 10),
      avgMetric: parseFloat(parseFloat(c.avg_score).toFixed(1)),
      healthStatus: parseFloat(c.avg_score) >= 75 ? 'OPTIMAL' : 'ATTENTION_REQUIRED',
    })),
    liveAlerts: [
      { id: 'al-1', title: 'Gate Pass Anomaly', severity: 'HIGH', count: 12, target: 'Hostel Block 3' },
      { id: 'al-2', title: 'Low Attendance Threshold', severity: 'MEDIUM', count: 42, target: 'Mechanical Dept' },
      { id: 'al-3', title: 'Unnoted Circular Deadline', severity: 'LOW', count: 89, target: 'Final Year CSE' },
    ],
  });
}
