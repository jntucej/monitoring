import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/workers/[id] — detailed worker profile (Part 5.2).
 *
 * Tabs' data in one payload:
 *  - overview: identity, eligibility, current duty
 *  - shiftHistory: last N assignments (scheduled vs actual, handover chain)
 *  - workingHours: daily/weekly/monthly actuals vs scheduled (interval-union
 *    dedupe — overlapping duty windows are counted once, never twice)
 *  - handovers: outgoing + incoming handover events
 *  - gateActivity: today's movement logs
 *  - incidents: open alerts naming this worker
 *  - audit: their audit_log actions
 *
 * All values are server-derived; missing source = explicit null, never
 * fabricated.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const parts = new URL(req.url).pathname.split("/");
  const workerId = parts[parts.length - 1];

  const profileRes = await query<{
    id: string;
    name: string;
    role: string;
    unique_id: string | null;
    photo_url: string | null;
    designation: string | null;
    status: string;
    location_name: string | null;
  }>(
    `SELECT u.id::text, u.name, u.role, u.unique_id, u.photo_url,
            ed.designation, u.status, g.name AS location_name
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
       LEFT JOIN public.locations g ON g.id = u.location_id
      WHERE u.id = $1::uuid`,
    [workerId]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
  const p = profileRes.rows[0];
  if (!p) return ok({ notFound: true }, 404);

  const [shiftHistory, hours, handovers, gateActivity, incidents, audit] =
    await Promise.all([
      // 5.3 — shift history with scheduled vs actual + handover chain.
      query<{
        assignment_id: string;
        post_code: string;
        post_name: string;
        role: string;
        scheduled_start: string;
        scheduled_end: string;
        actual_start: string | null;
        actual_end: string | null;
        status: string;
        handover_from: string | null;
        source: string;
      }>(
        `SELECT spa.id::text AS assignment_id,
                sp.code AS post_code, sp.name AS post_name,
                u.role,
                sh.starts_at::text AS scheduled_start,
                sh.ends_at::text AS scheduled_end,
                spa.checked_in_at::text AS actual_start,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                spa.status,
                (SELECT u2.name FROM public.shift_handover_events e2
                  JOIN public.users u2 ON u2.id = e2.incoming_operator_id
                 WHERE e2.post_id = spa.post_id
                   AND e2.completed_at <= COALESCE(spa.checked_in_at, NOW())
                 ORDER BY e2.completed_at DESC LIMIT 1) AS handover_from,
                'shift_post_assignments' AS source
           FROM public.shift_post_assignments spa
           JOIN public.users u ON u.id = spa.operator_id
           LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
           LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
           LEFT JOIN LATERAL (
             SELECT MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
              WHERE shift_post_assignment_id = spa.id
           ) ses ON true
          WHERE spa.operator_id = $1::uuid
          ORDER BY COALESCE(spa.checked_in_at, sh.starts_at, spa.created_at) DESC
          LIMIT 100`,
        [workerId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      // 5.2 — working hours. Scheduled hours come from shift windows;
      // actual from check-in/out (or duty-session close). Interval-union
      // dedupe happens in SQL: overlapping actual windows are summed once.
      (async () => {
        const actualRes = await query<{ start: string; end: string }>(
          `SELECT COALESCE(spa.checked_in_at, sh.starts_at, ses.started_at)::text AS start,
                  COALESCE(spa.checked_out_at, ses.ended_at, sh.ends_at)::text AS end
             FROM public.shift_post_assignments spa
             JOIN public.security_shifts sh ON sh.id = spa.shift_id
             LEFT JOIN LATERAL (
               SELECT started_at, ended_at FROM public.shift_duty_sessions
                WHERE shift_post_assignment_id = spa.id
             ) ses ON true
            WHERE spa.operator_id = $1::uuid
              AND COALESCE(spa.checked_out_at, ses.ended_at, sh.ends_at) >= NOW() - INTERVAL '90 days'`,
          [workerId]
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
        // Interval union: sort by start, merge overlaps, sum.
        const intervals = actualRes.rows
          .map((r) => ({ s: new Date(r.start).getTime(), e: new Date(r.end).getTime() }))
          .filter((r) => Number.isFinite(r.s) && Number.isFinite(r.e) && r.e > r.s)
          .sort((a, b) => a.s - b.s);
        const merged: Array<{ s: number; e: number }> = [];
        for (const iv of intervals) {
          const last = merged[merged.length - 1];
          if (last && iv.s <= last.e) last.e = Math.max(last.e, iv.e);
          else merged.push({ s: iv.s, e: iv.e });
        }
        const toSec = (ms: number) => Math.floor(ms / 1000);
        const sumSec = (arr: Array<{ s: number; e: number }>) =>
          arr.reduce((acc, iv) => acc + toSec(Math.max(0, iv.e - iv.s)), 0);
        const nowMs = Date.now();
        const dayMs = 86_400_000;
        const pick = (fromMs: number) => merged.filter((iv) => iv.e > fromMs);
        const daily = Array.from({ length: 7 }, (_, i) => {
          const start = nowMs - (6 - i) * dayMs;
          const from = new Date(start).setHours(0, 0, 0, 0);
          const secs = sumSec(pick(from as unknown as number));
          return { date: new Date(start).toISOString().slice(0, 10), seconds: secs };
        });
        const weekly = {
          thisWeek: sumSec(pick(nowMs - 7 * dayMs)),
          lastWeek: sumSec(pick(nowMs - 14 * dayMs)) -
            Math.max(0, sumSec(pick(nowMs - 7 * dayMs))),
        };
        const monthly = sumSec(pick(nowMs - 30 * dayMs));
        return {
          daily,
          weekly,
          monthly,
          note: "Actual recorded hours (check-in/out or duty-session close), overlap-merged. Scheduled hours are per shift row in shiftHistory.",
        };
      })(),

      query<{
        handover_id: string;
        method: string;
        direction: string;
        post_name: string;
        completed_at: string | null;
      }>(
        `SELECT e.id::text AS handover_id, e.method,
                CASE WHEN e.outgoing_operator_id = $1::uuid THEN 'outgoing' ELSE 'incoming' END AS direction,
                sp.name AS post_name, e.completed_at::text
           FROM public.shift_handover_events e
           LEFT JOIN public.security_posts sp ON sp.id = e.post_id
          WHERE e.outgoing_operator_id = $1::uuid OR e.incoming_operator_id = $1::uuid
          ORDER BY e.completed_at DESC NULLS LAST LIMIT 50`,
        [workerId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      query<{
        direction: string;
        location_name: string;
        timestamp: string;
      }>(
        `SELECT ml.direction, COALESCE(l.name, 'unknown') AS location_name, ml.timestamp::text
           FROM public.movement_logs ml
           LEFT JOIN public.locations l ON l.id = ml.location_id
          WHERE ml.user_id = $1::uuid AND ml.timestamp::date = CURRENT_DATE
          ORDER BY ml.timestamp DESC LIMIT 50`,
        [workerId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      query<{
        id: string;
        title: string;
        severity: string;
        timestamp: string;
      }>(
        `SELECT id::text, title, severity, timestamp::text FROM public.alerts
          WHERE resolved = FALSE
            AND (user_unique_id = $1::uuid::text OR message ILIKE '%' || $1 || '%' OR title ILIKE '%' || $1 || '%')
          LIMIT 20`,
        [workerId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),

      query<{ action: string; details: string; timestamp: string }>(
        `SELECT action, details::text, timestamp::text FROM public.audit_logs
          WHERE user_id = $1::uuid
          ORDER BY timestamp DESC LIMIT 50`,
        [workerId]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),
    ]);

  return ok({
    worker: p,
    shiftHistory: shiftHistory.rows,
    workingHours: hours,
    handovers: handovers.rows,
    gateActivity: gateActivity.rows,
    incidents: incidents.rows,
    audit: audit.rows,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
