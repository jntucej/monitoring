import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "vice_principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/gates/events
 *
 * Real gate events from the existing cej system
 * (movement_logs = verified entry/exit at a gate location), with
 * server-side filters for large datasets. A gate event is NEVER shift
 * attendance or a live-location observation — it is a verification event.
 *
 * Filters: gate_id, direction, event (role), person_type, from, to,
 * verification (verified/unverified), limit.
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const gateId = sp.get("gate_id") ?? undefined;
  const direction = sp.get("direction") ?? undefined;
  const role = sp.get("role") ?? undefined;
  const personType = sp.get("person_type") ?? undefined;
  const verification = sp.get("verification") ?? undefined;
  const from = sp.get("from");
  const to = sp.get("to");
  const limit = Math.min(Number(sp.get("limit") ?? 200), 1000);

  const clauses: string[] = [];
  const params: unknown[] = [];
  if (gateId) {
    params.push(gateId);
    clauses.push(`ml.location_id = $${params.length}::uuid`);
  }
  if (direction === "IN" || direction === "OUT") {
    params.push(direction);
    clauses.push(`ml.direction = $${params.length}`);
  }
  if (role) {
    params.push(role);
    clauses.push(`pu.role = $${params.length}`);
  }
  if (personType) {
    params.push(personType);
    clauses.push(`pu.role = $${params.length}`);
  }
  if (verification === "verified") {
    clauses.push(`ml.is_correction = FALSE`);
  } else if (verification === "unverified") {
    clauses.push(`ml.is_correction = TRUE`);
  }
  const timeRef = sp.get("range") ?? "24h";
  const timeParam = from ? new Date(from).toISOString() : null;
  if (timeParam) {
    params.push(timeParam);
    clauses.push(`ml.timestamp >= $${params.length}::timestamptz`);
  } else {
    params.push(timeRef);
    clauses.push(`ml.timestamp >= NOW() - $${params.length}::interval`);
  }
  if (to) {
    params.push(new Date(to).toISOString());
    clauses.push(`ml.timestamp <= $${params.length}::timestamptz`);
  }
  if (auth.supervisedGates && auth.supervisedGates.length > 0 && !gateId) {
    // Keep the scope honest: a supervisor only sees their supervised gates.
    params.push(auth.supervisedGates);
    clauses.push(`ml.location_id = ANY($${params.length}::uuid[])`);
  }

  const { rows } = await query<{
    event_id: string;
    gate: string;
    gate_code: string | null;
    direction: string;
    timestamp: string;
    person_name: string | null;
    person_code: string | null;
    person_role: string | null;
    source_device: string | null;
    verification: string;
    incident_id: string | null;
  }>(
    `SELECT ml.id::text AS event_id,
            l.name AS gate, l.location_code AS gate_code,
            ml.direction,
            ml.timestamp::text,
            pu.name AS person_name, pu.unique_id AS person_code, pu.role AS person_role,
            ml.device_id::text AS source_device,
            CASE WHEN ml.is_correction THEN 'corrected' ELSE 'verified' END AS verification,
            (SELECT a.id::text FROM public.alerts a
              WHERE a.location_id = ml.location_id
                AND a.timestamp BETWEEN ml.timestamp - INTERVAL '5 minutes' AND ml.timestamp + INTERVAL '5 minutes'
              LIMIT 1) AS incident_id
       FROM public.movement_logs ml
       LEFT JOIN public.locations l ON l.id = ml.location_id
       LEFT JOIN public.users pu ON pu.id = ml.user_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY ml.timestamp DESC
      LIMIT $${params.length + 1}`,
    [...params, limit]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });

  return ok({
    events: rows,
    appliedFilters: { gate_id: gateId ?? null, direction, role, person_type: personType, verification, range: timeRef },
    count: rows.length,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
