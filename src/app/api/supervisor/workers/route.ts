import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import { isDutyEligible } from "@/server/services/shifts/workforce";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/workers — workforce directory (Part 5.1).
 *
 * Searchable/filterable roster of duty-eligible workers with live duty
 * status, post, shift, attendance, and last activity. `?lookup=` returns a
 * single verified worker + eligibility + current/upcoming duty (Part 6.3
 * scan-and-assign). Filters run server-side so the browser never loads the
 * whole workforce.
 */

function fmtSeconds(totalSec: number | string | null): string {
  const s = Number(totalSec ?? 0);
  if (!Number.isFinite(s) || s <= 0) return "0h 00m";
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const lookup = sp.get("lookup")?.trim() ?? "";

  // Part 6.3 — single-worker lookup by id, unique id, or name.
  if (lookup) {
    const { rows } = await query<{
      id: string;
      name: string;
      role: string;
      unique_id: string | null;
      photo_url: string | null;
      department_id: string | null;
      designation: string | null;
      status: string;
      location_name: string | null;
    }>(
      `SELECT u.id::text, u.name, u.role, u.unique_id, u.photo_url,
              u.department_id::text, ed.designation, u.status,
              g.name AS location_name
         FROM public.users u
         LEFT JOIN public.employee_details ed ON ed.user_id = u.id
         LEFT JOIN public.locations g ON g.id = u.location_id
        WHERE u.id::text = $1 OR u.unique_id = $1 OR LOWER(u.name) = LOWER($1)
        ORDER BY (u.id::text = $1) DESC, u.name ASC
        LIMIT 1`,
      [lookup]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
    const w = rows[0];
    if (!w) return ok({ worker: null });

    const eligibility = await isDutyEligible(w.id);
    const curDuty = await query<{
      assignment_id: string;
      post_code: string;
      post_name: string;
      status: string;
      checked_in_at: string | null;
      shift_starts: string | null;
      shift_ends: string | null;
    }>(
      `SELECT spa.id::text AS assignment_id, sp.code AS post_code, sp.name AS post_name,
              spa.status, spa.checked_in_at::text,
              sh.starts_at::text AS shift_starts, sh.ends_at::text AS shift_ends
         FROM public.shift_post_assignments spa
         LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
         LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
        WHERE spa.operator_id = $1::uuid AND spa.checked_out_at IS NULL
        ORDER BY spa.checked_in_at DESC NULLS LAST LIMIT 1`,
      [w.id]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

    const upcoming = await query<{
      shift_id: string;
      post_code: string;
      post_name: string;
      starts_at: string;
      ends_at: string;
    }>(
      `SELECT DISTINCT sh.id::text AS shift_id, sp.code AS post_code, sp.name AS post_name,
              sh.starts_at::text, sh.ends_at::text
         FROM public.security_shifts sh
         JOIN public.shift_post_assignments spa ON spa.shift_id = sh.id
         LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
        WHERE spa.operator_id = $1::uuid
          AND spa.checked_out_at IS NULL
          AND sh.ends_at > NOW()
        ORDER BY sh.starts_at ASC LIMIT 10`,
      [w.id]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

    return ok({
      worker: {
        ...w,
        eligibility,
        currentDuty: curDuty.rows[0] ?? null,
        upcomingAssignments: upcoming.rows,
      },
    });
  }

  // Directory listing (Part 5.1).
  const search = sp.get("search")?.trim() ?? "";
  const role = sp.get("role") ?? undefined;
  const status = sp.get("status") ?? undefined;

  const clauses: string[] = [
    `u.role = ANY($1::text[])`,
    `u.status = 'ACTIVE'`,
  ];
  const params: unknown[] = [["operator", "supervisor", "worker", "staff", "caretaker", "deputy_warden", "hostel_manager"]];
  if (search) {
    clauses.push(`(u.name ILIKE $2 OR u.unique_id ILIKE $2 OR u.id::text = $3)`);
    params.push(`%${search}%`, search);
  }
  if (role) {
    clauses.push(`u.role = $${params.length + 1}`);
    params.push(role);
  }
  if (status) {
    clauses.push(`co.current_status = $${params.length + 1}`);
    params.push(status);
  }

  const { rows } = await query<{
    userId: string;
    name: string;
    role: string;
    uniqueId: string | null;
    gateId: string | null;
    locationName: string | null;
    status: "IN" | "OUT" | null;
    firstIn: string | null;
    lastOut: string | null;
  }>(
    `SELECT
       u.id::text AS "userId", u.name, u.role, u.unique_id::text AS "uniqueId",
       COALESCE(co.last_location_id, u.location_id)::text AS "gateId",
       g.name AS "locationName",
       co.current_status::text AS "status",
       (SELECT timestamp FROM movement_logs
        WHERE user_id = u.id AND direction = 'IN' AND timestamp::date = CURRENT_DATE
        ORDER BY timestamp ASC LIMIT 1)::text AS "firstIn",
       (SELECT MAX(timestamp) FROM movement_logs
        WHERE user_id = u.id AND direction = 'OUT' AND timestamp::date = CURRENT_DATE)::text AS "lastOut"
     FROM users u
     LEFT JOIN campus_occupancy co ON co.user_id = u.id
     LEFT JOIN locations g ON g.id = COALESCE(co.last_location_id, u.location_id)
    WHERE ${clauses.join(" AND ")}
    ORDER BY u.name ASC
    LIMIT 500`,
    params
  ).catch((err) => ({ rows: [] as any[], error: err }));

  return ok({
    workers: (rows as Array<{
      userId: string;
      name: string;
      role: string;
      uniqueId: string | null;
      gateId: string | null;
      locationName: string | null;
      status: string | null;
      firstIn: string | null;
      lastOut: string | null;
    }>).map((w) => ({
      ...w,
      status: w.status ?? "ABSENT",
    })),
    total: (rows as unknown[]).length,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
