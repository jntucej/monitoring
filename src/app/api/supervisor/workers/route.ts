import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { isDutyEligible } from "@/server/services/shifts/workforce";

const ROLES = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/workers?lookup=<id-or-unique-id-or-name>
 * Supervisor worker-ID lookup (scan-and-assign, Part 6.3). Returns the
 * verified worker profile + duty eligibility + current duty so the UI can
 * offer compatible posts/shifts without trusting the client.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const lookup = req.nextUrl.searchParams.get("lookup")?.trim() ?? "";
  if (!lookup) return ok({ worker: null });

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
  ).catch(() => ({ rows: [] as any[] }));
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
  ).catch(() => ({ rows: [] as any[] }));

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
  ).catch(() => ({ rows: [] as any[] }));

  return ok({
    worker: {
      ...w,
      eligibility,
      currentDuty: curDuty.rows[0] ?? null,
      upcomingAssignments: upcoming.rows,
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
