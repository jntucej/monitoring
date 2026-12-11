import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/muster/active — the single ACTIVE muster event, if any. */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const r = await query(
    `SELECT m.id::text AS id, m.scope_type, m.scope_ref, m.reason, m.status,
            m.total_present_snapshot, m.safe_count, m.needs_assistance_count,
            m.started_at, m.closed_at,
            COALESCE(u.full_name, u.email) AS initiated_by_name,
            (SELECT COUNT(*) FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'SAFE') AS safe_now,
            (SELECT COUNT(*) FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'NEEDS_ASSISTANCE') AS needs_assist_now
     FROM public.muster_events m
     LEFT JOIN public.users u ON u.id = m.initiated_by
     WHERE m.status = 'ACTIVE'
     ORDER BY m.started_at DESC LIMIT 1`,
  );
  if (r.rows.length === 0) return ok({ active: null });
  return ok({ active: r.rows[0] });
}

export const GET = withAuthorization(handleGet, {});
