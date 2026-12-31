// GET /api/principal/users/[id]/movements — per-user gate movement history.
//
// One endpoint for every person on the system (students, staff, visitors):
//   ?date=YYYY-MM-DD  → that day's in/out records (punch in/out)
//   (no date)         → last 30 days of history (capped at 500 rows)
//
// Returns the raw movement log PLUS derived analytics:
//   - per-day in/out counts (for the 30-day bar chart)
//   - time-in-campus per day (first IN → last OUT)
//   - reasons breakdown, gate breakdown
//
// Roles: professional leadership + admin tier.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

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

export interface MovementAnalytics {
  total: number;
  ins: number;
  outs: number;
  firstIn: string | null;
  lastOut: string | null;
  currentStatus: string | null;
  avgTimeInCampusMinutes: number | null;
  busiestDay: { day: string; count: number } | null;
  daysOnCampus: number;
  perDay: Array<{ day: string; ins: number; outs: number; timeInMinutes: number | null }>;
  byReason: Array<{ reason: string; count: number }>;
  byGate: Array<{ gate: string; count: number }>;
}

function buildAnalytics(mvt: MovementRow[]): MovementAnalytics {
  const tz = "Asia/Kolkata";

  const dayKey = (ts: string) => {
    try {
      return new Date(ts).toLocaleDateString("en-CA", { timeZone: tz });
    } catch {
      return ts.slice(0, 10);
    }
  };

  const byDay = new Map<string, { ins: number; outs: number; inTs: string[]; outTs: string[] }>();
  for (const m of mvt) {
    const d = dayKey(m.timestamp);
    const rec = byDay.get(d) ?? { ins: 0, outs: 0, inTs: [], outTs: [] };
    if (m.direction === "IN") { rec.ins += 1; rec.inTs.push(m.timestamp); }
    else { rec.outs += 1; rec.outTs.push(m.timestamp); }
    byDay.set(d, rec);
  }

  const perDay: MovementAnalytics["perDay"] = [];
  let totalMinutes = 0;
  let daysWithTime = 0;
  let busiest: { day: string; count: number } | null = null;
  const reasonMap = new Map<string, number>();
  const gateMap = new Map<string, number>();

  for (const [day, rec] of [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Time in campus that day: first IN → last OUT (if both present and OUT after IN).
    let timeIn: number | null = null;
    if (rec.inTs.length > 0 && rec.outTs.length > 0) {
      const firstIn = rec.inTs.map((t) => new Date(t).getTime()).sort((a, b) => a - b)[0];
      const lastOut = rec.outTs.map((t) => new Date(t).getTime()).sort((a, b) => b - a)[0];
      if (lastOut > firstIn) {
        timeIn = Math.round((lastOut - firstIn) / 60_000);
        totalMinutes += timeIn;
        daysWithTime += 1;
      }
    }
    perDay.push({ day, ins: rec.ins, outs: rec.outs, timeInMinutes: timeIn });
    const count = rec.ins + rec.outs;
    if (count > (busiest?.count ?? 0)) busiest = { day, count };
  }

  for (const m of mvt) {
    const reason = m.reason ?? "regular";
    reasonMap.set(reason, (reasonMap.get(reason) ?? 0) + 1);
    const gate = m.location_name ?? "Unknown";
    gateMap.set(gate, (gateMap.get(gate) ?? 0) + 1);
  }

  const tsList = mvt.map((m) => m.timestamp);
  const allTs = tsList.map((t) => new Date(t).getTime()).sort((a, b) => a - b);

  return {
    total: mvt.length,
    ins: mvt.filter((m) => m.direction === "IN").length,
    outs: mvt.filter((m) => m.direction === "OUT").length,
    firstIn: allTs.length ? new Date(allTs[0]).toISOString() : null,
    lastOut: allTs.length ? new Date(allTs[allTs.length - 1]).toISOString() : null,
    currentStatus: mvt.length ? mvt[0].direction : null, // mvt is DESC → newest first
    avgTimeInCampusMinutes: daysWithTime ? Math.round(totalMinutes / daysWithTime) : null,
    busiestDay: busiest,
    daysOnCampus: daysWithTime,
    perDay,
    byReason: [...reasonMap.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    byGate: [...gateMap.entries()]
      .map(([gate, count]) => ({ gate, count }))
      .sort((a, b) => b.count - a.count),
  };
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
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as PersonRow[] }); });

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
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as MovementRow[] }); });

  const analytics = buildAnalytics(mvtRows);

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
    analytics,
  });
}

export const GET = withApiChain(implGet, {
  route: "professional leadership viewing a single user's gate movement history",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin", "hostel_manager", "deputy_warden", "supervisor"],
});
