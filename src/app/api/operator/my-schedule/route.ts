/**
 * GET /api/operator/my-schedule
 *
 * Self-scoped schedule view for the gate-staff operator/worker role.
 * Returns ONLY the caller's own schedule data — never other operators'.
 *
 * Sections:
 *   next_assignment  — the caller's next published/active security shift
 *                      post assignment (their next post + time window).
 *   upcoming         — the caller's next N security-shift post assignments.
 *   recurrent        — the caller's recurring weekly duty pattern
 *                      (public.shifts: weekday + start/end time), i.e. their
 *                      default working hours.
 *   recent           — the caller's last N completed shift days, derived from
 *                      their own movement logs (check-in / check-out / scans).
 *
 * Query params:
 *   limit — upcoming / recent count (default 7, max 30).
 */

import { NextRequest } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const limit = Math.min(30, Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 7) || 7));

  // 1) Next assignment: the caller's next published/active security-shift
  //    post assignment, with the post + shift window.
  const nextR = await query<any>(
    `SELECT spa.status, spa.notes,
            sp.code AS post_code, sp.name AS post_name, sp.kind AS post_kind,
            sh.shift_date::text AS shift_date, sh.starts_at, sh.ends_at,
            sh.status AS shift_status, sh.template_name
       FROM public.shift_post_assignments spa
       JOIN public.security_posts sp ON sp.id = spa.post_id
       JOIN public.security_shifts sh ON sh.id = spa.shift_id
      WHERE spa.operator_id = $1::uuid
        AND sh.status IN ('published', 'active')
        AND sh.ends_at > NOW()
      ORDER BY sh.starts_at ASC
      LIMIT 1`,
    [auth.userId]
  );
  const next_assignment: Record<string, unknown> | null =
    nextR.rows.length > 0 ? { ...nextR.rows[0] } : null;

  // 2) Upcoming: the caller's next N security-shift post assignments.
  const upcomingR = await query<any>(
    `SELECT spa.id, spa.status, spa.notes,
            sp.code AS post_code, sp.name AS post_name, sp.kind AS post_kind,
            sh.shift_date::text AS shift_date, sh.starts_at, sh.ends_at,
            sh.status AS shift_status, sh.template_name
       FROM public.shift_post_assignments spa
       JOIN public.security_posts sp ON sp.id = spa.post_id
       JOIN public.security_shifts sh ON sh.id = spa.shift_id
      WHERE spa.operator_id = $1::uuid
        AND sh.status IN ('published', 'active')
        AND sh.ends_at > NOW()
      ORDER BY sh.starts_at ASC
      LIMIT $2`,
    [auth.userId, limit]
  );
  const upcoming = upcomingR.rows.map((r) => ({ ...r }));

  // 3) Recurrent weekly duty pattern — the caller's default working hours.
  const recurrentR = await query<any>(
    `SELECT s.weekday, s.start_time::text AS start_time, s.end_time::text AS end_time,
            s.role_label, s.enabled, g.name AS gate_name
       FROM public.shifts s
       LEFT JOIN public.gates g ON g.id = s.gate_id
      WHERE s.user_id = $1::uuid AND s.enabled
      ORDER BY s.weekday ASC`,
    [auth.userId]
  );
  const recurrent = recurrentR.rows.map((r) => ({
    ...r,
    weekday_label: WEEKDAYS[Number(r.weekday)] ?? String(r.weekday),
  }));

  // 4) Recent history — last N of the caller's own shift days (IN/OUT pairs).
  const recentR = await query<any>(
    `SELECT to_char(date_trunc('day', timestamp), 'YYYY-MM-DD') AS day,
            MIN(CASE WHEN direction = 'IN' THEN timestamp END) AS check_in,
            MAX(CASE WHEN direction = 'OUT' THEN timestamp END) AS check_out,
            COUNT(*)::int AS scans,
            COUNT(DISTINCT gate_id) FILTER (WHERE gate_id IS NOT NULL)::int AS gates
       FROM public.movement_logs
      WHERE operator_id = $1::uuid
        AND timestamp >= date_trunc('day', NOW()) - ($2 || ' days')::interval
      GROUP BY to_char(date_trunc('day', timestamp), 'YYYY-MM-DD')
      ORDER BY day DESC
      LIMIT $3`,
    [auth.userId, 90, limit]
  );
  const recent = recentR.rows.map((r) => ({ ...r }));

  return ok({
    role: auth.role,
    next_assignment,
    upcoming,
    recurrent,
    recent,
  });
}

export const GET = withAuthorization(implGet, {
  requiredRole: ["operator", "worker"],
});
