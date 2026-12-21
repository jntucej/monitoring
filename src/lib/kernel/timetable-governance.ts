/**
 * lib/kernel/timetable-governance.ts — Zero-hardcoding authority split for the
 * Timetable Studio (pure, DB-agnostic).
 *
 * Every tier (steward / owner / custodian) and the scope it governs comes from
 * `institution.timetable_governance` (loaded by the service and passed in).
 * Nothing about role names or escalation chains is hardcoded here — the only
 * fixed vocabulary is the three-tier model:
 *
 *   STEWARD   → TIMETABLE_COORDINATOR / ADMIN (drafts, allocations, slotting)
 *   OWNER     → HOD (section timetables), PRINCIPAL / OIE (master templates +
 *               regulation workload)
 *   CUSTODIAN → SYSADMIN (platform-level / tenant-wide changes)
 *
 * A caller who lacks authority is NEVER dead-ended: `resolveTimetableAuthority`
 * returns the next authority tier + its role list, and
 * `buildChangeRequestBundle` packages the full context bundle
 * (section_id, template_id, policy_version, conflict_linter_report,
 *  workload_diff, audit_history) for forwarding to that authority.
 */

export type TimetableAuthority = "STEWARD" | "OWNER" | "CUSTODIAN";

export const TIMETABLE_AUTHORITY_CHAIN: readonly TimetableAuthority[] = [
  "STEWARD",
  "OWNER",
  "CUSTODIAN",
];

/** One scope row as stored in institution.timetable_governance. */
export interface TimetableGovernanceTier {
  /** e.g. SECTION_TIMETABLE | MASTER_TEMPLATE | REGULATION_WORKLOAD */
  scope: string;
  steward_roles: string[];
  owner_roles: string[];
  custodian_roles: string[];
}

export interface TimetableGovernance {
  tiers: TimetableGovernanceTier[];
}

export const SECTION_TIMETABLE_SCOPE = "SECTION_TIMETABLE";
export const MASTER_TEMPLATE_SCOPE = "MASTER_TEMPLATE";
export const REGULATION_WORKLOAD_SCOPE = "REGULATION_WORKLOAD";

export interface GovernanceResolution {
  scope: string;
  authority: TimetableAuthority | null;
  /** True when the caller holds any authority tier for the scope. */
  allowed: boolean;
  /**
   * When not allowed (or when a change needs a higher tier than the caller
   * holds), who the request should be forwarded to. Never null for a known
   * scope — absence of authority escalates, it does not dead-end.
   */
  nextAuthority: TimetableAuthority | null;
  /** Roles that hold the next authority tier for this scope. */
  escalateToRoles: string[];
  /** Ordered escalation chain visible to the caller. */
  chain: TimetableAuthority[];
}

function rolesAtTier(
  tier: TimetableGovernanceTier,
  authority: TimetableAuthority,
): string[] {
  switch (authority) {
    case "STEWARD":
      return Array.isArray(tier.steward_roles) ? tier.steward_roles : [];
    case "OWNER":
      return Array.isArray(tier.owner_roles) ? tier.owner_roles : [];
    case "CUSTODIAN":
      return Array.isArray(tier.custodian_roles) ? tier.custodian_roles : [];
  }
}

/** Resolve which tier a role holds for a scope, by walking steward → owner → custodian. */
function tierForRole(
  role: string,
  tier: TimetableGovernanceTier,
): TimetableAuthority | null {
  for (const authority of TIMETABLE_AUTHORITY_CHAIN) {
    if (rolesAtTier(tier, authority).includes(role)) return authority;
  }
  return null;
}

/**
 * Which scope does an action belong to? Derived from the action kind only —
 * the role lists themselves stay DB-driven.
 */
export function scopeForAction(action: string): string {
  if (action === "master_template" || action === "template_publish")
    return MASTER_TEMPLATE_SCOPE;
  if (action === "regulation_workload" || action === "workload_reconcile")
    return REGULATION_WORKLOAD_SCOPE;
  return SECTION_TIMETABLE_SCOPE;
}

export function resolveTimetableAuthority(
  role: string | null | undefined,
  scope: string,
  governance: TimetableGovernance | null | undefined,
): GovernanceResolution {
  const tiers = Array.isArray(governance?.tiers) ? governance!.tiers : [];
  const tier =
    tiers.find((t) => t.scope === scope) ??
    tiers.find((t) => t.scope === SECTION_TIMETABLE_SCOPE) ??
    tiers[0] ??
    null;

  if (!role || !tier) {
    return {
      scope,
      authority: null,
      allowed: false,
      nextAuthority: "STEWARD",
      escalateToRoles: [],
      chain: [...TIMETABLE_AUTHORITY_CHAIN],
    };
  }

  const authority = tierForRole(role, tier);
  if (authority) {
    return {
      scope,
      authority,
      allowed: true,
      nextAuthority: null,
      escalateToRoles: [],
      chain: [...TIMETABLE_AUTHORITY_CHAIN],
    };
  }

  // Caller lacks authority for this scope: forward to the first tier that has
  // someone able to act (steward first, then owner, then custodian).
  for (const next of TIMETABLE_AUTHORITY_CHAIN) {
    const roles = rolesAtTier(tier, next);
    if (roles.length > 0) {
      return {
        scope,
        authority: null,
        allowed: false,
        nextAuthority: next,
        escalateToRoles: [...roles],
        chain: [...TIMETABLE_AUTHORITY_CHAIN],
      };
    }
  }

  return {
    scope,
    authority: null,
    allowed: false,
    nextAuthority: "CUSTODIAN",
    escalateToRoles: [],
    chain: [...TIMETABLE_AUTHORITY_CHAIN],
  };
}

/* ── Workload diff (for the forwarded context bundle) ───────────────────── */

export interface WorkloadAllocationLike {
  id: string;
  sectionId?: string;
  section_id?: string;
  courseCode?: string;
  course_code?: string;
  shortForm?: string;
  short_form?: string;
  subjectName?: string;
  subject_name?: string;
  targetPeriods?: number;
  target_periods?: number;
  facultyIds?: string[];
  faculty_ids?: string[];
}

export interface WorkloadEntryLike {
  allocationId?: string;
  allocation_id?: string;
  spanPeriods?: number;
  span_periods?: number;
}

export interface WorkloadDiffRow {
  allocation_id: string;
  subject_code: string;
  subject_name: string;
  target_periods: number;
  scheduled_periods: number;
  delta: number;
  faculty_ids: string[];
}

export interface WorkloadDiff {
  rows: WorkloadDiffRow[];
  totals: {
    target_periods: number;
    scheduled_periods: number;
    delta: number;
    deficit_allocations: number;
    surplus_allocations: number;
  };
  per_faculty: Array<{
    faculty_id: string;
    scheduled_periods: number;
    allocations: number;
  }>;
}

export function computeWorkloadDiff(
  allocations: WorkloadAllocationLike[],
  entries: WorkloadEntryLike[],
): WorkloadDiff {
  const scheduledByAlloc = new Map<string, number>();
  for (const entry of entries) {
    const allocId = entry.allocationId ?? entry.allocation_id;
    if (!allocId) continue;
    const span = Number(entry.spanPeriods ?? entry.span_periods ?? 1) || 1;
    scheduledByAlloc.set(allocId, (scheduledByAlloc.get(allocId) ?? 0) + span);
  }

  const rows: WorkloadDiffRow[] = allocations.map((a) => {
    const target = Number(a.targetPeriods ?? a.target_periods ?? 0) || 0;
    const scheduled = scheduledByAlloc.get(a.id) ?? 0;
    return {
      allocation_id: a.id,
      subject_code: a.courseCode ?? a.course_code ?? "",
      subject_name: a.subjectName ?? a.subject_name ?? "",
      target_periods: target,
      scheduled_periods: scheduled,
      delta: scheduled - target,
      faculty_ids: Array.isArray(a.facultyIds ?? a.faculty_ids)
        ? [...(a.facultyIds ?? a.faculty_ids ?? [])]
        : [],
    };
  });

  const perFaculty = new Map<
    string,
    { scheduled_periods: number; allocations: number }
  >();
  for (const row of rows) {
    for (const fid of row.faculty_ids) {
      const cur = perFaculty.get(fid) ?? {
        scheduled_periods: 0,
        allocations: 0,
      };
      perFaculty.set(fid, {
        scheduled_periods: cur.scheduled_periods + row.scheduled_periods,
        allocations: cur.allocations + 1,
      });
    }
  }

  const target = rows.reduce((n, r) => n + r.target_periods, 0);
  const scheduled = rows.reduce((n, r) => n + r.scheduled_periods, 0);

  return {
    rows,
    totals: {
      target_periods: target,
      scheduled_periods: scheduled,
      delta: scheduled - target,
      deficit_allocations: rows.filter((r) => r.delta < 0).length,
      surplus_allocations: rows.filter((r) => r.delta > 0).length,
    },
    per_faculty: [...perFaculty.entries()]
      .map(([faculty_id, v]) => ({ faculty_id, ...v }))
      .sort((a, b) => b.scheduled_periods - a.scheduled_periods),
  };
}

/* ── Full context bundle for forwarded change requests ──────────────────── */

export interface LinterReportLike {
  valid: boolean;
  diagnostics: unknown[];
}

export interface AuditHistoryRow {
  id?: string;
  action_key?: string;
  actor_id?: string;
  actor_role?: string;
  created_at?: string;
  payload_snapshot?: Record<string, unknown>;
}

export interface TimetableContextBundle {
  section_id: string | null;
  template_id: string | null;
  policy_version: string | null;
  conflict_linter_report: LinterReportLike;
  workload_diff: WorkloadDiff;
  audit_history: AuditHistoryRow[];
  requested_by: string;
  requested_role: string;
  reason: string;
  scope: string;
  authority: TimetableAuthority | null;
  next_authority: TimetableAuthority | null;
  escalate_to_roles: string[];
  chain: TimetableAuthority[];
  requested_at: string;
}

export function buildChangeRequestBundle(input: {
  sectionId?: string | null;
  templateId?: string | null;
  policyVersion?: string | null;
  linterReport: LinterReportLike;
  workloadDiff: WorkloadDiff;
  auditHistory: AuditHistoryRow[];
  requestedBy: string;
  requestedRole: string;
  reason?: string;
  scope: string;
  resolution: GovernanceResolution;
  now?: Date;
}): TimetableContextBundle {
  return {
    section_id: input.sectionId ?? null,
    template_id: input.templateId ?? null,
    policy_version: input.policyVersion ?? null,
    conflict_linter_report: input.linterReport,
    workload_diff: input.workloadDiff,
    audit_history: input.auditHistory,
    requested_by: input.requestedBy,
    requested_role: input.requestedRole,
    reason: input.reason ?? "",
    scope: input.scope,
    authority: input.resolution.authority,
    next_authority: input.resolution.nextAuthority,
    escalate_to_roles: input.resolution.escalateToRoles,
    chain: input.resolution.chain,
    requested_at: (input.now ?? new Date()).toISOString(),
  };
}

/**
 * Governance used only when `institution.timetable_governance` has no rows
 * (fresh database). Mirrors the seeded rows from the migration so the studio
 * still resolves authority before the seed is applied. The live DB rows always
 * win — callers pass the DB tiers in and this is the last-resort fallback.
 */
export function fallbackTimetableGovernance(): TimetableGovernance {
  return {
    tiers: [
      {
        scope: SECTION_TIMETABLE_SCOPE,
        steward_roles: ["timetable_coordinator", "admin"],
        owner_roles: ["hod"],
        custodian_roles: ["sysadmin"],
      },
      {
        scope: MASTER_TEMPLATE_SCOPE,
        steward_roles: ["timetable_coordinator", "admin"],
        owner_roles: ["principal", "oie"],
        custodian_roles: ["sysadmin"],
      },
      {
        scope: REGULATION_WORKLOAD_SCOPE,
        steward_roles: ["timetable_coordinator", "admin"],
        owner_roles: ["principal", "oie"],
        custodian_roles: ["sysadmin"],
      },
    ],
  };
}
