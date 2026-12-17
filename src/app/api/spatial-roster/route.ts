// src/app/api/spatial-roster/route.ts
// GET /api/spatial-roster — live roster nodes for the spatial tree module.
//
// Backed by users, student/employee details, campus occupancy, hierarchy
// relationships (resolved through person_positions), and duty schedule tables.
// No fabricated fallbacks: missing optional tables simply yield empty fields.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { getDefaultRouteForRole } from "@/server/policy/routes";
import { roleLabel } from "@/lib/role-meta";
import type { Role } from "@/lib/roles";
import type { AuthContext } from "@/lib/authContext";

interface SpatialRosterUserRow {
  id: string;
  name: string;
  role: string;
  unique_id: string;
  designation: string | null;
  employee_id: string | null;
  roll: string | null;
  year: number | null;
  section: string | null;
  hostel_block: string | null;
  department_label: string | null;
  current_status: string | null;
}

interface RelationshipRow {
  source_type: "user" | "position";
  source_id: string;
  target_type: "user" | "position";
  target_id: string;
  relationship: "reports_to" | "supervises";
}

interface OccupantRow {
  position_id: string;
  user_id: string;
}

interface DutyShiftRow {
  user_id: string;
  weekday: number;
  shift_type: string;
}

interface DutyInstanceRow {
  user_id: string;
  shift_type: string;
  start_hm: string;
  end_hm: string;
  status: string;
}

// Matches /api/org-map access: students, guardians and parents cannot list
// the institutional roster.
const SPATIAL_ROSTER_ROLES: Role[] = [
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "dean",
  "hod",
  "faculty",
  "supervisor",
  "operator",
  "worker",
  "staff",
  "hostel_manager",
  "deputy_warden",
  "caretaker",
  "mess_incharge",
  "chief_warden",
  "oie",
  "exam_branch",
  "exam_superintendent",
  "emo",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_INDEX: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };

const EXEC_ROLES = new Set([
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "dean",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
]);
const ACAD_ROLES = new Set(["hod", "faculty", "class_advisor", "mentor"]);

function clusterForRole(role: string): "exec" | "acad" | "ops" {
  if (EXEC_ROLES.has(role)) return "exec";
  if (ACAD_ROLES.has(role)) return "acad";
  return "ops";
}

function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

function initialsFor(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

function fallbackTierForRole(role: string): number {
  if (role === "principal" || role === "vice_principal") return 0;
  if (["admin", "sysadmin", "dean"].includes(role)) return 1;
  if (["hod", "hostel_manager", "deputy_warden", "supervisor"].includes(role)) return 2;
  return 3;
}

async function loadHierarchy(userIds: Set<string>): Promise<Map<string, string>> {
  const { rows: relationships } = await query<RelationshipRow>(
    `SELECT source_type, source_id::text AS source_id,
            target_type, target_id::text AS target_id, relationship
       FROM hierarchy_relationships
      WHERE status = 'active'
        AND relationship IN ('reports_to', 'supervises')
        AND effective_from <= CURRENT_DATE
        AND (effective_to IS NULL OR effective_to > CURRENT_DATE)`,
  );
  if (relationships.length === 0) return new Map();

  const { rows: occupants } = await query<OccupantRow>(
    `SELECT position_id::text AS position_id, user_id::text AS user_id
       FROM person_positions
      WHERE is_occupant = TRUE
        AND effective_from <= CURRENT_DATE
        AND (effective_to IS NULL OR effective_to > CURRENT_DATE)`,
  );
  const positionToUsers = new Map<string, string[]>();
  for (const row of occupants) {
    const list = positionToUsers.get(row.position_id) ?? [];
    list.push(row.user_id);
    positionToUsers.set(row.position_id, list);
  }
  const resolve = (type: "user" | "position", id: string): string[] =>
    type === "user" ? [id] : positionToUsers.get(id) ?? [];

  const parentByUser = new Map<string, string>();
  for (const rel of relationships) {
    const child =
      rel.relationship === "reports_to"
        ? { type: rel.source_type, id: rel.source_id }
        : { type: rel.target_type, id: rel.target_id };
    const parent =
      rel.relationship === "reports_to"
        ? { type: rel.target_type, id: rel.target_id }
        : { type: rel.source_type, id: rel.source_id };
    for (const childId of resolve(child.type, child.id)) {
      if (!userIds.has(childId)) continue;
      for (const parentId of resolve(parent.type, parent.id)) {
        if (!userIds.has(parentId) || parentId === childId) continue;
        if (!parentByUser.has(childId) || rel.relationship === "reports_to") {
          parentByUser.set(childId, parentId);
        }
      }
    }
  }

  // Break reporting cycles so tier computation terminates.
  for (const start of parentByUser.keys()) {
    const seen = new Set<string>([start]);
    let current = parentByUser.get(start);
    while (current) {
      if (seen.has(current)) {
        parentByUser.delete(start);
        break;
      }
      seen.add(current);
      current = parentByUser.get(current);
    }
  }
  return parentByUser;
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  let userRows: SpatialRosterUserRow[];
  try {
    const { rows } = await query<SpatialRosterUserRow>(
      `SELECT u.id::text AS id, u.name, u.role, u.unique_id,
              e.designation, e.employee_id,
              s.roll, s.year, s.section, s.hostel_block,
              COALESCE(d.code, d.name) AS department_label,
              co.current_status
         FROM users u
         LEFT JOIN employee_details e ON e.user_id = u.id
         LEFT JOIN student_details s ON s.user_id = u.id
         LEFT JOIN departments d ON d.code = u.department_id
         LEFT JOIN campus_occupancy co ON co.user_id = u.id
        WHERE u.status = 'ACTIVE'
        ORDER BY u.role, u.name
        LIMIT 200`,
    );
    userRows = rows;
  } catch {
    return fail("SERVICE_UNAVAILABLE", "Spatial roster data is temporarily unavailable.", 503);
  }

  const userIds = new Set(userRows.map((u) => u.id));
  const scopedIds = userRows.map((u) => u.id);

  let parentByUser = new Map<string, string>();
  try {
    parentByUser = await loadHierarchy(userIds);
  } catch {
    parentByUser = new Map();
  }
  const hasResolvedHierarchy = [...parentByUser.values()].some((pid) => userIds.has(pid));

  const shiftsByUser = new Map<string, Map<number, string>>();
  try {
    const { rows } = await query<DutyShiftRow>(
      `SELECT user_id::text AS user_id, weekday, shift_type
         FROM duty_shifts
        WHERE enabled = TRUE AND user_id = ANY($1::uuid[])`,
      [scopedIds],
    );
    for (const row of rows) {
      const idx = WEEKDAY_INDEX[row.weekday];
      if (idx === undefined) continue;
      const map = shiftsByUser.get(row.user_id) ?? new Map<number, string>();
      map.set(idx, capitalize(row.shift_type));
      shiftsByUser.set(row.user_id, map);
    }
  } catch {
    // Optional scheduling table; weekly roster stays empty.
  }

  const instancesByUser = new Map<string, string[]>();
  try {
    const { rows } = await query<DutyInstanceRow>(
      `SELECT user_id::text AS user_id, shift_type, status,
              to_char(starts_at, 'HH24:MI') AS start_hm,
              to_char(ends_at, 'HH24:MI') AS end_hm
         FROM duty_instances
        WHERE shift_date = CURRENT_DATE AND user_id = ANY($1::uuid[])
        ORDER BY starts_at`,
      [scopedIds],
    );
    for (const row of rows) {
      const list = instancesByUser.get(row.user_id) ?? [];
      list.push(`${capitalize(row.shift_type)} duty · ${row.start_hm}–${row.end_hm} (${row.status})`);
      instancesByUser.set(row.user_id, list);
    }
  } catch {
    // Optional scheduling table; today's slots stay empty.
  }

  const nodes = userRows.map((u) => {
    const roleLower = (u.role ?? "").toLowerCase();
    const onCampus = u.current_status === "IN";
    const offCampus = u.current_status === "OUT";
    const status = onCampus ? "On Campus" : offCampus ? "Off Campus" : "Active";
    const statusTone: "emerald" | "amber" = offCampus ? "amber" : "emerald";
    const parentId = parentByUser.get(u.id) ?? null;
    const weekly = shiftsByUser.get(u.id);

    let defaultRoute: string;
    try {
      defaultRoute = getDefaultRouteForRole(u.role);
    } catch {
      defaultRoute = `/profile/${u.id}`;
    }

    const roleContexts = [roleLabel(u.role)];
    if (u.department_label) roleContexts.push(u.department_label);
    if (u.year || u.section) {
      roleContexts.push(
        [u.year ? `Year ${u.year}` : null, u.section ? `Section ${u.section}` : null]
          .filter(Boolean)
          .join(" · "),
      );
    }
    if (u.hostel_block) roleContexts.push(`Hostel ${u.hostel_block}`);

    return {
      id: u.id,
      initials: initialsFor(u.name),
      name: u.name,
      role: u.designation ?? roleLabel(u.role),
      status,
      statusTone,
      roleContexts,
      clusterId: clusterForRole(roleLower),
      parentId,
      tier: 0,
      code: u.employee_id ?? u.roll ?? u.unique_id,
      scope: u.department_label ?? (u.hostel_block ? `Hostel ${u.hostel_block}` : "Institutional Scope"),
      presence: onCampus
        ? "On campus (live occupancy)"
        : offCampus
          ? "Off campus (live occupancy)"
          : "Active account · no gate scan today",
      slots: instancesByUser.get(u.id) ?? [],
      weekRoster: WEEKDAY_LABELS.map((day, idx) => ({
        day,
        state: weekly?.get(idx) ?? "—",
        alert: false,
      })),
      links: [
        { label: `${roleLabel(u.role)} workspace`, route: defaultRoute, primary: true },
        { label: "View Profile", route: `/profile/${u.id}`, primary: false },
      ],
    };
  });

  const nodeIds = new Set(nodes.map((n) => n.id));
  const tierById = new Map<string, number>();
  const depthOf = (id: string, stack: Set<string>): number => {
    const cached = tierById.get(id);
    if (cached !== undefined) return cached;
    const parentId = parentByUser.get(id);
    if (!parentId || !nodeIds.has(parentId) || stack.has(id)) {
      tierById.set(id, 0);
      return 0;
    }
    stack.add(id);
    const depth = depthOf(parentId, stack) + 1;
    tierById.set(id, depth);
    return depth;
  };
  for (const node of nodes) {
    const parentId = node.parentId;
    if (parentId && nodeIds.has(parentId)) {
      node.tier = hasResolvedHierarchy ? depthOf(node.id, new Set()) : fallbackTierForRole(node.role);
    } else {
      node.parentId = null;
      node.tier = hasResolvedHierarchy ? 0 : fallbackTierForRole(node.role);
    }
  }

  return ok({
    kpis: {
      totalActive: nodes.length,
      onCampus: nodes.filter((n) => n.status === "On Campus").length,
      onDutyToday: nodes.filter((n) => n.slots.length > 0).length,
    },
    clusters: [
      { id: "exec", label: "Executive & Delegations", count: nodes.filter((n) => n.clusterId === "exec").length },
      { id: "acad", label: "Academic Depts", count: nodes.filter((n) => n.clusterId === "acad").length },
      { id: "ops", label: "Hostel, Gate & Exam Ops", count: nodes.filter((n) => n.clusterId === "ops").length },
    ],
    nodes,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: SPATIAL_ROSTER_ROLES });
