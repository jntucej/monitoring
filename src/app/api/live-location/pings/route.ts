import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/live-location/pings — role-scoped live location pings.
 *
 * Scope rules (server-authorised, not client-trusted):
 *   (a) Campus / security staff (admin, sysadmin, principal, vice_principal,
 *       dean, security_lead, exam_superintendent, supervisor, hod, warden,
 *       deputy_warden, hostel_manager, guard) → see EVERYONE on campus.
 *   (b) Faculty / staff (faculty, staff, oie, emo, mess_incharge,
 *       caretaker, worker) → see only people in their own department_id.
 *   (c) Student / guardian / parent / visitor / operator → self only.
 */

const CAMPUS_PRIVILEGED = new Set<string>([
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "dean",
  "exam_superintendent",
  "supervisor",
  "hod",
  "warden",
  "chief_warden",
  "deputy_warden",
  "hostel_manager",
  "guard",
]);

const DEPT_SCOPED = new Set([
  "faculty",
  "staff",
  "oie",
  "emo",
  "mess_incharge",
  "caretaker",
  "worker",
]);

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext }
) {
  const role = auth.role;

  // Determine scope: "campus" (everyone), "department" (own dept), "self"
  let scope: "campus" | "department" | "self";
  let deptCode: string | null = null;

  if (CAMPUS_PRIVILEGED.has(role)) {
    scope = "campus";
  } else if (DEPT_SCOPED.has(role)) {
    const { rows: d } = await query<{ department_id: string | null }>(
      `SELECT department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [auth.userId]
    );
    deptCode = d[0]?.department_id ?? null;
    scope = deptCode ? "department" : "self";
  } else {
    scope = "self";
  }

  // Build the WHERE clause for allowed people.
  // presence_state values: on_campus, off_campus, in_hostel, absent
  const nowIso = new Date().toISOString();
  const { rows: pings } = await query<{
    user_id: string;
    name: string | null;
    roll: string | null;
    role: string;
    presence_state: string | null;
    location_code: string | null;
    location_name: string | null;
    last_seen_at: string;
  }>(
    `
    WITH my_scope AS (
      SELECT u.id, u.name, u.unique_id AS roll, u.role
        FROM public.users u
       WHERE u.status = 'ACTIVE'
      ${
        scope === "campus"
          ? ""
          : scope === "department"
            ? `AND u.department_id = $1::text`
            : `AND u.id = $2::uuid`
      }
    ),
    presence AS (
      SELECT sp.student_id, sp.state AS p_state, sp.updated_at AS p_at
        FROM public.student_presence sp
    ),
    last_scan AS (
      SELECT m.user_id, l.location_code, m.location_name, m.timestamp
        FROM public.movement_logs m
        LEFT JOIN public.locations l ON l.id = m.location_id
       WHERE m.timestamp > now() - interval '12 hours'
    ),
    last_scan_dedup AS (
      SELECT DISTINCT ON (user_id) * FROM last_scan ORDER BY user_id, timestamp DESC
    )
    SELECT
      s.id AS user_id,
      s.name,
      s.roll,
      s.role,
      COALESCE(p.p_state, 'on_campus') AS presence_state,
      COALESCE(ls.location_code, 'ON-CAMPUS') AS location_code,
      COALESCE(ls.location_name, 'Campus') AS location_name,
      COALESCE(ls.timestamp, p.p_at, now()) AS last_seen_at
    FROM my_scope s
    LEFT JOIN presence p ON p.student_id = s.id
    LEFT JOIN last_scan_dedup ls ON ls.user_id = s.id
    ORDER BY s.name
    `,
    scope === "department" ? [deptCode] : scope === "self" ? [null, auth.userId] : [null]
  );

  // Filter out truly-off-campus people for the "live" feed (they're not pinging)
  const livePings = pings.filter(
    (p) => p.presence_state !== "off_campus" && p.presence_state !== "absent"
  );

  const counts = {
    on_campus: livePings.filter(
      (p) => p.presence_state === "on_campus" || p.presence_state === "in_hostel"
    ).length,
    off_campus: pings.length - livePings.length,
    total: pings.length,
  };

  return ok({
    scope,
    department_code: deptCode,
    pings: livePings,
    counts,
  } satisfies {
    scope: "campus" | "department" | "self";
    department_code: string | null;
    pings: Array<{
      user_id: string;
      name: string | null;
      roll: string | null;
      role: string;
      presence_state: string | null;
      location_code: string | null;
      location_name: string | null;
      last_seen_at: string;
    }>;
    counts: { on_campus: number; off_campus: number; total: number };
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: [
    "admin",
    "sysadmin",
    "principal",
    "vice_principal",
    "dean",
    "exam_superintendent",
    "supervisor",
    "hod",
    "deputy_warden",
    "hostel_manager",
    "faculty",
    "staff",
    "oie",
    "emo",
    "mess_incharge",
    "caretaker",
    "worker",
    "student",
    "guardian",
    "parent",
    "visitor",
    "operator",
  ],
});
