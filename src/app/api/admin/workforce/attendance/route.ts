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
import { log } from "@/lib/log";
import {
  ALL_WORKFORCE_ROLES,
  CATEGORY_ROLES,
  ROLE_TO_CATEGORY,
  loadWorkforceAttendance,
  type WorkforceCategory,
} from "@/lib/workforce/attendance";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const dateParam = sp.get("date") ?? "";
  const date = DATE_RE.test(dateParam) ? dateParam : getIstDateString();
  const rawCategory = (sp.get("category") ?? "all").toLowerCase();
  const category: WorkforceCategory | "all" =
    rawCategory === "faculty" ||
    rawCategory === "staff" ||
    rawCategory === "security" ||
    rawCategory === "worker"
      ? rawCategory
      : "all";
  const search = (sp.get("search") ?? "").trim();

  const roles = category === "all" ? ALL_WORKFORCE_ROLES : CATEGORY_ROLES[category];
  const { people, summary } = await loadWorkforceAttendance({ roles, date, search });

  return ok({ date, category, summary, people });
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
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; block_id: string | null }[] }; });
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
       (user_id, direction, reason, location_id, location_name, operator_id, operator_name,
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
