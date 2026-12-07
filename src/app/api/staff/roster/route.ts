/* eslint-disable */
// /api/staff/roster — leadership-tier categorized staff roster with
// drill-down payloads. Serves the Principal / Vice-Principal / Admin /
// SysAdmin "People → Staff" view: a 5-category grouping of every non-student
// employee, plus per-row operational detail (today's first-in / last-out,
// open approvals/watches, designation + department + SLA state) so the UI
// can open a stackable Entity Inspector without a second round-trip.
//
// The 5 leadership categories mirror the governance spec:
//   1. academic_exam    — faculty, hod, vice_principal, oie, exam_branch,
//                         exam_superintendent, mess_incharge, emo
//   2. admin_desk       — admin, staff, operator, caretaker
//   3. technical_lab    — lab_assistant, support_staff, maintenance,
//                         technical roles
//   4. hostel_estate_security_library
//                         — chief_warden, deputy_warden, hostel_manager,
//                         mess_incharge, supervisor, worker, security roles
//   5. outsourced_contract — OUTSOURCED / CONTRACT employment type rows
//
// Authorization: principal, vice_principal, admin, sysadmin only.
// All data derives from existing, role-readable tables: users,
// employee_details, movement_logs, workflow.approvals (when present).

import { NextRequest } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";
import {
  type LeadershipCategory,
  type RosterGroup,
  groupRosterRows,
  filterRoster,
} from "@/lib/staff-roster";
import type { RosterOverflow } from "@/lib/staff-roster-contract";

export const dynamic = "force-dynamic";

interface RosterResponse {
  success: boolean;
  data: {
    date: string;
    total: number;
    active: number;
    open_approvals: number;
    open_watches: number;
    groups: RosterGroup[];
    /** Control-overflow indicators (rules 1 & 4) for the leadership view. */
    overflow: RosterOverflow;
  };
}

async function implGet(req: NextRequest, _opts: { auth: AuthContext }) {
  const url = new URL(req.url);
  const categoryFilter = url.searchParams.get("category") as
    | LeadershipCategory
    | null;
  const departmentFilter = url.searchParams.get("department");
  const roleFilter = url.searchParams.get("role");
  const search = (url.searchParams.get("q") || "").trim();

  const today = getIstDateString();

  // ── 1. Base roster: users + employee_details + department name ─────────
  // `query` throws on DB error (retries 3× then propagates); the withApiChain
  // error normalizer upstream turns that into a 500 JSON response.
  let baseRows: { rows: any[] };
  try {
    const r = await query<any>(
      `SELECT
         u.id AS user_id,
         u.name AS name,
         u.email,
         u.phone,
         u.role,
         u.status,
         ed.department_id AS department_code,
         d.name AS department_name,
         ed.designation,
         ed.staff_category,
         u.department_id
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
       LEFT JOIN public.departments d ON d.code = COALESCE(ed.department_id, u.department_id)
       WHERE u.role IN (
         'faculty','hod','dean','oie','exam_branch','exam_superintendent',
         'controller_examinations','addl_controller_academic','addl_controller_results',
         'addl_controller_automation','mess_incharge','emo','principal','vice_principal',
         'admin','sysadmin','staff','operator','caretaker',
         'deputy_warden','hostel_manager','supervisor','worker','chief_warden'
       )
         AND u.status = 'ACTIVE'
       ORDER BY u.name ASC`,
      [],
    );
    baseRows = { rows: r.rows };
  } catch (err) {
    return new Response(JSON.stringify({
      success: false,
      error: { code: "DB_ERROR", message: (err as Error).message },
    }), { status: 500, headers: { "Content-Type": "application/json" } });
  }

  const userIds = baseRows.rows.map((r) => r.user_id as string);

  // ── 2. Today's movement (first-in / last-out per staff member) ─────────
  // Range-filter on the IST day window so Postgres can use an index on
  // timestamp instead of a non-sargable `date(...) = today` expression.
  let movementMap = new Map<string, { firstIn: string | null; lastOut: string | null }>();
  if (userIds.length) {
    // today is "YYYY-MM-DD" in IST; build the IST day boundaries.
    const istDayStart = new Date(`${today}T00:00:00+05:30`).toISOString();
    const istDayEnd = new Date(`${today}T23:59:59.999+05:30`).toISOString();
    try {
      const mv = await query<any>(
        `SELECT user_id,
                 MIN(CASE WHEN direction = 'IN'  THEN timestamp END) AS first_in,
                 MAX(CASE WHEN direction = 'OUT' THEN timestamp END) AS last_out
           FROM public.movement_logs
           WHERE user_id = ANY($1::uuid[])
             AND timestamp >= $2::timestamptz
             AND timestamp <= $3::timestamptz
           GROUP BY user_id`,
        [userIds, istDayStart, istDayEnd],
      );
      movementMap = new Map(
        mv.rows.map((r) => [r.user_id, { firstIn: r.first_in ?? null, lastOut: r.last_out ?? null }]),
      );
    } catch {
      // Tolerant: movement_logs may not exist in every deployment.
    }
  }

  // ── 3. Open approvals & watches per staff (best-effort, tolerant) ─────
  // Open approval counts come from the `permissions` table (the workflow
  // request ledger; `requester_user_id` is the person who must act). The
  // deadline_watches ledger has no per-owner index (watches key off
  // entity_id), so watch counts are intentionally left at 0 here — the
  // principal's own SLA heatmap already surfaces breach counts. Both are
  // wrapped so a missing table degrades to zero, never a 500.
  let openApprovals = new Map<string, number>();
  if (userIds.length) {
    try {
      const ap = await query<any>(
        `SELECT requester_user_id AS uid, COUNT(*)::int AS n
           FROM public.permissions
           WHERE requester_user_id = ANY($1::uuid[])
             AND status IN ('PENDING','ESCALATED')
           GROUP BY requester_user_id`,
        [userIds],
      );
      openApprovals = new Map(ap.rows.map((r) => [r.uid, r.n]));
    } catch { /* table may not exist */ }
  }

  // ── 3b. Control-overflow layer (rules 1 & 4): open + breached watches,
  //    per-stage SLA breach cells, and the LLM circuit-breaker state. All
  //    read from the real kernel tables; each wrapped so a missing table
  //    degrades to zero/neutral, never a 500. This is the Level-2/3
  //    "SLA/overflow alerts" the leadership roster needs before drill-down.
  let openWatchesTotal = 0;
  let breachedWatchesTotal = 0;
  try {
    const dw = await query<any>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'OPEN')::int      AS open_w,
         COUNT(*) FILTER (WHERE status = 'BREACHED')::int  AS breached_w
        FROM public.deadline_watches`,
      [],
    );
    openWatchesTotal = dw.rows[0]?.open_w ?? 0;
    breachedWatchesTotal = dw.rows[0]?.breached_w ?? 0;
  } catch { /* table may not exist */ }

  let slaCells: RosterOverflow["sla_cells"] = [];
  try {
    const sl = await query<any>(
      `SELECT p.current_stage AS stage,
               COUNT(*)::int AS total,
               SUM(CASE WHEN p.sla_deadline >= now() THEN 1 ELSE 0 END)::int AS within_sla,
               SUM(CASE WHEN p.sla_deadline < now() THEN 1 ELSE 0 END)::int AS breached
          FROM public.permissions p
         WHERE p.status = 'PENDING'
           AND p.sla_deadline IS NOT NULL
         GROUP BY p.current_stage
         HAVING p.current_stage IS NOT NULL AND p.current_stage <> ''
         ORDER BY p.current_stage`,
      [],
    );
    slaCells = sl.rows.map((r) => ({
      stage: r.stage,
      total: Number(r.total),
      withinSla: Number(r.within_sla ?? 0),
      breached: Number(r.breached ?? 0),
      rate:
        Number(r.total) > 0
          ? Math.round((Number(r.within_sla ?? 0) / Number(r.total)) * 100)
          : 0,
    }));
  } catch { /* permissions may not exist */ }

  let llmCircuitOpen = false;
  try {
    const cb = await query<any>(
      `SELECT COALESCE(MAX(circuit_open), FALSE)::boolean AS open
         FROM public.llm_circuit_state`,
      [],
    );
    llmCircuitOpen = cb.rows[0]?.open === true;
  } catch { /* table may not exist */ }

  // ── 4. Assemble input rows, then group + filter + KPI via the shared
  //    staff-roster module (single source of truth for category mapping).
  const inputs = baseRows.rows.map((r) => {
    const mv = movementMap.get(r.user_id as string);
    return {
      user_id: r.user_id as string,
      name: r.name as string,
      email: r.email as string | null,
      phone: r.phone as string | null,
      role: (r.role as string) || "",
      status: r.status as string,
      designation: (r.designation as string | null) ?? null,
      department_code: (r.department_code as string | null) ?? null,
      department_name: (r.department_name as string | null) ?? null,
      staff_category: (r.staff_category as string | null) ?? null,
      first_in: mv?.firstIn ?? null,
      last_out: mv?.lastOut ?? null,
      last_activity_at: mv?.lastOut ?? mv?.firstIn ?? null,
      open_approvals: openApprovals.get(r.user_id as string) ?? 0,
      open_watches: 0,
    };
  });

  // Annotate each row with its leadership category + presence, then group.
  const allGroups = groupRosterRows(inputs).groups;
  // Apply the active URL filters (category / department / role / q).
  const groups: RosterGroup[] = filterRoster(allGroups, {
    category: categoryFilter,
    department: departmentFilter,
    role: roleFilter,
    search,
  });

  const kpi = groupRosterRows(inputs);
  const overflow: RosterOverflow = {
    open_watches: openWatchesTotal,
    breached_watches: breachedWatchesTotal,
    sla_cells: slaCells,
    llm_circuit_open: llmCircuitOpen,
  };
  const payload: RosterResponse = {
    success: true,
    data: {
      date: today,
      total: kpi.total,
      active: kpi.active,
      open_approvals: kpi.open_approvals,
      open_watches: overflow.open_watches,
      groups,
      overflow,
    },
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

// Chain: RBAC → rate-limit → handler. `withAuthorization` returns a
// route-level function; `withRateLimit` wraps that with a user-scoped bucket.
const authed = withAuthorization(implGet, {
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin"],
});

export const GET = withRateLimit(authed, {
  keyPrefix: "staff-roster",
  maxRequests: 30,
});
