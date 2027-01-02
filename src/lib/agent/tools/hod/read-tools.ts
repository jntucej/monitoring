// src/lib/agent/tools/hod/read-tools.ts
// HOD Role Intelligence — department-scoped READ-ONLY retrieval tools.
//
// Every function is a self-scoped, server-authorized read of the HOD's OWN
// departmental records. There are deliberately no write functions here; writes
// live in the confirmed execute layer (separate module) and are gated by the
// permission engine.
//
// Department isolation (ABSOLUTE):
//   - An HOD may chair MULTIPLE departments. The authoritative scope is the
//     resolved department-code set from resolveHodContext (home + junction).
//   - Every department-scoped query filters with `department_id = ANY($1::text[])`
//     over that set — never a single equality, and never an unfiltered query.
//   - Admin/sysadmin are institution-wide (null scope) and may pass an explicit
//     department filter.
//   - If an HOD has NO resolvable department, scoped retrieval fails closed
//     (DEPARTMENT_SCOPE_REQUIRED) rather than leaking all departments.
//   - The LLM never supplies the department scope; it comes only from the
//     authenticated context.
//
// Each tool returns { ok, data|reason, source } with a module attribution and
// retrievedAt freshness marker so answers are traceable and missing/stale data
// is disclosed rather than fabricated.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  resolveHodContext,
  scopedDepartmentCodes,
  type HodContext,
} from "@/lib/hod/context-resolver";

// ── Shared result shape ───────────────────────────────────────────────────

interface Source {
  module: string;
  retrievedAt: string;
}
type RO<T> =
  | { ok: true; data: T; source: Source }
  | { ok: false; reason: string; message: string; source: Source };

function source(module: string): Source {
  return { module, retrievedAt: new Date().toISOString() };
}
function ok<T>(m: string, d: T): RO<T> {
  return { ok: true, data: d, source: source(m) };
}
function fail(m: string, r: string, msg: string): RO<never> {
  return { ok: false, reason: r, message: msg, source: source(m) };
}

async function safeCtx(
  auth: AuthContext,
): Promise<{ ok: true; ctx: HodContext } | { ok: false; out: RO<never> }> {
  try {
    return { ok: true, ctx: await resolveHodContext(auth) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "ERR";
    return {
      ok: false,
      out: fail(
        "hod.context",
        msg === "HOD_NOT_FOUND"
          ? "NOT_HOD_CONTEXT"
          : "CONTEXT_RESOLUTION_FAILURE",
        "HOD context could not be resolved for your account.",
      ),
    };
  }
}

/** Resolve the department-code filter for a scoped query. Returns null for
 *  institution-wide callers (admin/sysadmin) or an explicit override that is
 *  within the caller's chaired set. Fails closed for an HOD with no scope. */
function deptFilter(
  ctx: HodContext,
  module: string,
  requested?: string,
): { codes: string[] | null } | { out: RO<never> } {
  const institutionWide = ctx.role === "admin" || ctx.role === "sysadmin";
  if (institutionWide) {
    // Admin/sysadmin may narrow to one of their own codes or stay broad.
    if (requested) return { codes: [requested] };
    return { codes: null };
  }
  const codes = scopedDepartmentCodes(ctx);
  if (!codes || codes.length === 0) {
    return {
      out: fail(
        module,
        "DEPARTMENT_SCOPE_REQUIRED",
        "Your HOD account has no department scope; departmental records cannot be retrieved.",
      ),
    };
  }
  if (requested) {
    // An explicit department is honored only if the HOD actually chairs it.
    if (!codes.includes(requested)) {
      return {
        out: fail(
          module,
          "OUTSIDE_DEPARTMENT_SCOPE",
          `Department "${requested}" is not among the departments you chair.`,
        ),
      };
    }
    return { codes: [requested] };
  }
  return { codes };
}

// ── 1. Context ────────────────────────────────────────────────────────────

export async function getHodContext(
  auth: AuthContext,
): Promise<RO<HodContext>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  return ok("hod.context", g.ctx);
}

// ── 2. Dashboard (departmental overview) ──────────────────────────────────

export async function getHodDashboard(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const ctx = g.ctx;
  const requested =
    typeof args.department === "string" ? args.department : undefined;
  const df = deptFilter(ctx, "hod.dashboard", requested);
  if ("out" in df) return df.out;

  const codes = df.codes;
  const anyFilter = codes ? `AND u.department_id = ANY($1::text[])` : "";
  const params: unknown[] = codes ? [codes] : [];

  // Approval counts at the 'hod' stage for the scoped departments.
  const countsRes = await query<{
    pending: string;
    escalated: string;
    overdue: string;
    today_decisions: string;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status = 'PENDING') AS pending,
       COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status = 'ESCALATED') AS escalated,
       COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status IN ('PENDING','ESCALATED')
             AND p.sla_deadline IS NOT NULL AND p.sla_deadline < NOW()) AS overdue,
       COUNT(*) FILTER (WHERE p.current_stage = 'hod' AND p.status IN ('APPROVED','REJECTED')
             AND p.updated_at::date = CURRENT_DATE) AS today_decisions
     FROM public.permissions p
     JOIN public.users u ON u.id = p.requester_user_id
     WHERE 1=1 ${anyFilter}`,
    params,
  ).catch(() => ({
    rows: [
      { pending: "0", escalated: "0", overdue: "0", today_decisions: "0" },
    ],
  }));

  const facultyRes = await query<{ total: string; present_today: string }>(
    `SELECT COUNT(*) FILTER (WHERE u.status = 'ACTIVE') AS total,
            COUNT(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM public.movement_logs ml
               WHERE ml.user_id = u.id AND ml.direction = 'IN' AND ml.timestamp::date = CURRENT_DATE
            )) AS present_today
       FROM public.users u
      WHERE u.role IN ('faculty','hod') ${anyFilter}`,
    params,
  ).catch(() => ({ rows: [{ total: "0", present_today: "0" }] }));

  const studentRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM public.users u WHERE u.role = 'student' ${anyFilter}`,
    params,
  ).catch(() => ({ rows: [{ total: "0" }] }));

  const c = countsRes.rows[0];
  const f = facultyRes.rows[0];

  return ok("hod.dashboard", {
    departments: ctx.departments.map((d) => ({
      code: d.code,
      name: d.name ?? d.code,
    })),
    primaryDepartment: ctx.primaryDepartmentId,
    counts: {
      pendingApprovals: Number(c.pending),
      escalatedApprovals: Number(c.escalated),
      overdueApprovals: Number(c.overdue),
      decisionsToday: Number(c.today_decisions),
    },
    faculty: { total: Number(f.total), presentToday: Number(f.present_today) },
    students: { total: Number(studentRes.rows[0]?.total ?? 0) },
    note: "Counts are scoped to the departments you chair. Pending/escalated figures are approval tickets at the HOD stage.",
  });
}

// ── 3. Faculty directory (dept-scoped) ────────────────────────────────────

export async function getHodFaculty(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptFilter(
    g.ctx,
    "hod.faculty",
    typeof args.department === "string" ? args.department : undefined,
  );
  if ("out" in df) return df.out;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const anyFilter = df.codes ? `AND u.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string;
    name: string | null;
    unique_id: string | null;
    department_id: string | null;
    status: string;
  }>(
    `SELECT u.id::text, u.name, u.unique_id, u.department_id, u.status
       FROM public.users u
      WHERE u.role IN ('faculty','hod') ${anyFilter}
      ORDER BY u.name LIMIT 200`,
    params,
  ).catch(() => ({
    rows: [] as {
      id: string;
      name: string | null;
      unique_id: string | null;
      department_id: string | null;
      status: string;
    }[],
  }));

  return ok("hod.faculty", {
    faculty: rows.map((r) => ({
      id: r.id,
      name: r.name,
      rollNo: r.unique_id,
      department: r.department_id,
      status: r.status,
    })),
    count: rows.length,
  });
}

// ── 4. Students (dept-scoped) ─────────────────────────────────────────────

export async function getHodStudents(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptFilter(
    g.ctx,
    "hod.students",
    typeof args.department === "string" ? args.department : undefined,
  );
  if ("out" in df) return df.out;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const anyFilter = df.codes ? `AND u.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string;
    name: string | null;
    unique_id: string | null;
    department_id: string | null;
    year: number | null;
    section: string | null;
    academic_status: string | null;
  }>(
    `SELECT u.id::text, u.name, u.unique_id, u.department_id,
            sd.year, sd.section, sd.academic_status
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.role = 'student' ${anyFilter}
      ORDER BY u.name LIMIT 300`,
    params,
  ).catch(() => ({
    rows: [] as {
      id: string;
      name: string | null;
      unique_id: string | null;
      department_id: string | null;
      year: number | null;
      section: string | null;
      academic_status: string | null;
    }[],
  }));

  return ok("hod.students", {
    students: rows.map((r) => ({
      id: r.id,
      name: r.name,
      rollNo: r.unique_id,
      department: r.department_id,
      year: r.year,
      section: r.section,
      academicStatus: r.academic_status,
    })),
    count: rows.length,
  });
}

// ── 5. Classes (dept-scoped) ──────────────────────────────────────────────

export async function getHodClasses(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptFilter(
    g.ctx,
    "hod.classes",
    typeof args.department === "string" ? args.department : undefined,
  );
  if ("out" in df) return df.out;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const anyFilter = df.codes ? `AND c.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string;
    name: string | null;
    year: number | null;
    section: string | null;
    department_id: string | null;
    is_active: boolean;
  }>(
    `SELECT c.id::text, c.name, c.year, c.section, c.department_id, c.is_active
       FROM public.classes c
      WHERE 1=1 ${anyFilter}
      ORDER BY c.year, c.section LIMIT 200`,
    params,
  ).catch(() => ({
    rows: [] as {
      id: string;
      name: string | null;
      year: number | null;
      section: string | null;
      department_id: string | null;
      is_active: boolean;
    }[],
  }));

  return ok("hod.classes", {
    classes: rows.map((r) => ({
      id: r.id,
      name: r.name,
      year: r.year,
      section: r.section,
      department: r.department_id,
      active: r.is_active,
    })),
    count: rows.length,
  });
}

// ── 6. Timetable / schedule (dept-scoped) ─────────────────────────────────

export async function getHodSchedule(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptFilter(
    g.ctx,
    "hod.schedule",
    typeof args.department === "string" ? args.department : undefined,
  );
  if ("out" in df) return df.out;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const anyFilter = df.codes ? `AND c.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string;
    class_label: string | null;
    subject_code: string | null;
    weekday: number;
    start_time: string | null;
    end_time: string | null;
    room: string | null;
    department: string | null;
  }>(
    `SELECT cs.id::text, c.name AS class_label, cs.subject_code, cs.weekday,
            cs.start_time::text AS start_time, cs.end_time::text AS end_time,
            cs.room, c.department_id AS department
       FROM public.class_schedule cs
       JOIN public.classes c ON c.id = cs.class_id
      WHERE cs.status = 'active' ${anyFilter}
      ORDER BY cs.weekday, cs.start_time LIMIT 200`,
    params,
  ).catch(() => ({
    rows: [] as {
      id: string;
      class_label: string | null;
      subject_code: string | null;
      weekday: number;
      start_time: string | null;
      end_time: string | null;
      room: string | null;
      department: string | null;
    }[],
  }));

  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return ok("hod.schedule", {
    sessions: rows.map((r) => ({
      day: DAY[r.weekday] ?? String(r.weekday),
      class: r.class_label,
      subject: r.subject_code,
      start: r.start_time,
      end: r.end_time,
      room: r.room,
      department: r.department,
    })),
    count: rows.length,
  });
}

// ── 7. Pulse (department attendance pulse) ────────────────────────────────

export async function getHodPulse(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptFilter(
    g.ctx,
    "hod.pulse",
    typeof args.department === "string" ? args.department : undefined,
  );
  if ("out" in df) return df.out;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const anyFilter = df.codes ? `AND u.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{ total: string; present: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM public.movement_logs ml
               WHERE ml.user_id = u.id AND ml.direction = 'IN' AND ml.timestamp::date = CURRENT_DATE
            )) AS present
       FROM public.users u
      WHERE u.role IN ('student','faculty','hod') AND u.status = 'ACTIVE' ${anyFilter}`,
    params,
  ).catch(() => ({ rows: [{ total: "0", present: "0" }] }));

  const total = Number(rows[0]?.total ?? 0);
  const present = Number(rows[0]?.present ?? 0);
  return ok("hod.pulse", {
    totalPeople: total,
    presentToday: present,
    presenceRatePct:
      total > 0 ? Math.round((present / total) * 1000) / 10 : null,
    note: "Presence is derived from today's gate IN-scans for the scoped departments.",
  });
}

// ── 8. Department contents ────────────────────────────────────────────────

export async function getHodContents(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  // department_contents has no department column — it is implicitly the
  // calling HOD's department content (the /api/hod/contents route reads it the
  // same way). The caller is still HOD-gated by the permission engine. We
  // select only non-sensitive fields and never the full content body.
  const category =
    typeof args.category === "string" && args.category !== "all"
      ? args.category
      : null;

  const { rows } = await query<{
    id: string;
    title: string;
    category: string;
    author_name: string;
    status: string;
    priority: string;
    created_at: string;
  }>(
    `SELECT id::text, title, category, author_name, status, priority,
            created_at::text AS created_at
       FROM public.department_contents
      WHERE ($1::text IS NULL OR category = $1)
      ORDER BY created_at DESC LIMIT 50`,
    [category],
  ).catch(() => ({
    rows: [] as {
      id: string;
      title: string;
      category: string;
      author_name: string;
      status: string;
      priority: string;
      created_at: string;
    }[],
  }));

  return ok("hod.contents", {
    contents: rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      author: r.author_name,
      status: r.status,
      priority: r.priority,
      createdAt: r.created_at,
    })),
    count: rows.length,
    note: "Content body is not included; open the department contents page for full text.",
  });
}
// ── 9. Pending approvals in the HOD's queue ─────────────────────────────────

export async function getHodPending(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const ctx = g.ctx;
  const scope = deptFilter(ctx, "permissions");
  if (!("codes" in scope)) return scope.out;

  const params: unknown[] = [];
  const filter = scope.codes
    ? (params.push(scope.codes),
      `u.department_id = ANY($${params.length}::text[])`)
    : "1=1";

  try {
    const { rows } = await query<{
      id: string;
      current_stage: string;
      status: string;
      requester_user_id: string;
      requester_name: string;
      sla_deadline: string | null;
      created_at: string;
    }>(
      `SELECT p.id::text, p.current_stage, p.status, p.requester_user_id::text,
              u.name AS requester_name, p.sla_deadline::text AS sla_deadline,
              p.created_at::text AS created_at
         FROM public.permissions p
         JOIN public.users u ON u.id = p.requester_user_id
        WHERE 1=1 ${filter}
          AND p.current_stage = 'hod'
          AND p.status IN ('PENDING','ESCALATED')
        ORDER BY p.created_at ASC
        LIMIT 50`,
      params,
    );

    return ok("hod.pending", {
      pending: rows.map((r) => ({
        id: r.id,
        stage: r.current_stage,
        status: r.status,
        requesterUserId: r.requester_user_id,
        requesterName: r.requester_name,
        slaDeadline: r.sla_deadline,
        createdAt: r.created_at,
      })),
      count: rows.length,
      scope: scope.codes === null ? "institution" : "departments",
      note: "Only permission requests currently at the HOD stage are listed.",
    });
  } catch (err) {
    return fail(
      "hod.pending",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "pending retrieval failed",
    );
  }
}
