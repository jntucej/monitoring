import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { AREA_ADAPTERS, type AreaId, type AreaAdapter, type SpatialNode, type SpatialCluster, type HueKey, type NodeStatus } from "@/lib/org-map-adapters";
import { roleLabel, roleDuties } from "@/lib/role-meta";

const ALL_AREAS: AreaId[] = ["institutional", "department", "security", "hostel", "exam"];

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
      return ["department"];
    case "supervisor":
    case "operator":
    case "worker":
    case "staff":
    case "security":
      return ["security"];
    case "hostel_manager":
    case "deputy_warden":
    case "caretaker":
    case "mess_incharge":
    case "warden":
    case "chief_warden":
      return ["hostel"];
    case "oie":
    case "exam_branch":
    case "exam_superintendent":
    case "chief_superintendent":
      return ["exam"];
    default:
      return [];
  }
}

function defaultAreaForRole(role: string): AreaId {
  switch (role) {
    case "hod":
    case "faculty":
    case "class_advisor":
      return "department";
    case "supervisor":
    case "operator":
    case "security":
      return "security";
    case "hostel_manager":
    case "deputy_warden":
    case "caretaker":
    case "warden":
    case "vice_principal":
      return "hostel";
    case "oie":
    case "exam_branch":
    case "chief_superintendent":
      return "exam";
    default:
      return "institutional";
  }
}

// ── Semantic hue system: role family → hue ────────────────────────────────────
const ROLE_HUE_MAP: Record<string, HueKey> = {
  principal: "navy", vice_principal: "navy", admin: "navy", sysadmin: "navy",
  dean: "navy",
  // Examination & academic controllers → admin/executive family
  controller_examinations: "navy",
  addl_controller_academic: "navy",
  addl_controller_results: "navy",
  addl_controller_automation: "navy",
  oie: "amber",
  // Academic
  hod: "indigo", faculty: "indigo",
  // Operations & staff
  staff: "violet", worker: "violet", operator: "violet", caretaker: "violet",
  // Security & hostel
  supervisor: "emerald", hostel_manager: "emerald", deputy_warden: "emerald",
  chief_warden: "emerald", mess_incharge: "emerald",
  // Exams & mess
  exam_branch: "amber", exam_superintendent: "amber",
  emo: "amber",
  // Students & families
  student: "rose", guardian: "rose", parent: "rose",
};
const HUE_LABEL: Record<HueKey, string> = {
  navy: "Executive & Admin",
  indigo: "Academic & Faculty",
  violet: "Operations & Staff",
  emerald: "Security & Hostel",
  amber: "Exams & Mess",
  rose: "Students & Families",
};

function roleArea(role: string): AreaId {
  if (role === "hod" || role === "faculty" || role === "class_advisor") return "department";
  if (["supervisor", "operator", "worker", "staff", "security"].includes(role)) return "security";
  if (["hostel_manager", "deputy_warden", "caretaker", "mess_incharge", "warden", "chief_warden"].includes(role)) return "hostel";
  if (["oie", "exam_branch", "exam_superintendent", "chief_superintendent", "emo"].includes(role)) return "exam";
  // Executive + academic controllers + everything else → institutional
  return "institutional";
}

interface DbUser {
  id: string;
  name: string;
  role: string;
  status: string;
  department_id?: string | null;
  unique_id?: string | null;
}

/**
 * Build the spatial adapter from REAL users in the DB.
 * Groups everyone by role family into semantic-hue clusters and renders
 * every person as a node — so the governance canvas lists the whole campus,
 * not a handful of mock personas.
 *
 * Returns null (→ caller falls back to the static mock) when the users table
 * is empty or the query fails — never fabricates data.
 */
async function buildRealAdapter(areaId: AreaId): Promise<AreaAdapter | null> {
  const mockBase = AREA_ADAPTERS[areaId];

  // Campus-wide views (institutional / admin) include students; the scoped
  // views show only the people relevant to that area.
  const includeStudents = areaId === "institutional";

  let users: DbUser[];
  try {
    if (includeStudents) {
      const { rows } = await query<DbUser>(
        `SELECT id, name, role, status, department_id, unique_id
           FROM users WHERE status = 'ACTIVE' ORDER BY role, name LIMIT 500`,
      );
      users = rows;
    } else {
      const { rows } = await query<DbUser>(
        `SELECT id, name, role, status, department_id, unique_id
           FROM users WHERE status = 'ACTIVE' AND role != 'student'
           ORDER BY role, name LIMIT 500`,
      );
      users = rows.filter((u) => roleArea(u.role) === areaId);
    }
  } catch {
    return null;
  }

  if (users.length === 0) return null;

  // Group by role family → cluster
  const clusterMap = new Map<HueKey, DbUser[]>();
  for (const u of users) {
    const hue = ROLE_HUE_MAP[u.role] ?? "indigo";
    if (!clusterMap.has(hue)) clusterMap.set(hue, []);
    clusterMap.get(hue)!.push(u);
  }

  const clusters: SpatialCluster[] = [...clusterMap.entries()].map(([hue]) => ({
    id: `c_${hue}`,
    label: HUE_LABEL[hue],
    hue,
    count: 0, // filled below
  }));

  // Build nodes — one per person
  const nodes: SpatialNode[] = [];
  const hueCounts = new Map<HueKey, number>();
  for (const u of users) {
    const hue = ROLE_HUE_MAP[u.role] ?? "indigo";
    const label = roleLabel(u.role);
    const duties = roleDuties(u.role);
    const status: NodeStatus = u.status === "ACTIVE" ? "online" : "offline";
    hueCounts.set(hue, (hueCounts.get(hue) ?? 0) + 1);
    nodes.push({
      id: u.id,
      uuid: u.id,
      code: u.unique_id ?? u.name.slice(0, 4).toUpperCase(),
      name: u.name,
      initials: u.name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase(),
      role: u.role,
      roleContexts: [label, ...(u.department_id ? [`Dept: ${u.department_id}`] : [])],
      clusterId: `c_${hue}`,
      parentId: null,
      tier: 1,
      status,
      statusText: status === "online" ? "Active" : "Inactive",
      scope: areaId,
      todaySchedule: duties.slice(0, 3),
      weekRoster: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      deepLinks: [
        { label: "Open Record", route: `/record/user/${u.id}`, type: "person" },
      ],
    });
  }

  // Fill cluster counts
  for (const c of clusters) c.count = hueCounts.get(c.id as HueKey as any) ?? 0;

  const totalActive = nodes.length;
  const online = nodes.filter((n) => n.status === "online").length;
  const offline = totalActive - online;

  const kpis = [
    { label: "People in View", value: String(totalActive), delta: `${online} active`, tone: "emerald" as const, sub: `${clusters.length} role clusters` },
    { label: "Role Clusters", value: String(clusters.length), delta: "Semantic hue", tone: "indigo" as const, sub: "Grouped by role family" },
    { label: "Online", value: String(online), delta: "On duty now", tone: "emerald" as const, sub: `${offline} offline` },
  ];

  return {
    ...mockBase,
    coveragePct: 100,
    coverageLabel: `${totalActive} people · live from DB`,
    defaultSelectedId: nodes[0]?.id ?? mockBase.defaultSelectedId,
    kpis,
    clusters,
    delegations: [],
    nodes,
    zoomedStudents: [], // real view — do not inject the mock's fake student nodes
  };
}

async function handleGet(req: NextRequest, context?: { auth: AuthContext }) {
  const auth = context?.auth;
  const role = auth?.role ?? "principal";
  const allowedAreas = allowedAreasForRole(role);
  if (allowedAreas.length === 0) {
    return fail("FORBIDDEN", "Org map is not available for your role.", 403);
  }

  const rawArea = req.nextUrl.searchParams.get("area") as AreaId | null;
  if (rawArea && (!(rawArea in AREA_ADAPTERS) || !allowedAreas.includes(rawArea))) {
    return fail("FORBIDDEN", `Area '${rawArea}' is not authorized for role '${role}'.`, 403);
  }
  const areaId: AreaId = rawArea && rawArea in AREA_ADAPTERS ? rawArea : defaultAreaForRole(role);

  const base = AREA_ADAPTERS[areaId];
  const isSuperAdmin = role === "sysadmin" || (role as string) === "super_admin";
  const vpPrivacyEnforced = role === "vice_principal" && areaId === "hostel";

  const scopeRes = auth?.userId
    ? await query<{ department_id: string | null; assigned_hostel: string | null; gate_id: string | null }>(
        `SELECT department_id, assigned_hostel, gate_id::text AS gate_id FROM users WHERE id = $1::uuid LIMIT 1`,
        [auth.userId]
      ).catch(() => ({ rows: [] as Array<{ department_id: string | null; assigned_hostel: string | null; gate_id: string | null }> }))
    : { rows: [] as Array<{ department_id: string | null; assigned_hostel: string | null; gate_id: string | null }> };
  const userScope = scopeRes.rows[0] ?? { department_id: null, assigned_hostel: null, gate_id: null };

  // Build the adapter from real data; fall back to the static mock if the DB
  // is unavailable or empty (never fabricate).
  const real = await buildRealAdapter(areaId);
  const source: "live" | "mock" = real ? "live" : "mock";
  const liveAdapter = real ?? base;

  // §3.2 UUID redaction — the raw node UUIDs must not leak into the browser.
  // Only roles that already read live UUIDs in the roster may see them.
  const canSeeUuids = ["admin", "sysadmin", "super_admin", "principal", "dean"].includes(role);
  const nodes = liveAdapter.nodes.map((n) => {
    const sanitized = canSeeUuids ? n : { ...n, uuid: "redacted" };
    if (vpPrivacyEnforced && sanitized.tier >= 2) {
      return {
        ...sanitized,
        name: `Aggregate Unit (${sanitized.code})`,
        initials: "AG",
        statusText: "VP Privacy Boundary · Aggregate Only",
        todaySchedule: ["Individual resident/warden PII masked for vice_principal"],
      };
    }
    return sanitized;
  });

  const adapter: AreaAdapter = {
    ...liveAdapter,
    nodes,
  };

  return ok({
    areaId,
    role,
    allowedAreas,
    scope: {
      departmentId: userScope.department_id,
      hostelScope: userScope.assigned_hostel,
      gateId: userScope.gate_id,
    },
    isSuperAdmin,
    vpPrivacyEnforced,
    source,
    adapter,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "dean", "hod", "faculty",
    "supervisor", "operator", "worker", "staff",
    "hostel_manager", "deputy_warden", "caretaker", "oie", "exam_branch", "exam_superintendent",
    "student", "mess_incharge"],
});
