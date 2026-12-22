// Shared workforce-attendance loader.
//
// One source of truth for "who works here and when were they in/out" so the
// admin-wide ledger (/api/admin/workforce/attendance) and the department-scoped
// HOD view (/api/hod/workforce) cannot drift apart.
//
// The workforce is everyone who is not a student/visitor/parent: faculty,
// staff, security (supervisors/operators) and workers. Gate movement comes
// from movement_logs; workers may also be tracked in worker_attendance_logs.

import { query } from "@/lib/postgres";
import { isUuid } from "@/lib/utils";
import { log } from "@/lib/log";

export type WorkforceCategory = "faculty" | "staff" | "security" | "worker";

// Role → category. Explicit so a new role never silently appears here.
export const CATEGORY_ROLES: Record<WorkforceCategory, string[]> = {
  faculty: [
    "faculty",
    "hod",
    "dean",
    "controller_examinations",
    "addl_controller_academic",
    "addl_controller_results",
    "addl_controller_automation",
    "oie",
    "exam_branch",
    "exam_superintendent",
    "mess_incharge",
    "emo",
  ],
  staff: [
    "staff",
    "caretaker",
    "hostel_manager",
    "deputy_warden",
    "chief_warden",
    "admin",
    "sysadmin",
    "principal",
    "vice_principal",
  ],
  security: ["supervisor", "operator"],
  worker: ["worker"],
};

export const ALL_WORKFORCE_ROLES = Array.from(new Set(Object.values(CATEGORY_ROLES).flat()));

export const ROLE_TO_CATEGORY: Record<string, WorkforceCategory> = (() => {
  const map: Record<string, WorkforceCategory> = {};
  for (const [cat, roles] of Object.entries(CATEGORY_ROLES)) {
    for (const r of roles) map[r] = cat as WorkforceCategory;
  }
  return map;
})();

// Shift start used to flag late arrivals (minutes past IST midnight).
export const LATE_CUTOFF_MIN: Record<WorkforceCategory, number> = {
  faculty: 9 * 60 + 15,
  staff: 9 * 60 + 15,
  security: 8 * 60,
  worker: 8 * 60,
};

export interface WorkforceMovement {
  id: string;
  direction: "IN" | "OUT";
  timestamp: string;
  locationName: string | null;
  reason: string | null;
  isManual: boolean;
  isCorrection: boolean;
  source: "gate" | "worker";
}

export interface WorkforcePerson {
  id: string;
  name: string;
  role: string;
  category: WorkforceCategory;
  employeeId: string | null;
  designation: string | null;
  /** employee_details.staff_category, e.g. "assistant_professor", "security". */
  staffCategory: string | null;
  department: string | null;
  firstIn: string | null;
  lastOut: string | null;
  lastDirection: "IN" | "OUT" | null;
  status: "on_campus" | "left" | "absent";
  late: boolean;
  movementCount: number;
  /** true when movements contain consecutive IN-IN or OUT-OUT — a missed scan
   * (they re-entered without logging an exit, or exited without logging an entry). */
  loopholeRisk: boolean;
  /** true when their last movement of the day was an IN (never scanned out). */
  unresolvedExit: boolean;
  movements: WorkforceMovement[];
}

export interface WorkforceSummary {
  total: number;
  present: number;
  onCampus: number;
  left: number;
  absent: number;
  late: number;
  movements: number;
  loopholes: number;
  unresolvedExits: number;
  byCategory: Record<WorkforceCategory, number>;
}

interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  status: string | null;
  unique_id: string | null;
  department_id: string | null;
  employee_id: string | null;
  designation: string | null;
  staff_category: string | null;
}

interface MovementRow {
  id: string;
  user_id: string;
  direction: string;
  reason: string | null;
  location_name: string | null;
  timestamp: string;
  is_manual: boolean | null;
  is_correction: boolean | null;
  source: "gate" | "worker";
}

/** Minutes past midnight in IST for an ISO timestamp. */
export function istMinutes(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hh * 60 + mm;
}

export interface LoadWorkforceArgs {
  /** Role list to include. Defaults to every workforce role. */
  roles?: string[];
  /** IST date string YYYY-MM-DD. */
  date: string;
  /** When set, only people whose department_id matches are returned. */
  departmentId?: string | null;
  /** Case-insensitive name/id/department/designation filter. */
  search?: string;
}

export async function loadWorkforceAttendance({
  roles = ALL_WORKFORCE_ROLES,
  date,
  departmentId,
  search,
}: LoadWorkforceArgs): Promise<{ people: WorkforcePerson[]; summary: WorkforceSummary }> {
  const deptFilter = departmentId ? "AND u.department_id = $2" : "";
  const userParams: unknown[] = departmentId ? [roles, departmentId] : [roles];

  const usersRes = await query<UserRow>(
    `SELECT u.id::text AS id,
            u.name,
            u.email,
            u.role,
            u.status,
            u.unique_id,
            u.department_id,
            ed.employee_id,
            ed.designation,
            ed.staff_category
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
      WHERE u.role = ANY($1::text[])
        ${deptFilter}
      ORDER BY u.name NULLS LAST`,
    userParams,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as UserRow[] }; });

  const peopleRows = usersRes.rows;
  const ids = peopleRows.map((p) => p.id).filter((id) => isUuid(id));

  let movementRows: MovementRow[] = [];
  if (ids.length > 0) {
    const gateRes = await query<MovementRow>(
      `SELECT id::text AS id,
              user_id::text AS user_id,
              direction,
              reason,
              location_name,
              timestamp,
              is_manual,
              is_correction,
              'gate'::text AS source
         FROM public.movement_logs
        WHERE user_id = ANY($1::uuid[])
          AND (timestamp AT TIME ZONE 'Asia/Kolkata')::date = $2::date
        ORDER BY timestamp ASC`,
      [ids, date],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MovementRow[] }; });

    const workerRes = await query<MovementRow>(
      `SELECT id::text AS id,
              worker_id::text AS user_id,
              direction,
              notes AS reason,
              block_id AS location_name,
              logged_at AS timestamp,
              FALSE AS is_manual,
              FALSE AS is_correction,
              'worker'::text AS source
         FROM public.worker_attendance_logs
        WHERE worker_id = ANY($1::uuid[])
          AND (logged_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
        ORDER BY logged_at ASC`,
      [ids, date],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MovementRow[] }; });

    movementRows = [...gateRes.rows, ...workerRes.rows].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
    );
  }

  const byUser = new Map<string, MovementRow[]>();
  for (const m of movementRows) {
    const arr = byUser.get(m.user_id) ?? [];
    arr.push(m);
    byUser.set(m.user_id, arr);
  }

  const q = (search ?? "").trim().toLowerCase();
  const result: WorkforcePerson[] = [];

  for (const u of peopleRows) {
    const cat = ROLE_TO_CATEGORY[u.role];
    if (!cat) continue;

    const name = u.name ?? u.email ?? "Unknown";
    const employeeId = u.employee_id ?? u.unique_id ?? null;

    if (q) {
      const hay = `${name} ${employeeId ?? ""} ${u.role} ${u.department_id ?? ""} ${u.designation ?? ""} ${u.staff_category ?? ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const logs = byUser.get(u.id) ?? [];
    const movements: WorkforceMovement[] = logs.map((m) => ({
      id: m.id,
      direction: m.direction === "OUT" ? "OUT" : "IN",
      timestamp: m.timestamp,
      locationName: m.location_name ?? null,
      reason: m.reason ?? null,
      isManual: Boolean(m.is_manual),
      isCorrection: Boolean(m.is_correction),
      source: m.source,
    }));

    const firstIn = movements.find((m) => m.direction === "IN") ?? null;
    const lastOut = [...movements].reverse().find((m) => m.direction === "OUT") ?? null;
    const last = movements[movements.length - 1] ?? null;

    const status: WorkforcePerson["status"] =
      !firstIn && !lastOut ? "absent" : last?.direction === "IN" ? "on_campus" : "left";

    const late = firstIn != null && istMinutes(firstIn.timestamp) > LATE_CUTOFF_MIN[cat];

    // Loophole detection: consecutive same-direction movements mean at least one
    // scan was missed (re-entry without logged exit, or exit without logged entry).
    let loopholeRisk = false;
    for (let i = 1; i < movements.length; i++) {
      if (movements[i].direction === movements[i - 1].direction) {
        loopholeRisk = true;
        break;
      }
    }

    // Unresolved exit: their last movement of the day was an IN (never scanned out).
    const unresolvedExit = last?.direction === "IN";

    result.push({
      id: u.id,
      name,
      role: u.role,
      category: cat,
      employeeId,
      designation: u.designation ?? null,
      staffCategory: u.staff_category ?? null,
      department: u.department_id ?? null,
      firstIn: firstIn?.timestamp ?? null,
      lastOut: lastOut?.timestamp ?? null,
      lastDirection: last?.direction ?? null,
      status,
      late,
      movementCount: movements.length,
      loopholeRisk,
      unresolvedExit,
      movements,
    });
  }

  const rank: Record<WorkforcePerson["status"], number> = { on_campus: 0, left: 1, absent: 2 };
  result.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      Number(b.late) - Number(a.late) ||
      a.name.localeCompare(b.name),
  );

  const summary: WorkforceSummary = {
    total: result.length,
    present: result.filter((p) => p.status !== "absent").length,
    onCampus: result.filter((p) => p.status === "on_campus").length,
    left: result.filter((p) => p.status === "left").length,
    absent: result.filter((p) => p.status === "absent").length,
    late: result.filter((p) => p.late).length,
    movements: result.reduce((n, p) => n + p.movementCount, 0),
    loopholes: result.filter((p) => p.loopholeRisk).length,
    unresolvedExits: result.filter((p) => p.unresolvedExit).length,
    byCategory: {
      faculty: result.filter((p) => p.category === "faculty").length,
      staff: result.filter((p) => p.category === "staff").length,
      security: result.filter((p) => p.category === "security").length,
      worker: result.filter((p) => p.category === "worker").length,
    },
  };

  return { people: result, summary };
}
