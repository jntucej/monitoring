// /api/students/[id]/overview
// GET — one self-scoped, professional-facing record for a single student,
// returning everything an admin-level role (HOD, Principal, Vice-Principal,
// Supervisor, Admin, Sysadmin) needs when they open a student's record:
//
//   identity      — users + student_details (roll/year/section/hostel/warden)
//   attendance    — aggregate 30-day P/A/L + the config-driven verdict
//                   (eligible/condonation/attendance floor + hall-ticket gate)
//   timeline      — last 14 days P/A/L counts (for the trend chart)
//   movement      — last 14 days IN/OUT counts by day + today's in/out state
//                   + curfew-violation count
//   residential   — hostel block / room / curfew / warden + student_type
//   complaints    — open complaints against this student
//
// Null-tolerant: every loader degrades to empty on a missing row/table —
// never a 500, never fabricated data. Strictly reads the target student only;
// the caller's role is the authorization floor (server re-enforces per-row).
//
// This is the data source for the per-student infographic panel on the shared
// StudentDetail surface (HOD / Principal / Vice-Principal / Admin / Sysadmin).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { resolveAttendanceVerdict } from "@/server/policy/attendance-verdict";
import type { AuthContext } from "@/lib/authContext";

// Path shape: /api/students/<id>/overview → the id is the second-to-last
// segment (the last is "overview"), matching the sibling /attendance and
// /movements routes.
function idFromPath(req: NextRequest): string {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  return decodeURIComponent(segs[segs.length - 2] ?? "");
}

async function safeRows<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[],
): Promise<T[]> {
  try {
    const { rows } = await query<T>(sql, (params ?? []) as never[]);
    return rows ?? [];
  } catch {
    return [];
  }
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const studentId = idFromPath(req);
  if (!studentId) return fail("VALIDATION_ERROR", "studentId missing", 400);

  // 1) Identity: the user row + the student_details layer (hostel, warden…).
  const identityRows = await safeRows<Record<string, unknown>>(
    `SELECT u.id, u.name, u.email, u.phone, u.unique_id AS "uniqueId", u.status,
            u.department_id AS "departmentId",
            sd.roll, sd.year, sd.section, sd.batch, sd.student_type AS "studentType",
            sd.gender, sd.hostel_block AS "hostelBlock", sd.room_number AS "roomNumber",
            sd.hostel_curfew_time AS "hostelCurfewTime",
            wd.name AS "wardenName"
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.users wd ON wd.id = sd.warden_id
      WHERE u.id = $1::uuid`,
    [studentId],
  );
  const identity: Record<string, unknown> | null =
    identityRows.length > 0 ? { ...identityRows[0] } : null;

  // 2) Attendance aggregate (30-day P/A/L) — same source as the sibling API.
  const aggRows = await safeRows<{ present: number; absent: number; late: number; total: number }>(
    `SELECT
       COUNT(*) FILTER (WHERE LOWER(status) = 'present')::int AS present,
       COUNT(*) FILTER (WHERE LOWER(status) = 'absent')::int AS absent,
       COUNT(*) FILTER (WHERE LOWER(status) IN ('late','delayed'))::int AS late,
       COUNT(*)::int AS total
      FROM public.attendance_records
     WHERE person_id = $1::uuid
       AND date >= CURRENT_DATE - INTERVAL '30 days'`,
    [studentId],
  );
  const agg = aggRows[0] ?? { present: 0, absent: 0, late: 0, total: 0 };

  // 3) 14-day attendance timeline (per-day P/A/L).
  const timelineRows = await safeRows<{ day: string; present: number; absent: number; late: number }>(
    `SELECT to_char(date, 'YYYY-MM-DD') AS day,
            COUNT(*) FILTER (WHERE LOWER(status) = 'present')::int AS present,
            COUNT(*) FILTER (WHERE LOWER(status) = 'absent')::int AS absent,
            COUNT(*) FILTER (WHERE LOWER(status) IN ('late','delayed'))::int AS late
       FROM public.attendance_records
      WHERE person_id = $1::uuid
        AND date >= CURRENT_DATE - INTERVAL '14 days'
      GROUP BY to_char(date, 'YYYY-MM-DD')
      ORDER BY day ASC`,
    [studentId],
  );

  // 4) 14-day movement timeline (per-day IN/OUT) + today's state + curfew flags.
  const movementRows = await safeRows<{ day: string; ins: number; outs: number }>(
    `SELECT to_char(date_trunc('day', timestamp), 'YYYY-MM-DD') AS day,
            COUNT(*) FILTER (WHERE direction = 'IN')::int AS ins,
            COUNT(*) FILTER (WHERE direction = 'OUT')::int AS outs
       FROM public.movement_logs
      WHERE user_id = $1::uuid
        AND timestamp >= date_trunc('day', NOW()) - INTERVAL '14 days'
      GROUP BY to_char(date_trunc('day', timestamp), 'YYYY-MM-DD')
      ORDER BY day ASC`,
    [studentId],
  );

  const todayRows = await safeRows<{
    day: string;
    check_in: string | null;
    check_out: string | null;
    curfew_violations: number;
  }>(
    `SELECT to_char(date_trunc('day', timestamp), 'YYYY-MM-DD') AS day,
            MIN(CASE WHEN direction = 'IN' THEN timestamp END) AS check_in,
            MAX(CASE WHEN direction = 'OUT' THEN timestamp END) AS check_out,
            COUNT(*) FILTER (WHERE curfew_violation) AS curfew_violations
       FROM public.movement_logs
      WHERE user_id = $1::uuid
        AND timestamp >= date_trunc('day', NOW())
      GROUP BY to_char(date_trunc('day', timestamp), 'YYYY-MM-DD')`,
    [studentId],
  );

  // 5) Open complaints against this student. Complaints link to a person via
  //    on_behalf_of_id (the student's unique_id / roll), so resolve the roll
  //    first, then count unresolved complaints about this student. Best-effort:
  //    degrades to zero rather than blocking the record.
  let complaints: { open: number; total: number } = { open: 0, total: 0 };
  const roll = (identity?.roll as string | undefined) ?? (identity?.uniqueId as string | undefined);
  if (roll) {
    const complaintRows = await safeRows<{ open: number; total: number }>(
      `SELECT COUNT(*) FILTER (WHERE LOWER(status) NOT IN ('resolved','closed','archived'))::int AS open,
              COUNT(*)::int AS total
         FROM public.complaints
        WHERE deleted_at IS NULL
          AND on_behalf_of_id = $1`,
      [roll],
    );
    complaints = complaintRows[0] ?? { open: 0, total: 0 };
  }

  // 6) Config-driven attendance verdict (eligible/condonation floor + gate).
  let verdict: Record<string, unknown> | null = null;
  try {
    const v = await resolveAttendanceVerdict({ userId: studentId });
    verdict = {
      status: v.status,
      aggregatePct: Math.round(v.aggregatePct),
      targetPct: v.config.eligibleMinPct,
      condonationFloorPct: v.config.condonationMinPct,
      conductedPeriods: v.conductedPeriods,
      hallTicketLocked: v.hallTicketLocked,
      safeBunksOrNeeded: v.safeBunksOrNeeded,
      condonationRemedyAvailable: v.condonationRemedyAvailable,
    };
  } catch {
    verdict = null; // verdict is optional context; never block the record on it.
  }

  return ok({
    studentId,
    identity,
    attendance: {
      present: agg.present,
      absent: agg.absent,
      late: agg.late,
      total: agg.total,
      pct: agg.total > 0 ? Math.round((agg.present / agg.total) * 100) : 0,
    },
    verdict,
    timeline: timelineRows,
    movement: {
      byDay: movementRows,
      today: todayRows[0] ?? null,
    },
    complaints,
  });
}

export const GET = withApiChain(implGet, {
  route:
    "professional roles viewing another student's full record — HOD, Principal, Vice-Principal, Supervisor, Admin, Sysadmin (faculty read via the sibling routes).",
  requiredRole: [
    "admin",
    "sysadmin",
    "principal",
    "vice_principal",
    "hod",
    "dean",
    "supervisor",
  ],
});
