import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/curfew
 *
 * Real curfew data from `student_curfew_scores` (per-student per-day score,
 * on-time vs late returns, violations) plus tonight's overnight movement.
 * No fabricated numbers — a missing day simply reports zero records.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const date = req.nextUrl.searchParams.get("date") ?? null;
  // Default to today.
  const params: unknown[] = [date ?? new Date().toISOString().slice(0, 10)];

  const { rows: scores } = await query<{
    student_user_id: string;
    name: string;
    department: string | null;
    score: number;
    on_time_returns: number;
    late_returns: number;
    violations: number;
  }>(
    `SELECT s.student_user_id::text, u.name, d.name AS department,
            s.score, s.on_time_returns, s.late_returns, s.violations
       FROM public.student_curfew_scores s
       JOIN public.users u ON u.id = s.student_user_id
       LEFT JOIN public.departments d ON d.code = u.department_id
      WHERE s.score_date = $1::date
      ORDER BY s.score ASC, u.name ASC
      LIMIT 500`,
    params
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

  // Overnight movement (last 24h) — who is in/out of campus now.
  const { rows: occupancy } = await query<{
    student_user_id: string;
    name: string;
    current_status: string;
    first_in: string | null;
    last_out: string | null;
  }>(
    `SELECT u.id::text AS student_user_id, u.name,
            co.current_status,
            (SELECT timestamp FROM movement_logs
              WHERE user_id = u.id AND direction = 'IN' AND timestamp::date = CURRENT_DATE
              ORDER BY timestamp ASC LIMIT 1)::text AS first_in,
            (SELECT MAX(timestamp) FROM movement_logs
              WHERE user_id = u.id AND direction = 'OUT' AND timestamp::date = CURRENT_DATE)::text AS last_out
       FROM public.users u
       LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
      WHERE u.role = 'student' AND u.status = 'ACTIVE'
      ORDER BY u.name ASC
      LIMIT 500`
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

  const totalScores = scores.length;
  const lateCount = scores.filter((s: { late_returns: number }) => s.late_returns > 0).length;
  const violationCount = scores.filter((s: { violations: number }) => s.violations > 0).length;

  return ok({
    date: params[0] as string,
    scores,
    occupancy,
    summary: {
      totalScored: totalScores,
      lateReturns: lateCount,
      violations: violationCount,
      activeStudents: occupancy.length,
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
