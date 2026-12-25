import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/roles";
import {
  type AreaId,
  type AreaAdapter,
  type OrgMapAreaOption,
  type SpatialNode,
  type SpatialCluster,
  type SpatialDelegation,
  type HueKey,
  type NodeStatus,
} from "@/lib/org-map-adapters";
import { roleLabel } from "@/lib/role-meta";

const ALL_AREAS: AreaId[] = ["institutional", "department", "security", "hostel", "exam"];

// Backend-authored privacy boundary configuration consumed by the spatial UI.
const VP_PRIVACY_BOUNDARY = { areaId: "hostel" as AreaId, minTier: 2 };

const HUE_LABELS: Record<HueKey, string> = {
  indigo: "Academic & Faculty",
  violet: "Operations & Staff",
  emerald: "Security & Hostel",
  amber: "Exams & Mess",
  navy: "Executive & Admin",
  rose: "Students & Families",
};

const AREA_META: Record<
  AreaId,
  {
    shortTitle: string;
    title: string;
    subtitle: string;
    icon: string;
    rosterRoute: string;
  }
> = {
  institutional: {
    shortTitle: "Institutional",
    title: "Institutional Command Map",
    subtitle: "Active staff, faculty and student accounts across the institution",
    icon: "building",
    rosterRoute: "/principal/home",
  },
  department: {
    shortTitle: "Department",
    title: "Department & Academic Map",
    subtitle: "Faculty and department leadership within your scope",
    icon: "graduation",
    rosterRoute: "/faculty/schedule",
  },
  security: {
    shortTitle: "Security",
    title: "Security & Operations Map",
    subtitle: "Security supervisors, operators and support staff",
    icon: "shield",
    rosterRoute: "/supervisor/team/shifts",
  },
  hostel: {
    shortTitle: "Hostel & Mess",
    title: "Hostel & Mess Operations Map",
    subtitle: "Hostel leadership, caretakers and mess operations",
    icon: "home",
    rosterRoute: "/hostel-manager/rooms",
  },
  exam: {
    shortTitle: "Examination",
    title: "Examination Branch Map",
    subtitle: "Examination controllers, branch staff and superintendents",
    icon: "clipboard",
    rosterRoute: "/oie/candidate-attendance",
  },
};

const DEPARTMENT_ROLES = ["hod", "faculty", "class_advisor", "mentor"];
const SECURITY_ROLES = ["supervisor", "security_lead", "operator", "worker", "staff", "security"];
const HOSTEL_ROLES = [
  "hostel_manager",
  "deputy_warden",
  "caretaker",
  "mess_incharge",
  "chief_warden",
];
const EXAM_ROLES = [
  "oie",
  "exam_branch",
  "exam_superintendent",
  "chief_superintendent",
  "emo",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
];

function allowedAreasForRole(role: string): AreaId[] {
  switch (role) {
    case "sysadmin":
    case "super_admin":
    case "admin":
    case "principal":
    case "vice_principal":
    case "dean":
      return ALL_AREAS;
    case "hod":
    case "faculty":
    case "class_advisor":
    case "mentor":
      return ["department"];
    case "supervisor":
    case "security_lead":
    case "operator":
    case "worker":
    case "staff":
    case "security":
      return ["security"];
    case "hostel_manager":
    case "deputy_warden":
    case "caretaker":
    case "mess_incharge":
    case "chief_warden":
      return ["hostel"];
    case "oie":
    case "exam_branch":
    case "exam_superintendent":
    case "chief_superintendent":
    case "emo":
    case "controller_examinations":
    case "addl_controller_academic":
    case "addl_controller_results":
    case "addl_controller_automation":
      return ["exam"];
    default:
      return [];
  }
}

function defaultAreaForRole(role: string): AreaId {
  return allowedAreasForRole(role)[0] ?? "institutional";
}

function roleArea(role: string): AreaId {
  if (DEPARTMENT_ROLES.includes(role)) return "department";
  if (SECURITY_ROLES.includes(role)) return "security";
  if (HOSTEL_ROLES.includes(role)) return "hostel";
  if (EXAM_ROLES.includes(role)) return "exam";
  return "institutional";
}

// ── Semantic hue system: role family → hue ────────────────────────────────
function hueForRole(role: string): HueKey {
  if (["principal", "vice_principal", "admin", "sysadmin", "dean"].includes(role)) return "navy";
  if (["controller_examinations", "addl_controller_academic", "addl_controller_results", "addl_controller_automation"].includes(role)) {
    return "navy";
  }
  if (["oie", "exam_branch", "exam_superintendent", "chief_superintendent", "emo"].includes(role)) return "amber";
  if (["hod", "faculty", "class_advisor", "mentor"].includes(role)) return "indigo";
  if (["staff", "worker", "operator", "caretaker"].includes(role)) return "violet";
  if (["supervisor", "security_lead", "security", "hostel_manager", "deputy_warden", "chief_warden", "mess_incharge", "warden"].includes(role)) {
    return "emerald";
  }
  if (["student", "guardian", "parent"].includes(role)) return "rose";
  return "indigo";
}

/**
 * Documented fallback used ONLY when no active hierarchy relationship resolves
 * among the users returned for this area. Real reporting lines always win.
 */
function fallbackTierForRole(role: string): number {
  if (["principal", "vice_principal"].includes(role)) return 0;
  if (
    [
      "admin",
      "sysadmin",
      "dean",
      "controller_examinations",
      "addl_controller_academic",
      "addl_controller_results",
      "addl_controller_automation",
      "oie",
      "chief_warden",
      "chief_superintendent",
      "exam_superintendent",
    ].includes(role)
  ) {
    return 1;
  }
  if (["hod", "hostel_manager", "deputy_warden", "supervisor", "security_lead"].includes(role)) return 2;
  return 3;
}

export interface DbUser {
  id: string;
  name: string;
  role: string;
  status: string;
  department_id?: string | null;
  unique_id?: string | null;
  department_label?: string | null;
  roll?: string | null;
  year?: number | null;
  section?: string | null;
  hostel_block?: string | null;
  /** Number of active class periods this user teaches (senior dual-capacity signal). */
  teaching_periods?: number;
  /**
   * Acting-capacity / dual-role relationships sourced from
   * hierarchy_relationships: `delegates_to`, `acts_on_behalf_of`,
   * `coordinates_with`. Lets the map render badges like "Also teaches CSE-1A"
   * or "Acting EEE HOD" next to the primary role.
   */
  acting_capacities?: Array<{
    label: string | null;
    relationship: string;
    scope_id: string | null;
    expires: string | null;
  }>;
}

interface RelationshipRow {
  source_type: "user" | "position";
  source_id: string;
  target_type: "user" | "position";
  target_id: string;
  relationship: "reports_to" | "supervises";
}

interface PositionOccupantRow {
  position_id: string;
  user_id: string;
}

interface DutyShiftRow {
  user_id: string;
  weekday: number;
  shift_type: string;
  start_time: string;
  end_time: string;
}

interface DutyInstanceRow {
  user_id: string;
  shift_type: string;
  start_hm: string;
  end_hm: string;
  status: string;
}

interface DelegationRow {
  delegator_id: string;
  delegatee_id: string;
  role: string;
  expires_at: string;
}

interface CurrentDelegation {
  delegator_id: string;
  delegatee_id: string;
  role: string;
  expires_at: string;
}

const WEEKDAY_INDEX: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

function initialsFor(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function emptyAdapter(areaId: AreaId): AreaAdapter {
  const meta = AREA_META[areaId];
  return {
    id: areaId,
    shortTitle: meta.shortTitle,
    title: meta.title,
    subtitle: meta.subtitle,
    personaBadge: "Scoped view",
    icon: meta.icon,
    coveragePct: 0,
    coverageLabel: "No live roster records",
    weekdayLabels: [...WEEKDAY_LABELS],
    vpPrivacyBoundary: VP_PRIVACY_BOUNDARY,
    defaultSelectedId: "",
    kpis: [
      { label: "People in View", value: "0", delta: "No records", tone: "navy", sub: "Live database" },
      { label: "Role Clusters", value: "0", delta: "None", tone: "indigo", sub: "No role groups" },
      { label: "Active Accounts", value: "0", delta: "None", tone: "emerald", sub: "No active users" },
    ],
    clusters: [],
    delegations: [],
    nodes: [],
    zoomedStudents: [],
  };
}

function rolesForArea(areaId: AreaId): string[] | null {
  if (areaId === "department") return DEPARTMENT_ROLES;
  if (areaId === "security") return SECURITY_ROLES;
  if (areaId === "hostel") return HOSTEL_ROLES;
  if (areaId === "exam") return EXAM_ROLES;
  return null; // institutional includes every active account
}

async function loadHierarchy(users: DbUser[]): Promise<Map<string, string>> {
  const userIds = new Set(users.map((u) => u.id));

  let relationships: RelationshipRow[] = [];
  try {
    const { rows } = await query<RelationshipRow>(
      `SELECT source_type, source_id::text AS source_id,
              target_type, target_id::text AS target_id, relationship
         FROM hierarchy_relationships
        WHERE status = 'active'
          AND relationship IN ('reports_to', 'supervises')
          AND effective_from <= CURRENT_DATE
          AND (effective_to IS NULL OR effective_to > CURRENT_DATE)`,
    );
    relationships = rows;
  } catch {
    return new Map();
  }
  if (relationships.length === 0) return new Map();

  let occupants: PositionOccupantRow[] = [];
  try {
    const { rows } = await query<PositionOccupantRow>(
      `SELECT position_id::text AS position_id, user_id::text AS user_id
         FROM person_positions
        WHERE is_occupant = TRUE
          AND effective_from <= CURRENT_DATE
          AND (effective_to IS NULL OR effective_to > CURRENT_DATE)`,
    );
    occupants = rows;
  } catch {
    return new Map();
  }

  const positionToUsers = new Map<string, string[]>();
  for (const row of occupants) {
    const list = positionToUsers.get(row.position_id) ?? [];
    list.push(row.user_id);
    positionToUsers.set(row.position_id, list);
  }

  const resolve = (type: "user" | "position", id: string): string[] => {
    if (type === "user") return [id];
    return positionToUsers.get(id) ?? [];
  };

  const parentByUser = new Map<string, string>();
  for (const rel of relationships) {
    const childEntities =
      rel.relationship === "reports_to"
        ? { type: rel.source_type, id: rel.source_id }
        : { type: rel.target_type, id: rel.target_id };
    const parentEntities =
      rel.relationship === "reports_to"
        ? { type: rel.target_type, id: rel.target_id }
        : { type: rel.source_type, id: rel.source_id };

    for (const childId of resolve(childEntities.type, childEntities.id)) {
      if (!userIds.has(childId)) continue;
      for (const parentId of resolve(parentEntities.type, parentEntities.id)) {
        if (!userIds.has(parentId) || parentId === childId) continue;
        if (!parentByUser.has(childId) || rel.relationship === "reports_to") {
          parentByUser.set(childId, parentId);
        }
      }
    }
  }

  // Break any reporting cycle deterministically so tier computation terminates.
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

async function buildRealAdapter(areaId: AreaId, role: string): Promise<AreaAdapter> {
  const meta = AREA_META[areaId];
  const areaRoles = rolesForArea(areaId);

  const { rows: users } = areaRoles
    ? await query<DbUser>(
        `SELECT u.id::text AS id, u.name, u.role, u.status, u.department_id::text AS department_id,
                u.unique_id,
                COALESCE(d.code, d.name) AS department_label,
                s.roll, s.year, s.section, s.hostel_block,
                (SELECT count(*) FROM class_periods cp
                  WHERE cp.faculty_id = u.id AND (cp.slot_status IS NULL OR cp.slot_status <> 'cancelled'))::int AS teaching_periods,
                (SELECT coalesce(jsonb_agg(
                    CASE WHEN fd.leave_type IS NOT NULL
                        THEN jsonb_build_object(
                          'label', coalesce(fd.delegate_label, 'delegate'),
                          'leave_type', fd.leave_type,
                          'window_end', fd.window_end::text,
                          'notes', coalesce(fd.handover_notes, '')
                        )
                        ELSE jsonb_build_object(
                          'label', coalesce(h.description, 'delegated duty'),
                          'relationship', h.relationship,
                          'scope_id', coalesce(h.scope_id, ''),
                          'expires', coalesce(h.effective_to::text, '')
                        ) END
                    )::text, '[]'::text)
                   FROM faculty_delegations fd
                   WHERE fd.faculty_id = u.id AND fd.status = 'active'
                      AND (fd.window_end IS NULL OR fd.window_end > NOW())
                   UNION ALL
                   SELECT (SELECT coalesce(jsonb_agg(
                        CASE WHEN h.relationship IN ('delegates_to','acts_on_behalf_of','coordinates_with')
                            THEN jsonb_build_object(
                              'label', coalesce(h.description, h.relationship),
                              'relationship', h.relationship,
                              'scope_id', coalesce(h.scope_id, ''),
                              'expires', coalesce(h.effective_to::text, '')
                            ) END
                        )::text, '[]'::text)
                          FROM hierarchy_relationships h
                          WHERE h.source_id = u.id::uuid
                            AND h.status = 'active'
                            AND h.relationship IN ('delegates_to','acts_on_behalf_of','coordinates_with')
                            AND (h.effective_to IS NULL OR h.effective_to > NOW())
                         ) AS delegated_duty
                   WHERE TRUE)
                 ) AS delegations
           FROM users u
           LEFT JOIN departments d ON d.code = u.department_id
           LEFT JOIN student_details s ON s.user_id = u.id
           WHERE u.status = 'ACTIVE' AND u.role = ANY($1::text[])
          ORDER BY u.role, u.name
          LIMIT 500`,
        [areaRoles],
      )
    : await query<DbUser>(
        `SELECT u.id::text AS id, u.name, u.role, u.status, u.department_id::text AS department_id,
                u.unique_id,
                COALESCE(d.code, d.name) AS department_label,
                s.roll, s.year, s.section, s.hostel_block,
                (SELECT count(*) FROM class_periods cp
                  WHERE cp.faculty_id = u.id AND (cp.slot_status IS NULL OR cp.slot_status <> 'cancelled'))::int AS teaching_periods,
                COALESCE(
                  (SELECT jsonb_agg(
                      CASE WHEN h.relationship IN ('delegates_to','acts_on_behalf_of','coordinates_with')
                           THEN jsonb_build_object(
                             'label', coalesce(h.description, h.relationship),
                             'relationship', h.relationship,
                             'scope_id', coalesce(h.scope_id, ''),
                             'expires', coalesce(h.effective_to::text, '')
                           ) END
                    ) FILTER (WHERE h.relationship IN ('delegates_to','acts_on_behalf_of','coordinates_with')),
                  '[]'::jsonb
                ) AS acting_capacities
           FROM users u
           LEFT JOIN departments d ON d.code = u.department_id
           LEFT JOIN student_details s ON s.user_id = u.id
           LEFT JOIN LATERAL (
             SELECT h.relationship, h.description, h.scope_id, h.effective_to
               FROM hierarchy_relationships h
              WHERE h.source_id = u.id::uuid
                AND h.status = 'active'
                AND (h.effective_to IS NULL OR h.effective_to > NOW())
              LIMIT 1
           ) h ON TRUE
          WHERE u.status = 'ACTIVE'
          ORDER BY u.role, u.name
          LIMIT 500`,
      );

  // Keep only roles that belong to this area so clusters/KPIs never mix scopes.
  const scopedUsers =
    areaId === "institutional" ? users : users.filter((u) => roleArea(u.role) === areaId);

  if (scopedUsers.length === 0) {
    return { ...emptyAdapter(areaId), personaBadge: roleLabel(role) };
  }

  const parentByUser = await loadHierarchy(scopedUsers);
  const userIds = scopedUsers.map((u) => u.id);

  // Real hierarchy depth; fallback tiers only when no relationships resolve.
  const tierById = new Map<string, number>();
  const scopedIds = new Set(userIds);
  const depthOf = (id: string, stack: Set<string>): number => {
    const cached = tierById.get(id);
    if (cached !== undefined) return cached;
    const parentId = parentByUser.get(id);
    if (!parentId || !scopedIds.has(parentId) || stack.has(id)) {
      tierById.set(id, 0);
      return 0;
    }
    stack.add(id);
    const depth = depthOf(parentId, stack) + 1;
    tierById.set(id, depth);
    return depth;
  };
  const hasResolvedHierarchy = [...parentByUser.values()].some((pid) => scopedIds.has(pid));

  // Duty patterns (weekly) and today's dated instances.
  const shiftsByUser = new Map<string, DutyShiftRow[]>();
  try {
    const { rows } = await query<DutyShiftRow>(
      `SELECT user_id::text AS user_id, weekday, shift_type,
              start_time::text AS start_time, end_time::text AS end_time
         FROM duty_shifts
        WHERE enabled = TRUE AND user_id = ANY($1::uuid[])`,
      [userIds],
    );
    for (const row of rows) {
      const list = shiftsByUser.get(row.user_id) ?? [];
      list.push(row);
      shiftsByUser.set(row.user_id, list);
    }
  } catch {
    // Duty scheduling tables are optional for the roster map.
  }

  const instancesByUser = new Map<string, DutyInstanceRow[]>();
  try {
    const { rows } = await query<DutyInstanceRow>(
      `SELECT user_id::text AS user_id, shift_type, status,
              to_char(starts_at, 'HH24:MI') AS start_hm,
              to_char(ends_at, 'HH24:MI') AS end_hm
         FROM duty_instances
        WHERE shift_date = CURRENT_DATE AND user_id = ANY($1::uuid[])
        ORDER BY starts_at`,
      [userIds],
    );
    for (const row of rows) {
      const list = instancesByUser.get(row.user_id) ?? [];
      list.push(row);
      instancesByUser.set(row.user_id, list);
    }
  } catch {
    // Optional table; today's schedule stays empty when unavailable.
  }

  const clusterMap = new Map<HueKey, number>();
  const nodes: SpatialNode[] = scopedUsers.map((u) => {
    const hue = hueForRole(u.role);
    clusterMap.set(hue, (clusterMap.get(hue) ?? 0) + 1);
    const label = roleLabel(u.role);

    const roleContexts: string[] = [label];
    if (u.department_label) roleContexts.push(u.department_label);
    if (u.role === "student") {
      const parts = [u.year ? `Year ${u.year}` : null, u.section ? `Section ${u.section}` : null].filter(
        Boolean,
      );
      if (parts.length > 0) roleContexts.push(parts.join(" · "));
      if (u.hostel_block) roleContexts.push(`Hostel ${u.hostel_block}`);
    }
    // Dual-capacity / acting badges (senior person teaching, VP acting HOD,
    // delegated "check" duty). These come from the hierarchy graph and the
    // class_periods table — never hardcoded role lists.
    if ((u.teaching_periods ?? 0) > 0) {
      roleContexts.push(`Teaches ${u.teaching_periods} period${u.teaching_periods === 1 ? "" : "s"}`);
    }
    for (const cap of u.acting_capacities ?? []) {
      if (cap?.label) roleContexts.push(cap.label);
    }

    const weekRoster = ["—", "—", "—", "—", "—", "—", "—"];
    const weekRosterTones: Array<"neutral" | "success" | "warning"> = [
      "neutral",
      "neutral",
      "neutral",
      "neutral",
      "neutral",
      "neutral",
      "neutral",
    ];
    for (const shift of shiftsByUser.get(u.id) ?? []) {
      const idx = WEEKDAY_INDEX[shift.weekday];
      if (idx === undefined) continue;
      weekRoster[idx] = capitalize(shift.shift_type);
      const normalizedShift = shift.shift_type.toLowerCase();
      weekRosterTones[idx] =
        normalizedShift === "leave" || normalizedShift === "off" ? "warning" : "success";
    }

    const todaySchedule = (instancesByUser.get(u.id) ?? []).map(
      (inst) => `${capitalize(inst.shift_type)} duty · ${inst.start_hm}–${inst.end_hm} (${inst.status})`,
    );

    const status: NodeStatus = "online";
    const scopeLabel =
      u.department_label ?? (u.hostel_block ? `Hostel ${u.hostel_block}` : meta.shortTitle);

    return {
      id: u.id,
      uuid: u.id,
      code: u.unique_id || u.roll || "—",
      name: u.name,
      initials: initialsFor(u.name),
      role: u.role,
      roleContexts,
      clusterId: `c_${hue}`,
      parentId: null,
      tier: 0,
      status,
      statusText: "Active account",
      scope: scopeLabel,
      todaySchedule,
      weekRoster,
      weekRosterTones,
      deepLinks: [{ label: "Open record", route: `/record/user/${u.id}`, type: "person" }],
    };
  });

  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const node of nodes) {
    const parentId = parentByUser.get(node.id);
    if (parentId && nodeIds.has(parentId)) {
      node.parentId = parentId;
      node.tier = hasResolvedHierarchy ? depthOf(node.id, new Set()) : fallbackTierForRole(node.role);
    } else if (!hasResolvedHierarchy) {
      node.tier = fallbackTierForRole(node.role);
    } else {
      node.parentId = null;
      node.tier = 0;
    }
  }

  const clusters: SpatialCluster[] = [...clusterMap.entries()].map(([hue, count]) => ({
    id: `c_${hue}`,
    label: HUE_LABELS[hue],
    hue,
    count,
  }));

  const rootNode =
    nodes.find((n) => n.parentId === null && n.tier === 0) ??
    nodes.find((n) => n.parentId === null) ??
    nodes[0];

  let delegations: SpatialDelegation[] = [];
  try {
    const { rows } = await query<CurrentDelegation>(
      `SELECT delegator_id::text AS delegator_id, delegatee_id::text AS delegatee_id,
              role, expires_at::text AS expires_at
         FROM delegations
        WHERE revoked_at IS NULL
          AND starts_at <= NOW()
          AND expires_at > NOW()`,
    );
    delegations = rows
      .filter((d) => nodeIds.has(d.delegator_id) && nodeIds.has(d.delegatee_id))
      .map((d) => ({
        fromId: d.delegator_id,
        toId: d.delegatee_id,
        label: `Acting · ${roleLabel(d.role)}`,
        reason: `Delegation expires ${new Date(d.expires_at).toLocaleDateString("en-IN")}`,
      }));
  } catch {
    delegations = [];
  }

  const activeCount = nodes.length;
  const kpis = [
    {
      label: "People in View",
      value: String(activeCount),
      delta: `${clusters.length} clusters`,
      tone: "indigo" as const,
      sub: meta.shortTitle,
    },
    {
      label: "Role Clusters",
      value: String(clusters.length),
      delta: "Role family",
      tone: "navy" as const,
      sub: clusters.map((c) => c.label).slice(0, 2).join(" · ") || "None",
    },
    {
      label: "Active Accounts",
      value: String(activeCount),
      delta: "Status: ACTIVE",
      tone: "emerald" as const,
      sub: "Live from users",
    },
  ];

  return {
    id: areaId,
    shortTitle: meta.shortTitle,
    title: meta.title,
    subtitle: meta.subtitle,
    personaBadge: roleLabel(role),
    icon: meta.icon,
    coveragePct: 100,
    coverageLabel: `${activeCount} active accounts · live`,
    weekdayLabels: [...WEEKDAY_LABELS],
    vpPrivacyBoundary: VP_PRIVACY_BOUNDARY,
    defaultSelectedId: rootNode?.id ?? "",
    kpis,
    clusters,
    delegations,
    nodes,
    zoomedStudents: [],
  };
}

async function handleGet(req: NextRequest, context?: { auth: AuthContext }) {
  const auth = context?.auth;
  const role = auth?.role ?? "";
  const allowedAreas = allowedAreasForRole(role);
  if (allowedAreas.length === 0) {
    return fail("FORBIDDEN", "Org map is not available for your role.", 403);
  }

  const rawArea = req.nextUrl.searchParams.get("area") as AreaId | null;
  if (rawArea && (!ALL_AREAS.includes(rawArea) || !allowedAreas.includes(rawArea))) {
    return fail("FORBIDDEN", `Area '${rawArea}' is not authorized for role '${role}'.`, 403);
  }
  const areaId: AreaId = rawArea && ALL_AREAS.includes(rawArea) ? rawArea : defaultAreaForRole(role);

  const isSuperAdmin = role === "sysadmin" || (role as string) === "super_admin";
  const vpPrivacyEnforced = role === "vice_principal" && areaId === "hostel";

  const scopeRes = auth?.userId
    ? await query<{ department_id: string | null; assigned_hostel: string | null; location_id: string | null }>(
        `SELECT department_id, assigned_hostel, location_id::text AS location_id FROM users WHERE id = $1::uuid LIMIT 1`,
        [auth.userId],
      ).catch(() => ({
        rows: [] as Array<{ department_id: string | null; assigned_hostel: string | null; location_id: string | null }>,
      }))
    : { rows: [] as Array<{ department_id: string | null; assigned_hostel: string | null; location_id: string | null }> };
  const userScope = scopeRes.rows[0] ?? { department_id: null, assigned_hostel: null, location_id: null };

  let liveAdapter: AreaAdapter;
  try {
    liveAdapter = await buildRealAdapter(areaId, role);
  } catch {
    return fail("SERVICE_UNAVAILABLE", "Org map data is temporarily unavailable.", 503);
  }
  const source: "live" | "empty" = liveAdapter.nodes.length > 0 ? "live" : "empty";

  // §3.2 UUID redaction — only privileged roles receive raw UUIDs.
  const canSeeUuids = ["admin", "sysadmin", "super_admin", "principal", "dean"].includes(role);
  const nodes: SpatialNode[] = liveAdapter.nodes.map((node) => {
    const sanitized = canSeeUuids ? node : { ...node, uuid: undefined };
    if (vpPrivacyEnforced && sanitized.tier >= VP_PRIVACY_BOUNDARY.minTier) {
      return {
        ...sanitized,
        name: `Aggregate Unit (${sanitized.code})`,
        initials: "AG",
        roleContexts: [],
        statusText: "VP Privacy Boundary · Aggregate Only",
        todaySchedule: ["Individual records are masked for vice_principal"],
        weekRosterTones: sanitized.weekRoster.map(() => "neutral" as const),
        deepLinks: [],
        uuid: undefined,
      };
    }
    return sanitized;
  });

  const adapter: AreaAdapter = { ...liveAdapter, nodes };
  const areas: OrgMapAreaOption[] = allowedAreas.map((id) => ({
    id,
    label: AREA_META[id].shortTitle,
    shortTitle: AREA_META[id].shortTitle,
    icon: AREA_META[id].icon,
    rosterRoute: AREA_META[id].rosterRoute,
  }));

  return ok({
    areaId,
    role,
    allowedAreas,
    areas,
    scope: {
      departmentId: userScope.department_id,
      hostelScope: userScope.assigned_hostel,
      gateId: userScope.location_id,
    },
    isSuperAdmin,
    vpPrivacyEnforced,
    source,
    adapter,
  });
}

const ORG_MAP_ROLES: Role[] = [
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

export const GET = withAuthorization(handleGet, { requiredRole: ORG_MAP_ROLES });
