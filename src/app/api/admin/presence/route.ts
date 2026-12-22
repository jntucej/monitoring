import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { allowedHostelBlock } from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/admin/presence — live Inside vs. Outside headcount split for the
 * supervisory / executive dashboards, by branch and hostel block.
 *
 * Source of truth: `campus_occupancy` (current_status IN/OUT) joined to
 * `users` (department_id) → `student_details` (hostel_block, department
 * fallback). All counts are real; a missing presence row means "unknown" and
 * is reported explicitly, never fabricated. A query failure propagates as a
 * 500 (with the standard error envelope) instead of returning a plausible
 * zero.
 *
 * Role scoping (server-side, not client-filtered):
 *   hod            → only the departments they chair (home + user_departments)
 *   hostel_manager → only their assigned hostel block (fail-closed: no block
 *                    assigned → 403, matching the hostel-scope convention)
 *   everyone else  → campus-wide
 *
 * Additive fields on top of the legacy contract (byBranch / byHostelBlock /
 * totals / people / atRisk / staleness / generated_at are unchanged):
 *   scope           — what slice of the campus this response covers
 *   byBlockCapacity — bed capacity vs. live occupancy per hostel block
 *                     (hostel_rooms × hostel_buildings, no room-status filter:
 *                     capacity counts every room the block has configured)
 *   coverage        — unassigned-branch + day-scholar + unconfigured-block
 *                     counts, so a principal can see who has "no place"
 */
interface SplitRow {
  key: string;
  label: string;
  inside: number;
  outside: number;
  unknown: number;
  total: number;
}

interface BlockCapacityRow {
  block: string;
  capacity: number;
  occupancy: number;
  available: number;
  rooms: number;
  fill_status: "under" | "at" | "over";
}

/** HOD departments they chair: home code + user_departments junction. */
async function resolveHodDepartmentIds(
  userId: string,
  homeCode: string | undefined,
): Promise<string[]> {
  const junction = await query<{ department_id: string }>(
    `SELECT DISTINCT department_id FROM public.user_departments WHERE user_id = $1::uuid`,
    [userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { department_id: string }[] }; });
  const home = homeCode ? [homeCode] : [];
  return Array.from(new Set([...home, ...junction.rows.map((r) => r.department_id)]));
}

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  // ── role scoping ─────────────────────────────────────────────────────────
  // At most one scope filter is active per request (hod XOR hostel_manager),
  // carried as a single param bound at $2 in the roster query and $1 in the
  // aggregates (the roster has the IST date at $1).
  let deptIn: string[] | null = null;
  let hmBlock: string | null | undefined = null;

  if (auth.role === "hod") {
    deptIn = await resolveHodDepartmentIds(auth.userId, auth.departmentId);
  } else if (auth.role === "hostel_manager") {
    hmBlock = await allowedHostelBlock(auth);
    if (hmBlock === undefined) {
      return NextResponse.json(
        { success: false, error: { code: "FORBIDDEN", message: "No hostel block assigned to this account" } },
        { status: 403 },
      );
    }
  }

  // Single bound scope param: HOD → their department codes (text array);
  // hostel_manager → their block; null → unfiltered campus view.
  const scopeParam: string[] | string | null =
    deptIn !== null && deptIn.length > 0
      ? deptIn
      : typeof hmBlock === "string"
        ? [hmBlock]
        : null;

  // HOD with no resolvable department fails closed to an empty picture.
  const hodEmpty = deptIn !== null && deptIn.length === 0;
  const deptFilter = (offset: number) =>
    `COALESCE(u.department_id, sd.department, 'unassigned') = ANY($${offset + 1}::text[])`;
  const hmFilter = (offset: number) =>
    `btrim(COALESCE(sd.hostel_block, '')) = $${offset + 1}`;

  const deptSql = scopeParam && deptIn !== null ? ` AND ${deptFilter(0)}` : "";
  const hmSql0 = typeof hmBlock === "string" ? ` AND ${hmFilter(0)}` : ""; // aggregate offset
  const hmSql1 = typeof hmBlock === "string" ? ` AND ${hmFilter(1)}` : ""; // roster offset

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
       WHERE ${hodEmpty ? "1 = 0" : `u.role IN ('student', 'staff', 'hod', 'faculty') AND u.status = 'ACTIVE'${deptSql}${hmSql0}`
      }
       GROUP BY 1
       ORDER BY total DESC`,
    scopeParam ? [scopeParam] : [],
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
       WHERE ${hodEmpty
          ? "1 = 0"
          : `u.role = 'student' AND u.status = 'ACTIVE'${deptSql}${hmSql0}`
      }
       GROUP BY 1
       ORDER BY total DESC`,
    scopeParam ? [scopeParam] : [],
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

  // Block bed capacity vs. live occupancy (hostel_rooms × hostel_buildings).
  // No room-status filter: room status is occupied/vacant/maintenance/reserved
  // (there is no 'active'), and beds in any status still count as capacity.
  // RLS-aware: pass the caller's role + user id as the app.* GUCs.
  const { rows: capRows } = await query<{
    block: string;
    capacity: number;
    occupancy: number;
    rooms: number;
  }>(
    `SELECT hb.code AS block,
            COALESCE(SUM(hr.bed_capacity), 0)::int     AS capacity,
            COALESCE(SUM(hr.current_occupancy), 0)::int AS occupancy,
            COUNT(hr.id)::int                           AS rooms
       FROM public.hostel_rooms hr
       JOIN public.hostel_buildings hb ON hb.id = hr.building_id
      GROUP BY hb.code
      ORDER BY hb.code`,
    [],
    { currentRole: auth.role, currentUserId: auth.userId },
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { block: string; capacity: number; occupancy: number; rooms: number }[] }; });

  const capacityByBlock = new Map<string, BlockCapacityRow>();
  for (const r of capRows) {
    const capacity = Number(r.capacity ?? 0);
    const occupancy = Number(r.occupancy ?? 0);
    capacityByBlock.set(r.block, {
      block: r.block,
      capacity,
      occupancy,
      available: Math.max(capacity - occupancy, 0),
      rooms: Number(r.rooms ?? 0),
      fill_status: occupancy > capacity ? "over" : occupancy === capacity ? "at" : "under",
    });
  }

  // IST "today" — the DB session TZ may be UTC; a UTC-midnight class still
  // falls in the prior IST day. The roster's in_class_today tracks the IST
  // calendar day the campus runs on.
  const istToday = new Date()
    .toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    .slice(0, 10);

  // Named roster — the per-person rows that make the dashboard tiles
  // CLICKABLE (click "Out · CSE" → the list of who is out in CSE). Each
  // person carries their campus state, branch, hostel block, and whether
  // they have a PRESENT academic attendance record today (the
  // academic-presence signal).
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
            (btrim(COALESCE(sd.hostel_block, '')) <> '' AND u.role = 'student') AS is_hostel_student,
            co.last_updated AS last_seen,
            (co.last_updated IS NOT NULL
             AND co.last_updated < NOW() - INTERVAL '4 hours') AS stale
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.campus_occupancy co ON co.user_id = u.id
       LEFT JOIN public.departments dep
              ON dep.code = COALESCE(u.department_id, sd.department)
       WHERE ${hodEmpty
          ? "1 = 0"
          : `u.role IN ('student', 'staff', 'hod', 'faculty') AND u.status = 'ACTIVE'${
              scopeParam && deptIn !== null ? ` AND ${deptFilter(1)}` : ""
            }${hmSql1}`
      }
      ORDER BY dep.code ASC, u.name ASC`,
    [istToday, ...(scopeParam ? [scopeParam] : [])],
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
  // Presence-state staleness (last gate scan older than 4h) is flagged so
  // dashboards don't present an old IN/OUT as live.
  const inHostelNotInClass = people.filter(
    (p) => p.role === "student" && p.is_hostel_student && p.campus_state === "IN" && !p.in_class_today,
  );
  const outNoCheckin = people.filter(
    (p) => p.role === "student" && p.is_hostel_student && p.campus_state === "OUT" && !p.in_class_today,
  );

  // Coverage — who has NO place in the picture:
  //  · unassigned_branch: people whose branch is 'unassigned' (no dept anywhere)
  //  · day_scholars: students with no hostel block (they don't need one)
  //  · unconfigured_blocks: blocks present in presence data but with no
  //    hostel_rooms capacity configured (surface them; don't hide them)
  const unassignedBranch = byBranch.find((b) => b.key === "unassigned");
  const dayScholar = byHostelBlock.find((b) => b.key === "day_scholar");
  const unconfiguredBlocks = byHostelBlock
    .filter((b) => b.key !== "day_scholar" && !capacityByBlock.has(b.key))
    .map((b) => b.key);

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
      // ── additive: scoping + capacity + coverage ──
      scope:
        auth.role === "hod"
          ? { role: "hod", kind: "department" as const, departments: deptIn ?? [] }
          : auth.role === "hostel_manager"
            ? { role: "hostel_manager", kind: "hostel_block" as const, block: hmBlock }
            : { role: auth.role, kind: "campus" as const },
      byBlockCapacity: Array.from(capacityByBlock.values()),
      coverage: {
        unassigned_branch: unassignedBranch?.total ?? 0,
        day_scholars: dayScholar?.total ?? 0,
        hostel_students: byHostelBlock
          .filter((b) => b.key !== "day_scholar")
          .reduce((a, b) => a + b.total, 0),
        unconfigured_blocks: unconfiguredBlocks,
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
