// Canonical people-count contract over Postgres `public.users`.
//
// Single source of truth for role-group and status semantics used by admin
// overview, staff stats, faculty/worker views, and department headcounts.
// Role groups partition the entire role registry exactly once (derived from
// the workforce taxonomy in `@/lib/workforce/attendance`, with every other
// known/unknown role falling into `other`), so group totals always reconcile
// with the users table total.
//
// Status semantics (users.status CHECK constraint):
//   ACTIVE        — enabled account
//   SUSPENDED     — temporarily disabled by an admin
//   LOCKED        — locked (e.g. failed-login / security)
//   DISABLED      — disabled account
//   DEPROVISIONED — terminal offboarded account
// `restricted` = SUSPENDED + LOCKED + DISABLED (deliberately excludes ACTIVE
// and the terminal DEPROVISIONED state).

import { query } from "@/lib/postgres";
import { CATEGORY_ROLES } from "@/lib/workforce/attendance";

export const PERSON_STATUSES = [
  "ACTIVE",
  "SUSPENDED",
  "LOCKED",
  "DISABLED",
  "DEPROVISIONED",
] as const;

export type PersonStatus = (typeof PERSON_STATUSES)[number];

const RESTRICTED_STATUSES = new Set<string>(["SUSPENDED", "LOCKED", "DISABLED"]);

export function isRestrictedStatus(status: string | null | undefined): boolean {
  return RESTRICTED_STATUSES.has(String(status ?? "").toUpperCase());
}

export type PeopleRoleGroup =
  | "students"
  | "faculty"
  | "staff"
  | "security"
  | "workers"
  | "other";

/**
 * Mutually exclusive role → group partition. Every role in
 * database/migrations/20280102000001_role_registry_final_end_state.sql is
 * covered; any future/legacy role not listed falls back to `other` at
 * aggregation time (never dropped, never double-counted).
 */
export const PEOPLE_ROLE_GROUPS: Record<PeopleRoleGroup, readonly string[]> = {
  students: ["student"],
  faculty: [...CATEGORY_ROLES.faculty],
  staff: [...CATEGORY_ROLES.staff],
  security: [...CATEGORY_ROLES.security],
  workers: [...CATEGORY_ROLES.worker],
  other: [
    "learner",
    "parent",
    "guardian",
    "visitor",
    "hostel",
    "council",
    "senate",
    "board_of_studies",
    "curricular_advisory",
    "iqac",
    "academic_audit",
    "anti_ragging_committee",
    "grievance_committee",
    "timetable_committee",
    "estate_committee",
  ],
};

export const PEOPLE_ROLE_GROUP_ORDER: PeopleRoleGroup[] = [
  "students",
  "faculty",
  "staff",
  "security",
  "workers",
  "other",
];

export const ROLE_TO_PEOPLE_GROUP: Record<string, PeopleRoleGroup> = (() => {
  const map: Record<string, PeopleRoleGroup> = {};
  for (const group of PEOPLE_ROLE_GROUP_ORDER) {
    for (const role of PEOPLE_ROLE_GROUPS[group]) {
      map[role] = group;
    }
  }
  return map;
})();

export interface PeopleStatusCountRow {
  role: string | null;
  status: string | null;
  count: number | string;
}

export interface PeopleGroupSummary {
  total: number;
  active: number;
  suspended: number;
  locked: number;
  disabled: number;
  deprovisioned: number;
  restricted: number;
  activePct: number;
  byRole: Record<string, number>;
}

export interface PeopleCounts {
  total: number;
  active: number;
  suspended: number;
  locked: number;
  disabled: number;
  deprovisioned: number;
  restricted: number;
  activePct: number;
  byGroup: Record<PeopleRoleGroup, PeopleGroupSummary>;
  byStatus: Record<string, number>;
}

function emptyGroup(): PeopleGroupSummary {
  return {
    total: 0,
    active: 0,
    suspended: 0,
    locked: 0,
    disabled: 0,
    deprovisioned: 0,
    restricted: 0,
    activePct: 0,
    byRole: {},
  };
}

export function summarizePeopleCounts(rows: PeopleStatusCountRow[]): PeopleCounts {
  const byGroup = Object.fromEntries(
    PEOPLE_ROLE_GROUP_ORDER.map((g) => [g, emptyGroup()]),
  ) as Record<PeopleRoleGroup, PeopleGroupSummary>;

  const totals = {
    total: 0,
    active: 0,
    suspended: 0,
    locked: 0,
    disabled: 0,
    deprovisioned: 0,
    restricted: 0,
  };
  const byStatus: Record<string, number> = {};

  for (const row of rows) {
    const n = Number(row.count ?? 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    const role = String(row.role ?? "unknown").trim().toLowerCase() || "unknown";
    const status = String(row.status ?? "UNKNOWN").trim().toUpperCase() || "UNKNOWN";
    const group = ROLE_TO_PEOPLE_GROUP[role] ?? "other";
    const g = byGroup[group];

    totals.total += n;
    g.total += n;
    g.byRole[role] = (g.byRole[role] ?? 0) + n;
    byStatus[status] = (byStatus[status] ?? 0) + n;

    if (status === "ACTIVE") {
      totals.active += n;
      g.active += n;
    } else if (status === "SUSPENDED") {
      totals.suspended += n;
      g.suspended += n;
    } else if (status === "LOCKED") {
      totals.locked += n;
      g.locked += n;
    } else if (status === "DISABLED") {
      totals.disabled += n;
      g.disabled += n;
    } else if (status === "DEPROVISIONED") {
      totals.deprovisioned += n;
      g.deprovisioned += n;
    }

    if (RESTRICTED_STATUSES.has(status)) {
      totals.restricted += n;
      g.restricted += n;
    }
  }

  for (const group of PEOPLE_ROLE_GROUP_ORDER) {
    const g = byGroup[group];
    g.activePct = g.total > 0 ? Math.round((g.active / g.total) * 100) : 0;
  }

  return {
    ...totals,
    activePct: totals.total > 0 ? Math.round((totals.active / totals.total) * 100) : 0,
    byGroup,
    byStatus,
  };
}

/**
 * Read the canonical people counts from Postgres `public.users`.
 * One grouped query; no fabricated fallbacks — a query failure propagates.
 */
export async function getPeopleCounts(): Promise<PeopleCounts> {
  const res = await query<PeopleStatusCountRow>(
    `SELECT role,
            status,
            COUNT(*)::int AS count
       FROM public.users
      GROUP BY role, status
      ORDER BY role, status`,
  );
  return summarizePeopleCounts(res.rows ?? []);
}
