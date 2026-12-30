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
import {
  computeAttendanceAggregate,
  attendanceOnTrack,
  type AttendanceAggregate,
} from "@/lib/attendance/profile-policy";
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

/**
 * Raw attendance rows for one student over a window (or all-time when
 * `days` is null). Returns null when the source query FAILED — the caller
 * must then report "integration unavailable", never an empty 0% aggregate.
 * An empty (but successful) result is honest "no data".
 */
async function rawAttendanceRows(
  studentId: string,
  days: number | null,
): Promise<Array<{ status: string | null }> | null> {
  try {
    const where =
      days === null
        ? ""
        : `AND date >= (CURRENT_DATE - ($2::int - 1))`;
    const { rows } = await query<{ status: string | null }>(
      `SELECT status FROM public.attendance_records
        WHERE person_id = $1::uuid ${where}`,
      days === null ? [studentId] : [studentId, days],
    );
    return rows ?? [];
  } catch {
    return null;
  }
}

function emptyAggregate(): AttendanceAggregate {
  return computeAttendanceAggregate([]);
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

  // 2) Attendance aggregates — 30-day AND all-time, both computed with the
  //    shared honest policy (src/lib/attendance/profile-policy.ts): pending /
  //    not_scheduled rows are excluded from the denominator, 'excused' is its
  //    own category, and zero conducted sessions yields pct=null (never a
  //    fabricated 0% or 100%). A FAILED source query yields
  //    dataStatus='unavailable' so the UI can distinguish outage from no data.
  const rows30 = await rawAttendanceRows(studentId, 30);
  const rowsAll = await rawAttendanceRows(studentId, null);
  const agg30: AttendanceAggregate = rows30 === null
    ? { ...emptyAggregate(), dataStatus: "unavailable" }
    : computeAttendanceAggregate(rows30);
  const aggAll: AttendanceAggregate = rowsAll === null
    ? { ...emptyAggregate(), dataStatus: "unavailable" }
    : computeAttendanceAggregate(rowsAll);

  // On-Track indicator against the configured eligibility threshold (the
  // same config the exam-eligibility verdict uses). Null when no data.
  let eligibleMinPct = 75;
  try {
    const v = await resolveAttendanceVerdict({ userId: studentId });
    eligibleMinPct = v.config.eligibleMinPct;
  } catch {
    // threshold unavailable: fall back to the configured default only for the
    // indicator; the percentages themselves never depend on it.
  }
  const onTrack30 = attendanceOnTrack(agg30, eligibleMinPct);
  const onTrackAll = attendanceOnTrack(aggAll, eligibleMinPct);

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

  // 7) Open integrity issues for THIS student — the "Pending correction"
  //    status source (spec §8). Only issues whose entity_id is the student.
  const issueRows = await safeRows<{ rule: string; severity: string; status: string }>(
    `SELECT rule, severity, status
       FROM public.integrity_issues
      WHERE entity_id = $1::uuid
        AND status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`,
    [studentId],
  );
  const integrity = {
    openIssues: issueRows.length,
    rules: issueRows.map((r) => r.rule),
    pendingCorrection: issueRows.length > 0,
  };

  return ok({
    studentId,
    identity,
    attendance: {
      // 30-day window (kept for backward compatibility with existing callers).
      present: agg30.present,
      absent: agg30.absent,
      late: agg30.late,
      excused: agg30.excused,
      total: agg30.total,
      pct: agg30.pct,
      dataStatus: agg30.dataStatus,
      onTrack: onTrack30,
      // All-time window (new, spec §2C).
      allTime: {
        present: aggAll.present,
        absent: aggAll.absent,
        late: aggAll.late,
        excused: aggAll.excused,
        total: aggAll.total,
        pct: aggAll.pct,
        dataStatus: aggAll.dataStatus,
        onTrack: onTrackAll,
      },
      eligibleMinPct,
    },
    verdict,
    timeline: timelineRows,
    movement: {
      byDay: movementRows,
      today: todayRows[0] ?? null,
    },
    complaints,
    integrity,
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
