import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";

/**
 * GET /api/admin/presence — live Inside vs. Outside headcount split for the
 * supervisory / executive dashboards, by branch and hostel block.
 *
 * Source of truth: `campus_occupancy` (current_status IN/OUT) joined to
 * `users` (department_id) → `student_details` (hostel_block, department
 * fallback). All counts are real; a missing presence row means "unknown" and is
 * reported explicitly, never fabricated. A query failure propagates as a 500
 * (with the standard error envelope) instead of returning a plausible zero.
 */
interface SplitRow {
  key: string;
  label: string;
  inside: number;
  outside: number;
  unknown: number;
  total: number;
}

async function handleGet(_req: NextRequest) {
  // By branch (department).
  const { rows: deptRows } = await query<{
    key: string;
    inside: number;
    outside: number;
    unknown: number;
    total: number;
  }>(
    `SELECT
        COALESCE(u.department_id, sd.department, 'unassigned') AS key,
        COUNT(*) FILTER (WHERE co.current_status = 'IN')  AS inside,
        COUNT(*) FILTER (WHERE co.current_status = 'OUT') AS outside,
        COUNT(*) FILTER (WHERE co.current_status IS NULL) AS unknown,
        COUNT(*) AS total
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
      WHERE u.role IN ('student', 'staff', 'hod', 'faculty')
        AND u.status = 'ACTIVE'
      GROUP BY 1
      ORDER BY total DESC`,
  );

  // By hostel block.
  const { rows: blockRows } = await query<{
    key: string;
    inside: number;
    outside: number;
    unknown: number;
    total: number;
  }>(
    `SELECT
        COALESCE(btrim(sd.hostel_block), 'day_scholar') AS key,
        COUNT(*) FILTER (WHERE co.current_status = 'IN')  AS inside,
        COUNT(*) FILTER (WHERE co.current_status = 'OUT') AS outside,
        COUNT(*) FILTER (WHERE co.current_status IS NULL) AS unknown,
        COUNT(*) AS total
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
      WHERE u.role = 'student'
        AND u.status = 'ACTIVE'
      GROUP BY 1
      ORDER BY total DESC`,
  );

  const byBranch: SplitRow[] = deptRows.map((r) => ({
    key: r.key,
    label: r.key === "unassigned" ? "Unassigned" : r.key,
    inside: Number(r.inside ?? 0),
    outside: Number(r.outside ?? 0),
    unknown: Number(r.unknown ?? 0),
    total: Number(r.total ?? 0),
  }));

  const byHostelBlock: SplitRow[] = blockRows.map((r) => ({
    key: r.key,
    label: r.key === "day_scholar" ? "Day scholar" : r.key,
    inside: Number(r.inside ?? 0),
    outside: Number(r.outside ?? 0),
    unknown: Number(r.unknown ?? 0),
    total: Number(r.total ?? 0),
  }));

  // Grand totals across all staff+students.
  const totals = byBranch.reduce(
    (acc, r) => {
      acc.inside += r.inside;
      acc.outside += r.outside;
      acc.unknown += r.unknown;
      acc.total += r.total;
      return acc;
    },
    { inside: 0, outside: 0, unknown: 0, total: 0 },
  );

  // Named roster — the per-person rows that make the dashboard tiles CLICKABLE
  // (click "Out · CSE" → the list of who is out in CSE). Each person carries
  // their campus state, branch, hostel block, and whether they have a PRESENT
  // academic attendance record today (the academic-presence signal).
  // IST-aware "today" — the DB session TZ may be UTC; a UTC-midnight class
  // still falls in the prior IST day. Compute the IST calendar day in JS and
  // bind it, so in_class_today tracks the IST day the campus runs on.
  const istToday = new Date()
    .toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    .slice(0, 10);

  const { rows: peopleRows } = await query<{
    id: string;
    name: string;
    unique_id: string | null;
    role: string;
    branch_key: string;
    branch_label: string;
    hostel_block: string | null;
    campus_state: "IN" | "OUT" | "UNKNOWN";
    in_class_today: boolean;
    is_hostel_student: boolean;
    last_seen: string | null;
    stale: boolean;
  }>(
    `SELECT u.id, u.name, u.unique_id, u.role,
            COALESCE(dep.code, 'UNASSIGNED') AS branch_key,
            COALESCE(dep.code, 'Unassigned') AS branch_label,
            sd.hostel_block,
            CASE co.current_status WHEN 'IN' THEN 'IN' WHEN 'OUT' THEN 'OUT' ELSE 'UNKNOWN' END AS campus_state,
            EXISTS (SELECT 1 FROM public.attendance_records ar
                     WHERE ar.person_id = u.id AND ar.date = $1::date
                       AND LOWER(ar.status) = 'present') AS in_class_today,
            (sd.hostel_block IS NOT NULL AND u.role = 'student') AS is_hostel_student,
            co.last_updated AS last_seen,
            (co.last_updated IS NOT NULL
             AND co.last_updated < NOW() - INTERVAL '4 hours') AS stale
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
       LEFT JOIN public.departments dep
              ON dep.code = COALESCE(u.department_id, sd.department)
      WHERE u.role IN ('student', 'staff', 'hod', 'faculty')
        AND u.status = 'ACTIVE'
      ORDER BY dep.code ASC, u.name ASC`,
    [istToday],
  );

  const people = (peopleRows as unknown as Array<{
    id: string; name: string; unique_id: string | null; role: string;
    branch_key: string; branch_label: string; hostel_block: string | null;
    campus_state: "IN" | "OUT" | "UNKNOWN"; in_class_today: boolean; is_hostel_student: boolean;
    last_seen: string | null; stale: boolean;
  }>).map((p) => ({ ...p }));

  // At-risk cohorts — the flags that must sit at the TOP of the dashboard:
  //  · in_hostel_not_in_class: a hostel student who is on campus (IN) but has
  //    NO present academic attendance today → "in hostel but not going to class".
  //  · out_no_checkin: a hostel student who is OUT with no present class record.
  //
  // "Today" is IST (Asia/Kolkata), not the DB session TZ: a hostel student
  // present early on a UTC-midnight class is still "in class today" until the
  // IST day actually rolls over. Presence-state staleness (last gate scan
  // older than 4h) is flagged so dashboards don't present an old IN/OUT as live.
  const inHostelNotInClass = people.filter(
    (p) => p.role === "student" && p.is_hostel_student && p.campus_state === "IN" && !p.in_class_today,
  );
  const outNoCheckin = people.filter(
    (p) => p.role === "student" && p.is_hostel_student && p.campus_state === "OUT" && !p.in_class_today,
  );

  return NextResponse.json({
    success: true,
    data: {
      byBranch,
      byHostelBlock,
      totals,
      // Clickable, branch-filterable person roster.
      people,
      // At-risk flags (surface these first).
      atRisk: {
        in_hostel_not_in_class: inHostelNotInClass.map((p) => ({
          id: p.id, name: p.name, unique_id: p.unique_id,
          branch: p.branch_label, hostel_block: p.hostel_block,
        })),
        out_no_checkin: outNoCheckin.map((p) => ({
          id: p.id, name: p.name, unique_id: p.unique_id,
          branch: p.branch_label, hostel_block: p.hostel_block,
        })),
        counts: {
          in_hostel_not_in_class: inHostelNotInClass.length,
          out_no_checkin: outNoCheckin.length,
        },
      },
      // Presence-state staleness: how many people's last gate scan is older
      // than 4h, so dashboards can tag an old IN/OUT as "not live".
      staleness: {
        threshold_hours: 4,
        stale_count: people.filter((p) => p.stale).length,
        people_with_presence: people.filter((p) => p.last_seen != null).length,
      },
      generated_at: new Date().toISOString(),
    },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/presence",
  auth: "user",
  requiredRole: ["sysadmin", "admin", "principal", "vice_principal", "hod", "supervisor", "hostel_manager"],
  rateLimit: { keyPrefix: "presence", maxRequests: 30 },
});
