// /api/admin/workforce/attendance
//
// Unified attendance + movement ledger for the *workforce* — everyone who is
// not a student: faculty, staff, security (gate supervisors/operators) and
// workers. The student attendance surface (/admin/attendance) is separate
// because it derives from class registers; the workforce derives from gate
// movement (movement_logs) and, for workers, worker_attendance_logs.
//
// GET  ?date=YYYY-MM-DD&category=all|faculty|staff|security|worker&search=
//   → { date, category, summary, people[] }
//     Each person carries firstIn / lastOut / lastDirection / status plus the
//     complete ordered movement record for that day (every IN and OUT).
//
// POST { action: "mark"|"correct", personId, direction, reason?, logId? }
//   → records a manual IN/OUT (or a correction) in the canonical store for
//     that person's role: movement_logs for faculty/staff/security,
//     worker_attendance_logs for workers.
//
// Authorization: admin, sysadmin, principal, vice_principal, supervisor.
// These are the roles that own workforce oversight. HOD/faculty/students
// cannot read or mutate other people's movements through this route.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { isUuid } from "@/lib/utils";
import { ok, fail } from "@/server/http/response";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

type Category = "faculty" | "staff" | "security" | "worker";

// Role → workforce category. Kept explicit so a new role never silently
// becomes visible here: it must be added deliberately.
const CATEGORY_ROLES: Record<Category, string[]> = {
  faculty: [
    "faculty",
    "hod",
    "principal",
    "vice_principal",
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
  ],
  security: ["supervisor", "operator"],
  worker: ["worker"],
};

const ALL_ROLES = Array.from(new Set(Object.values(CATEGORY_ROLES).flat()));

const ROLE_TO_CATEGORY: Record<string, Category> = (() => {
  const map: Record<string, Category> = {};
  for (const [cat, roles] of Object.entries(CATEGORY_ROLES)) {
    for (const r of roles) map[r] = cat as Category;
  }
  return map;
})();

// Shift start used to flag late arrivals. Academic staff start later than
// gate/security and facility workers.
const LATE_CUTOFF_MIN: Record<Category, number> = {
  faculty: 9 * 60 + 15,
  staff: 9 * 60 + 15,
  security: 8 * 60,
  worker: 8 * 60,
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  gate_name: string | null;
  timestamp: string;
  is_manual: boolean | null;
  is_correction: boolean | null;
  source: "gate" | "worker";
}

export interface WorkforceMovement {
  id: string;
  direction: "IN" | "OUT";
  timestamp: string;
  gateName: string | null;
  reason: string | null;
  isManual: boolean;
  isCorrection: boolean;
  source: "gate" | "worker";
}

export interface WorkforcePerson {
  id: string;
  name: string;
  role: string;
  category: Category;
  employeeId: string | null;
  designation: string | null;
  department: string | null;
  firstIn: string | null;
  lastOut: string | null;
  lastDirection: "IN" | "OUT" | null;
  status: "on_campus" | "left" | "absent";
  late: boolean;
  movementCount: number;
  movements: WorkforceMovement[];
}

/** Minutes past midnight in IST for an ISO timestamp. */
function istMinutes(iso: string): number {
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

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const dateParam = sp.get("date") ?? "";
  const date = DATE_RE.test(dateParam) ? dateParam : getIstDateString();
  const rawCategory = (sp.get("category") ?? "all").toLowerCase();
  const category: Category | "all" =
    rawCategory === "faculty" ||
    rawCategory === "staff" ||
    rawCategory === "security" ||
    rawCategory === "worker"
      ? rawCategory
      : "all";
  const search = (sp.get("search") ?? "").trim().toLowerCase();

  const roles = category === "all" ? ALL_ROLES : CATEGORY_ROLES[category];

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
      ORDER BY u.name NULLS LAST`,
    [roles],
  ).catch(() => ({ rows: [] as UserRow[] }));

  const people = usersRes.rows;
  const ids = people.map((p) => p.id).filter((id) => isUuid(id));

  let movementRows: MovementRow[] = [];
  if (ids.length > 0) {
    const gateRes = await query<MovementRow>(
      `SELECT id::text AS id,
              user_id::text AS user_id,
              direction,
              reason,
              gate_name,
              timestamp,
              is_manual,
              is_correction,
              'gate'::text AS source
         FROM public.movement_logs
        WHERE user_id = ANY($1::uuid[])
          AND (timestamp AT TIME ZONE 'Asia/Kolkata')::date = $2::date
        ORDER BY timestamp ASC`,
      [ids, date],
    ).catch(() => ({ rows: [] as MovementRow[] }));

    const workerRes = await query<MovementRow>(
      `SELECT id::text AS id,
              worker_id::text AS user_id,
              direction,
              notes AS reason,
              block_id AS gate_name,
              logged_at AS timestamp,
              FALSE AS is_manual,
              FALSE AS is_correction,
              'worker'::text AS source
         FROM public.worker_attendance_logs
        WHERE worker_id = ANY($1::uuid[])
          AND (logged_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
        ORDER BY logged_at ASC`,
      [ids, date],
    ).catch(() => ({ rows: [] as MovementRow[] }));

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

  const result: WorkforcePerson[] = [];
  for (const u of people) {
    const cat = ROLE_TO_CATEGORY[u.role];
    if (!cat) continue;

    const name = u.name ?? u.email ?? "Unknown";
    const dept = u.department_id ?? null;
    const employeeId = u.employee_id ?? u.unique_id ?? null;

    if (search) {
      const hay = `${name} ${employeeId ?? ""} ${u.role} ${dept ?? ""} ${u.designation ?? ""}`.toLowerCase();
      if (!hay.includes(search)) continue;
    }

    const logs = byUser.get(u.id) ?? [];
    const movements: WorkforceMovement[] = logs.map((m) => ({
      id: m.id,
      direction: m.direction === "OUT" ? "OUT" : "IN",
      timestamp: m.timestamp,
      gateName: m.gate_name ?? null,
      reason: m.reason ?? null,
      isManual: Boolean(m.is_manual),
      isCorrection: Boolean(m.is_correction),
      source: m.source,
    }));

    const firstIn = movements.find((m) => m.direction === "IN") ?? null;
    const lastOut = [...movements].reverse().find((m) => m.direction === "OUT") ?? null;
    const last = movements[movements.length - 1] ?? null;

    let status: WorkforcePerson["status"];
    if (!firstIn && !lastOut) status = "absent";
    else if (last?.direction === "IN") status = "on_campus";
    else status = "left";

    const late =
      firstIn != null && istMinutes(firstIn.timestamp) > LATE_CUTOFF_MIN[cat];

    result.push({
      id: u.id,
      name,
      role: u.role,
      category: cat,
      employeeId,
      designation: u.designation ?? null,
      department: dept,
      firstIn: firstIn?.timestamp ?? null,
      lastOut: lastOut?.timestamp ?? null,
      lastDirection: last?.direction ?? null,
      status,
      late,
      movementCount: movements.length,
      movements,
    });
  }

  // On-campus first, then late, then by name — the operational ordering a
  // gate/facilities admin actually wants.
  const rank: Record<WorkforcePerson["status"], number> = {
    on_campus: 0,
    left: 1,
    absent: 2,
  };
  result.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      Number(b.late) - Number(a.late) ||
      a.name.localeCompare(b.name),
  );

  const summary = {
    total: result.length,
    present: result.filter((p) => p.status !== "absent").length,
    onCampus: result.filter((p) => p.status === "on_campus").length,
    left: result.filter((p) => p.status === "left").length,
    absent: result.filter((p) => p.status === "absent").length,
    late: result.filter((p) => p.late).length,
    movements: result.reduce((n, p) => n + p.movementCount, 0),
    byCategory: {
      faculty: result.filter((p) => p.category === "faculty").length,
      staff: result.filter((p) => p.category === "staff").length,
      security: result.filter((p) => p.category === "security").length,
      worker: result.filter((p) => p.category === "worker").length,
    },
  };

  return ok({ date, category, summary, people: result });
}

interface MarkBody {
  action?: string;
  personId?: string;
  direction?: string;
  reason?: string;
  logId?: string;
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as MarkBody;
  const action = String(body.action ?? "mark").toLowerCase();
  const personId = String(body.personId ?? "").trim();
  const direction = String(body.direction ?? "").toUpperCase();

  if (!isUuid(personId)) {
    return fail("BAD_REQUEST", "personId must be a valid user id", 400);
  }
  if (direction !== "IN" && direction !== "OUT") {
    return fail("BAD_REQUEST", "direction must be IN or OUT", 400);
  }
  if (action !== "mark" && action !== "correct") {
    return fail("BAD_REQUEST", "action must be mark or correct", 400);
  }

  // Verify the target is a workforce member. This prevents this route from
  // being used to record movement for students/visitors/parents.
  const userRes = await query<{ id: string; role: string; name: string | null }>(
    `SELECT id::text AS id, role, name FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [personId],
  );
  const target = userRes.rows[0];
  if (!target) return fail("NOT_FOUND", "Person not found", 404);
  if (!ROLE_TO_CATEGORY[target.role]) {
    return fail("FORBIDDEN", "This person is not a workforce member", 403);
  }

  const reason = body.reason ? String(body.reason).slice(0, 500) : null;
  const logId = body.logId && isUuid(body.logId) ? body.logId : null;

  if (target.role === "worker") {
    // Workers have their own canonical ledger.
    const assignRes = await query<{ id: string; block_id: string | null }>(
      `SELECT id::text AS id, block_id
         FROM public.worker_assignments
        WHERE worker_id = $1::uuid AND active = true
        ORDER BY created_at DESC LIMIT 1`,
      [personId],
    ).catch(() => ({ rows: [] as { id: string; block_id: string | null }[] }));
    const assign = assignRes.rows[0];

    const note =
      action === "correct"
        ? `Correction: ${reason ?? "manual correction by admin"}`
        : reason ?? "Manual entry by admin";

    const ins = await query(
      `INSERT INTO public.worker_attendance_logs
         (worker_id, assignment_id, block_id, direction, logged_by, notes)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5::uuid, $6)
       RETURNING id::text AS id, direction, logged_at AS timestamp`,
      [personId, assign?.id ?? null, assign?.block_id ?? null, direction, auth.userId, note],
    );
    return ok({ recorded: ins.rows[0], source: "worker" }, 201);
  }

  // Faculty / staff / security share the gate movement ledger. The DB trigger
  // keeps campus_occupancy and daily_stats in sync on insert.
  const ins = await query(
    `INSERT INTO public.movement_logs
       (user_id, direction, reason, gate_id, gate_name, operator_id, operator_name,
        is_manual, is_correction, original_log_id, correction_reason)
     VALUES ($1::uuid, $2, $3, NULL, $4, $5::uuid, $6, TRUE, $7, $8::uuid, $9)
     RETURNING id::text AS id, direction, timestamp`,
    [
      personId,
      direction,
      reason,
      action === "correct" ? "Manual correction (Admin)" : "Manual entry (Admin)",
      auth.userId,
      auth.email ?? "Admin",
      action === "correct",
      logId,
      action === "correct" ? reason : null,
    ],
  );
  return ok({ recorded: ins.rows[0], source: "gate" }, 201);
}

const ROLES = ["admin", "sysadmin", "principal", "vice_principal", "supervisor"] as const;

export const GET = withApiChain(implGet, {
  route: "/api/admin/workforce/attendance",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "admin-workforce-attendance-get", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/admin/workforce/attendance",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: { keyPrefix: "admin-workforce-attendance-post", maxRequests: 60, windowMs: 60_000 },
});
