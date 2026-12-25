/**
 * GET /api/attendance/hierarchy
 *
 * Unified attendance across the entire institutional hierarchy:
 *   staff · faculty · students · security/workers
 *
 * Aggregates from movement_logs (gate scans) plus attendance_records
 * (faculty-taken class attendance) plus worker_attendance_logs (worker check-ins).
 *
 * Query params:
 *   date      — YYYY-MM-DD (default today)
 *   role      — student | faculty | staff | worker | security | all (default all)
 *   department — department filter (optional)
 *   from/to   — date range override
 *
 * Response: { success: true, data: { summary: {...}, rows: HierarchyRow[] } }
 */

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface HierarchyRow {
  id: string;
  name: string;
  roll: string | null;
  role: string;
  department: string | null;
  year: number | null;
  section: string | null;
  direction: string | null;        // IN / OUT / null
  lastSeen: string | null;         // last movement_log timestamp
  attendanceStatus: string | null; // present | absent | late (from attendance_records)
  presentCount: number;            // present marks today (from attendance_records)
  absentCount: number;
  gateCount: number;               // movement_logs count today
}

interface Summary {
  total: number;
  present: number;
  absent: number;
  late: number;
  byRole: Record<string, { total: number; present: number; absent: number }>;
}

function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const date = sp.get("date") || fmtDate(new Date());
  const roleFilter = sp.get("role") || "all";
  const departmentFilter = sp.get("department") || undefined;

  const start = new Date(`${date}T00:00:00`);
  const end = new Date(`${date}T23:59:59.999`);

  // ── 1. Movement logs for all roles on this date ──────────────────────
  // Gate scans tell us who was IN/OUT on campus. Build a per-person
  // latest-direction + count from movement_logs.
  const movementParams: unknown[] = [start, end];
  let movementWhere = `WHERE l.timestamp >= $1 AND l.timestamp <= $2`;
  if (roleFilter !== "all") {
    movementWhere += ` AND u.role = $${movementParams.push(roleFilter)}`;
  }
  if (departmentFilter) {
    movementWhere += ` AND (u.department_id = $${movementParams.push(departmentFilter)}
       OR u.student_details->>'department' = $${movementParams.push(departmentFilter)}
       OR u.student_details::text ILIKE $${movementParams.push(`%${departmentFilter}%`)})`;
  }

  const movementRows = await query<{
    user_id: string;
    name: string;
    role: string;
    unique_id: string | null;
    department_id: string | null;
    direction: string | null;
    timestamp: string | null;
    location_name: string | null;
  }>(`
    SELECT l.user_id, u.name, u.role, u.unique_id, u.department_id,
           l.direction, l.timestamp, g.name AS location_name
    FROM public.movement_logs l
    JOIN public.users u ON u.id = l.user_id
    LEFT JOIN public.locations g ON g.id = l.location_id
    ${movementWhere}
  `, movementParams);

  // Aggregate per person: latest IN/OUT direction + count
  const personMap = new Map<string, {
    id: string; name: string; role: string; roll: string | null;
    department: string | null; year: number | null; section: string | null;
    lastDirection: string | null; lastSeen: string | null; gateCount: number;
    attendanceStatus: string | null;
    presentCount: number;
    absentCount: number;
  }>();

  for (const r of (movementRows.rows ?? movementRows)) {
    const key = r.user_id;
    const existing = personMap.get(key);
    const department = r.department_id;
    if (!existing) {
      personMap.set(key, {
        id: r.user_id, name: r.name, role: r.role, roll: r.unique_id,
        department, year: null, section: null,
        lastDirection: r.direction, lastSeen: r.timestamp, gateCount: 1,
        attendanceStatus: null, presentCount: 0, absentCount: 0,
      });
    } else {
      if (!r.timestamp || !existing.lastSeen || new Date(r.timestamp) > new Date(existing.lastSeen)) {
        existing.lastDirection = r.direction;
        existing.lastSeen = r.timestamp;
      }
      existing.gateCount += 1;
    }
  }

  // ── 2. Faculty-taken attendance_records for students today ───────────
  // attendance_records has (person_id, status: present|absent|late, date)
  const attendanceParams: unknown[] = [date];
  let attendanceWhere = `WHERE ar.date = $1`;
  if (departmentFilter) {
    attendanceWhere += ` AND (sd.department = $${attendanceParams.push(departmentFilter)}
       OR sd.year = $${attendanceParams.push(departmentFilter)})`;
  }

  const attendanceRows = await query<{
    person_id: string;
    status: string;
    present_count: number;
    absent_count: number;
  }>(`
    SELECT ar.person_id, ar.status,
           COUNT(*) FILTER (WHERE ar.status = 'present') AS present_count,
           COUNT(*) FILTER (WHERE ar.status = 'absent') AS absent_count
    FROM public.attendance_records ar
    ${attendanceWhere}
    GROUP BY ar.person_id, ar.status
  `, attendanceParams);

  for (const r of (attendanceRows.rows ?? attendanceRows)) {
    const existing = personMap.get(r.person_id);
    if (existing) {
      existing.attendanceStatus = r.status;
      existing.presentCount = Number(r.present_count ?? 0);
      existing.absentCount = Number(r.absent_count ?? 0);
    } else {
      // Student with attendance_records but no movement log today → still count them
      personMap.set(r.person_id, {
        id: r.person_id, name: "", role: "student", roll: null,
        department: null, year: null, section: null,
        lastDirection: null, lastSeen: null, gateCount: 0,
        attendanceStatus: r.status,
        presentCount: Number(r.present_count ?? 0),
        absentCount: Number(r.absent_count ?? 0),
      });
    }
  }

  // ── 3. Worker attendance logs (workers/security) ─────────────────────
  const workerParams: unknown[] = [start, end];
  let workerWhere = `WHERE l.logged_at >= $1 AND l.logged_at <= $2`;
  if (departmentFilter) {
    workerWhere += ` AND (u.department_id = $${workerParams.push(departmentFilter)})`;
  }

  const workerRows = await query<{
    worker_id: string;
    worker_name: string;
    worker_code: string | null;
    direction: string | null;
    logged_at: string | null;
    worker_type_label: string | null;
  }>(`
    SELECT l.worker_id, u.name AS worker_name, u.unique_id AS worker_code,
           l.direction, l.logged_at,
           rc.label AS worker_type_label
    FROM public.worker_attendance_logs l
    JOIN public.users u ON u.id = l.worker_id
    LEFT JOIN public.ref_categories rc
      ON rc.domain = 'worker_type' AND rc.code = u.student_details->>'worker_type'
    ${workerWhere}
  `, workerParams);

  for (const r of (workerRows.rows ?? workerRows)) {
    const existing = personMap.get(r.worker_id);
    if (existing) {
      if (!r.logged_at || !existing.lastSeen || new Date(r.logged_at) > new Date(existing.lastSeen)) {
        existing.lastDirection = r.direction;
        existing.lastSeen = r.logged_at;
      }
      existing.role = existing.role === "worker" ? existing.role : "worker";
      existing.gateCount += 1;
    } else {
      personMap.set(r.worker_id, {
        id: r.worker_id, name: r.worker_name, role: "worker", roll: r.worker_code,
        department: null, year: null, section: null,
        lastDirection: r.direction, lastSeen: r.logged_at, gateCount: 1,
        attendanceStatus: null, presentCount: 0, absentCount: 0,
      });
    }
  }

  // ── 4. Resolve missing names/departments from users ──────────────────
  const ids = Array.from(personMap.keys()).filter(id => {
    const p = personMap.get(id)!;
    return !p.name || !p.department;
  });

  if (ids.length > 0) {
    const userRows = await query<{
      id: string; name: string | null; role: string | null;
      unique_id: string | null; department_id: string | null;
      student_details: any;
    }>(
      `SELECT id, name, role, unique_id, department_id, student_details
         FROM public.users WHERE id = ANY($1)`, [ids]
    );
    for (const u of (userRows.rows ?? userRows)) {
      const p = personMap.get(u.id);
      if (p) {
        if (!p.name && u.name) p.name = u.name;
        if (!p.department) {
          p.department = u.department_id ||
            u.student_details?.department ||
            u.student_details?.course ||
            null;
        }
      }
    }
  }

  // ── 5. Build rows + summary ─────────────────────────────────────────
  const rows: HierarchyRow[] = [];
  const summary: Summary = { total: 0, present: 0, absent: 0, late: 0, byRole: {} };

  for (const [, p] of personMap) {
    const direction = p.lastDirection || null;
    const attendanceStatus = p.attendanceStatus ||
      (direction === "IN" ? "present" : direction === "OUT" ? "absent" : null);

    const roleKey = p.role === "worker" ? "worker" :
      p.role === "faculty" ? "faculty" :
      p.role === "staff" ? "staff" :
      p.role === "security" ? "security" : "student";

    const row: HierarchyRow = {
      id: p.id,
      name: p.name || "—",
      roll: p.roll,
      role: roleKey,
      department: p.department,
      year: p.year,
      section: p.section,
      direction,
      lastSeen: p.lastSeen,
      attendanceStatus,
      presentCount: p.presentCount ?? 0,
      absentCount: p.absentCount ?? 0,
      gateCount: p.gateCount,
    };
    rows.push(row);

    summary.total += 1;
    if (attendanceStatus === "present") summary.present += 1;
    else if (attendanceStatus === "absent") summary.absent += 1;
    else if (attendanceStatus === "late") summary.late += 1;

    const byRole = summary.byRole[roleKey] ??= { total: 0, present: 0, absent: 0 };
    byRole.total += 1;
    if (attendanceStatus === "present") byRole.present += 1;
    else if (attendanceStatus === "absent") byRole.absent += 1;
  }

  rows.sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""));

  return ok({ success: true, data: { summary, rows, date } });
}

export const GET = withAuthorization(handleGet);