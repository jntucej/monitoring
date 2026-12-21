// src/app/api/principal/student-overview/matrix/route.ts
import { NextRequest } from 'next/server';
import { query } from '@/lib/postgres';
import { ok } from '@/server/http/response';
import { withAuthorization } from '@/middleware/authorization';
import type { AuthContext } from '@/lib/authContext';
import { log } from "@/lib/log";

export const dynamic = 'force-dynamic';

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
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
        COALESCE(AVG(attendance_pct), 0)::text AS avg_score
       FROM public.students
      GROUP BY category
      ORDER BY total_count DESC`,
    []
  );

  // Real open alerts (previously hardcoded mock rows).
  const { rows: alertRows } = await query<{ id: string; title: string; severity: string; count: number; target: string }>(
    `SELECT id::text AS id, title,
            UPPER(severity) AS severity, 1 AS count, COALESCE(location_id::text, '') AS target
     FROM public.alerts
     WHERE resolved = false
     ORDER BY timestamp DESC LIMIT 10`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ id: string; title: string; severity: string; count: number; target: string }> }; });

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
    liveAlerts: alertRows.map((a) => ({
      id: a.id, title: a.title, severity: a.severity, count: a.count, target: a.target,
    })),
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ['principal', 'vice_principal', 'admin', 'sysadmin'] });
