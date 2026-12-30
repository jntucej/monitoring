// GET /api/principal/users/[id]/movements — per-user gate movement history.
//
// One endpoint for every person on the system (students, staff, visitors):
//   ?date=YYYY-MM-DD  → that day's in/out records (punch in/out)
//   (no date)         → last 30 days of history (capped at 500 rows)
//
// Roles: professional leadership + admin tier.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface MovementRow {
  id: string;
  direction: string;
  reason: string | null;
  location_name: string | null;
  operator_name: string | null;
  timestamp: string;
  is_correction: boolean;
}

interface PersonRow {
  id: string;
  name: string;
  email: string;
  role: string | null;
  status: string;
  unique_id: string | null;
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  const userId = decodeURIComponent(segs[segs.length - 1] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return fail("VALIDATION_ERROR", "userId required", 400);

  const sp = new URL(req.url).searchParams;
  const date = sp.get("date");
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return fail("VALIDATION_ERROR", "date must be YYYY-MM-DD", 400);
  }

  const { rows: personRows } = await query<PersonRow>(
    `SELECT u.id, u.name, u.email, u.role, u.status, u.unique_id
       FROM public.users u
      WHERE u.id = $1::uuid
      LIMIT 1`,
    [userId],
  ).catch(() => ({ rows: [] as PersonRow[] }));

  const person = personRows[0];
  if (!person) return fail("NOT_FOUND", "User not found", 404);

  const clauses: string[] = ["ml.user_id = $1::uuid"];
  const params: unknown[] = [userId];
  if (date) {
    params.push(date);
    clauses.push(`DATE(ml.timestamp AT TIME ZONE 'Asia/Kolkata') = $${params.length}::date`);
  } else {
    params.push(30);
    clauses.push(`ml.timestamp >= NOW() - ($${params.length} * INTERVAL '1 day')`);
  }

  const { rows: mvtRows } = await query<MovementRow>(
    `SELECT ml.id, ml.direction, ml.reason, ml.location_name,
            ml.operator_name, ml.timestamp::text AS timestamp, ml.is_correction
       FROM public.movement_logs ml
      WHERE ${clauses.join(" AND ")}
      ORDER BY ml.timestamp DESC
      LIMIT 500`,
    params,
  ).catch(() => ({ rows: [] as MovementRow[] }));

  // Day-level summary: first in, last out, currently inside/outside.
  const { rows: summaryRows } = await query<{
    first_in: string | null;
    last_out: string | null;
    current_status: string | null;
  }>(
    `SELECT MIN(CASE WHEN direction = 'IN' THEN timestamp END)::text AS first_in,
            MAX(CASE WHEN direction = 'OUT' THEN timestamp END)::text AS last_out,
            (SELECT direction FROM public.movement_logs ml2
               WHERE ml2.user_id = $1::uuid
              ORDER BY ml2.timestamp DESC LIMIT 1) AS current_status
       FROM public.movement_logs ml
      WHERE ${clauses.join(" AND ")}`,
    params,
  ).catch(() => ({ rows: [] as Array<{ first_in: string | null; last_out: string | null; current_status: string | null }> }));

  const s = summaryRows[0];

  return ok({
    person: {
      id: person.id,
      name: person.name,
      email: person.email,
      role: person.role,
      status: person.status,
      uniqueId: person.unique_id ?? undefined,
    },
    date: date ?? "last-30-days",
    movements: mvtRows.map((m) => ({
      id: m.id,
      direction: m.direction,
      reason: m.reason,
      gate: m.location_name,
      operator: m.operator_name,
      timestamp: m.timestamp,
      corrected: m.is_correction,
    })),
    summary: {
      total: mvtRows.length,
      firstIn: s?.first_in ?? null,
      lastOut: s?.last_out ?? null,
      currentStatus: s?.current_status ?? null,
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "professional leadership viewing a single user's gate movement history",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin", "hostel_manager", "deputy_warden", "supervisor"],
});
