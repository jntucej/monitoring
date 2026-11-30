// src/lib/authority/universal.ts
// Universal Circular & Authority-Forwarding kernel.
//
// This is a UNIVERSAL capability: any role in the university (STUDENT …
// SYSADMIN, plus statutory committee views) can call it. It does NOT assume
// the caller is ADMIN/PRINCIPAL. It resolves, from the live governance_matrix
// (the single source of truth), whether the acting role can execute an action
// directly, needs two-person quorum, or must forward to the accountable owner
// (resolving any active leave delegate). All context is packaged and returned
// so the caller can press any field/badge to inspect lineage.

import { query } from "@/lib/postgres";

/** Every role the universal kernel understands (zero hardcoding of who may act —
 *  authority is always re-derived from governance_matrix, this list is only a
 *  completeness guard so an unknown role degrades to "forward", never "allow"). */
export const UNIVERSAL_ROLES = [
  "student", "faculty", "hod", "oie", "coordinator", "exam_branch", "exam_superintendent",
  "principal", "vice_principal", "admin", "sysadmin",
  "staff", "operator", "caretaker", "deputy_warden", "chief_warden", "warden",
  "hostel_manager", "mess_incharge", "supervisor", "worker", "emo",
  "parent", "guardian", "visitor", "alumni",
] as const;

export type UniversalRole = (typeof UNIVERSAL_ROLES)[number];

/** Statutory / committee governance views that route to the proper channel
 *  (not an admin-only gate) — they act as read/propose, never execute. */
export const COMMITTEE_VIEWS = [
  "executive_council", "academic_senate", "finance_committee",
  "planning_monitoring_board", "ucpp", "selection_committee",
  "building_committee", "boards_of_studies", "cac", "iqac",
  "academic_audit", "anti_ragging", "grievance", "library", "canteen", "student_forum",
] as const;

export type AuthorityDecision = "direct" | "quorum" | "forward" | "deny";

export interface AuthorityContext {
  /** The acting role (caller-supplied, resolved from /api/config/catalog RBAC). */
  role: UniversalRole;
  /** The governance_matrix action being requested. */
  actionKey: string;
  /** Resolved governance matrix row (or null when absent → defaults to forward). */
  matrix: {
    channel: "web_1click" | "web_single" | "step_up_quorum";
    requiredApprovers: number;
    eligibleRoles: string[];
    requireDryRun: boolean;
    requireCircular: boolean;
    scopeFilter: Record<string, unknown>;
    effectiveFrom: string | null;
    effectiveTo: string | null;
    status: string;
    version: number;
  } | null;
  /** Whether the acting role may execute directly (in eligible_roles). */
  canDirect: boolean;
  /** Whether two-person quorum applies (step_up_quorum or approvers>=2). */
  needsQuorum: boolean;
  /** The accountable owner role the action forwards to (escalation chain head). */
  forwardToRole: UniversalRole | string;
  /** Active leave delegate for forwardToRole, if one is set (else null). */
  activeDelegate: { role: UniversalRole | string; userId: string } | null;
  /** The full context snapshot packaged for forwarding (press-for-details). */
  context: Record<string, unknown>;
  /** The resolved decision (direct / quorum / forward / deny). */
  decision: AuthorityDecision;
}

/** Immutable Meta-Rule: any action that governs the governance_matrix itself
 *  REQUIRES both a PRINCIPAL and a SYSADMIN co-approver. Hard rule, not UI. */
export const META_RULE_ACTIONS = new Set([
  "edit_governance_matrix",
  "modify_rbac",
  "publish_regulation",
]);

export function isMetaRuleAction(actionKey: string): boolean {
  return META_RULE_ACTIONS.has(actionKey);
}

/**
 * Resolve the universal authority decision for an acting role + action.
 * Pure (reads the live governance_matrix + escalation chain). Never fabricates
 * authority: if the matrix row is missing or the role is unknown, the result
 * is "forward" to the escalation-chain owner, NOT "allow".
 */
export async function resolveAuthority(opts: {
  role: UniversalRole | string;
  actionKey: string;
  category?: "academic" | "hostel" | "exam" | "grievance" | "general";
  /** Extra context to package into the forwarded snapshot. */
  extraContext?: Record<string, unknown>;
}): Promise<AuthorityContext> {
  const role = String(opts.role).toLowerCase();
  const actionKey = opts.actionKey;

  // 1) Live governance_matrix row (highest version, active window now).
  let matrix: AuthorityContext["matrix"] = null;
  try {
    const res = await query<{
      channel: string;
      required_approvers_count: number;
      eligible_roles: string[];
      require_dry_run: boolean;
      require_circular_attachment: boolean;
      scope_filter: Record<string, unknown>;
      effective_from: string | null;
      effective_to: string | null;
      status: string;
      version: number;
    }>(
      `SELECT channel, required_approvers_count, eligible_roles,
              require_dry_run, require_circular_attachment, scope_filter,
              effective_from, effective_to, status, version
       FROM public.governance_matrix
       WHERE action_key = $1
         AND status = 'ACTIVE'
         AND (effective_to IS NULL OR effective_to > NOW())
       ORDER BY version DESC
       LIMIT 1`,
      [actionKey],
    );
    const r = res.rows[0];
    if (r) {
      matrix = {
        channel: r.channel as AuthorityContext["matrix"] extends null ? never : "web_1click" | "web_single" | "step_up_quorum",
        requiredApprovers: Number(r.required_approvers_count ?? 1),
        eligibleRoles: Array.isArray(r.eligible_roles) ? r.eligible_roles : [],
        requireDryRun: Boolean(r.require_dry_run),
        requireCircular: Boolean(r.require_circular_attachment),
        scopeFilter: r.scope_filter ?? {},
        effectiveFrom: r.effective_from,
        effectiveTo: r.effective_to,
        status: r.status,
        version: Number(r.version ?? 1),
      };
    }
  } catch {
    matrix = null; // table not seeded → forward (never allow on a missing matrix)
  }

  const eligible = matrix?.eligibleRoles.map((r) => String(r).toLowerCase()) ?? [];
  const knownRole = UNIVERSAL_ROLES.includes(role as UniversalRole);
  const canDirect = knownRole && eligible.includes(role);

  // Meta-rule: governance_matrix / RBAC edits ALWAYS need principal+sysadmin.
  const meta = isMetaRuleAction(actionKey);
  const needsQuorum =
    meta ||
    (matrix?.channel === "step_up_quorum" && matrix.requiredApprovers >= 2) ||
    (matrix?.requiredApprovers ?? 1) >= 2;

  // 2) Forward target: escalation-chain head for the category (live routing).
  let forwardToRole: string = "principal";
  let activeDelegate: AuthorityContext["activeDelegate"] = null;
  const category = opts.category ?? "general";
  try {
    const chain = await query<{ head_role: string; delegate_user_id: string | null }>(
      `
      WITH stage_user AS (
        -- The stage-1 owner user for this routing category's head role.
        SELECT u.id AS user_id
        FROM public.users u
        WHERE u.role = rp.stage_1_role
        ORDER BY u.created_at DESC
        LIMIT 1
      )
      SELECT
        COALESCE(rp.stage_1_role, 'principal') AS head_role,
        COALESCE(fl.substitute_id::text, NULL) AS delegate_user_id
      FROM public.routing_policies rp
      CROSS JOIN LATERAL (
        SELECT flr.substitute_id
        FROM stage_user su
        JOIN public.faculty_leave_requests flr
          ON flr.faculty_id = su.user_id
        WHERE flr.status = 'APPROVED'
          AND flr.substitute_id IS NOT NULL
          AND flr.to_date >= CURRENT_DATE
        ORDER BY flr.to_date DESC
        LIMIT 1
      ) fl
      WHERE rp.category = $1 AND rp.status = 'ACTIVE'
      ORDER BY rp.version DESC
      LIMIT 1
      `,
      [category],
    );
    const cr = chain.rows[0];
    if (cr) {
      forwardToRole = String(cr.head_role || "principal");
      if (cr.delegate_user_id) {
        activeDelegate = { role: forwardToRole, userId: cr.delegate_user_id };
      }
    }
  } catch {
    // routing_policies / leave tables not seeded → default principal, no delegate
  }

  // 3) Decision.
  // Out-of-scope actors always forward (never dead-end), even for meta-rule
  // actions. In-scope + high-risk/meta → two-person quorum; else direct.
  const inScope = knownRole && eligible.includes(role);
  let decision: AuthorityDecision;
  if (!inScope) {
    decision = "forward";
  } else if (meta || needsQuorum) {
    decision = "quorum";
  } else {
    decision = "direct";
  }

  return {
    role: (role as UniversalRole),
    actionKey,
    matrix,
    canDirect,
    needsQuorum,
    forwardToRole,
    activeDelegate,
    decision,
    context: {
      actionKey,
      category,
      actorRole: role,
      decision,
      matrixVersion: matrix?.version ?? null,
      channel: matrix?.channel ?? null,
      eligibleRoles: eligible,
      requiredApprovers: matrix?.requiredApprovers ?? 1,
      forwardToRole,
      activeDelegate,
      metaRule: meta,
      scopeFilter: matrix?.scopeFilter ?? {},
      ...(opts.extraContext ?? {}),
    },
  };
}
