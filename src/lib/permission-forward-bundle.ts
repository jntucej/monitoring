// src/lib/permission-forward-bundle.ts
//
// Control-overflow rule 3 — "Full-Context Forwarding (No Dead Ends, No
// Re-Typing)". When an item exceeds the current actor's authority, the
// caller must NOT re-key the work; instead forward the COMPLETE context
// bundle to the next authority. This module assembles that bundle and
// resolves the active Leave Delegate so escalation skips officers who are
// on leave (rule 1).
//
// Framework-agnostic: all Postgres reads are injected as a `Readers`
// interface so the resolver is unit-testable without a live DB. The API
// route wires real queries in; the tests inject fakes.

import type {
  RoutingPolicy,
  AuditEntry,
  DomainOutboxEvent,
} from "@/lib/staff-roster-contract";

/** The complete context bundle forwarded to the next authority. */
export interface ForwardContextBundle {
  /** The entity being escalated (approval / watch / pass / …). */
  entity_id: string;
  entity_type: string;
  /** The staff category the item belongs to (zero-hardcoding taxonomy). */
  staff_category: string;
  /** The role key the item is routed to right now. */
  role_key: string;
  /** The version of the routing policy in force. */
  policy_version: number;
  policy_key: string;
  /** Effective window of the policy. */
  effective_from: string;
  effective_to: string | null;
  /** The scope filter (department / desk / block / gate) the item carries. */
  scope_filter: Record<string, unknown>;
  /** Linter outcome (does the active policy pass the transition lint?). */
  linter_result: { valid: boolean; errors: string[]; warnings: string[] };
  /** Dry-Run delta (what the policy change would do, before commit). */
  dry_run_delta: Record<string, unknown>;
  /** The outbox event id (single-ACID-commit outbox reference). */
  outbox_ref: string | null;
  /** The immutable audit history for this entity (Level-4 "Noted" trail). */
  audit_history: AuditEntry[];
  /** The escalation chain the item walks (rule 1). */
  escalation_chain: string[];
  /** The concrete next authority after delegate resolution (the target). */
  next_authority: string;
  /** Which delegate (if any) was resolved to skip an on-leave officer. */
  resolved_delegate: {
    from_role: string;
    to_user_id: string | null;
    to_user_name: string | null;
    expires_at: string | null;
    active: boolean;
  } | null;
}

/** An on-leave delegate pulled from the `delegations` ledger. */
export interface ActiveDelegation {
  delegator_role: string;
  delegatee_user_id: string;
  delegatee_name: string;
  expires_at: string;
}

/**
 * Injected readers. Each is wrapped so a missing table degrades to an
 * empty/neutral value, never a throw — the bundle is always assemblable.
 */
export interface Readers {
  /** Active routing policy for the item (null if none / table missing). */
  policy: () => Promise<RoutingPolicy | null>;
  /** Open outbox event ref for the entity (null if none). */
  outboxRef: () => Promise<string | null>;
  /** Immutable audit history for the entity. */
  auditHistory: () => Promise<AuditEntry[]>;
  /** Linter result for the active policy (default: valid, no findings). */
  linter: () => Promise<{ valid: boolean; errors: string[]; warnings: string[] }>;
  /** Active leave-delegates (from the `delegations` ledger). */
  activeDelegations: () => Promise<ActiveDelegation[]>;
}

export interface ForwardRequest {
  entity_id: string;
  entity_type: string;
  staff_category: string;
  /** The role the item is CURRENTLY stuck at (the authority that can't act). */
  current_role_key: string;
  /** The policy version in force. */
  policy_version: number;
  policy_key: string;
  effective_from: string;
  effective_to: string | null;
  scope_filter: Record<string, unknown>;
  dry_run_delta?: Record<string, unknown>;
}

/**
 * Resolve which authority should receive the bundle, walking the
 * escalation chain and skipping officers who have an active leave-delegate
 * (rule 1 + rule 3 combined). If the current role itself is covered by a
 * delegate, the delegatee becomes the next authority instead.
 */
export function resolveNextAuthority(
  currentRoleKey: string,
  escalationChain: string[],
  activeDelegations: ActiveDelegation[],
): { nextAuthority: string; delegate: ForwardContextBundle["resolved_delegate"] } {
  // Build a map: delegator_role -> active delegatee (earliest-expiring wins).
  const byRole = new Map<string, ActiveDelegation>();
  for (const d of activeDelegations) {
    const cur = byRole.get(d.delegator_role);
    if (!cur || new Date(d.expires_at) < new Date(cur.expires_at)) {
      byRole.set(d.delegator_role, d);
    }
  }

  // Is the current role itself on-leave with a delegate?
  const selfDelegate = byRole.get(currentRoleKey);
  if (selfDelegate) {
    return {
      nextAuthority: selfDelegate.delegatee_name || selfDelegate.delegatee_user_id,
      delegate: {
        from_role: currentRoleKey,
        to_user_id: selfDelegate.delegatee_user_id,
        to_user_name: selfDelegate.delegatee_name,
        expires_at: selfDelegate.expires_at,
        active: true,
      },
    };
  }

  // Otherwise walk the escalation chain from the current role; skip any
  // role that is itself on-leave (its delegatee stands in).
  const idx = escalationChain.indexOf(currentRoleKey);
  const start = idx >= 0 ? idx + 1 : 0;
  for (let i = start; i < escalationChain.length; i++) {
    const role = escalationChain[i];
    const d = byRole.get(role);
    if (d) {
      return {
        nextAuthority: d.delegatee_name || d.delegatee_user_id,
        delegate: {
          from_role: role,
          to_user_id: d.delegatee_user_id,
          to_user_name: d.delegatee_name,
          expires_at: d.expires_at,
          active: true,
        },
      };
    }
    return {
      nextAuthority: role,
      delegate: null,
    };
  }
  // Chain exhausted — no one left to escalate to.
  return { nextAuthority: "PRINCIPAL", delegate: null };
}

/**
 * Assemble the full rule-3 context bundle. Reads are injected; each is
 * try/catch-guarded so a missing table degrades the bundle, not the call.
 */
export async function buildForwardContextBundle(
  req: ForwardRequest,
  readers: Readers,
): Promise<ForwardContextBundle> {
  const [policy, outbox, audit, linter, delegates] = await Promise.all([
    safe(readers.policy, null),
    safe(readers.outboxRef, null),
    safe(readers.auditHistory, []),
    safe(readers.linter, { valid: true, errors: [], warnings: [] }),
    safe(readers.activeDelegations, []),
  ]);

  const escalationChain =
    policy?.escalation_chain ??
    (policy ? [policy.stage_1_role] : []);
  const { nextAuthority, delegate } = resolveNextAuthority(
    req.current_role_key,
    escalationChain,
    delegates as ActiveDelegation[],
  );

  return {
    entity_id: req.entity_id,
    entity_type: req.entity_type,
    staff_category: req.staff_category,
    role_key: req.current_role_key,
    policy_version: policy?.version ?? req.policy_version,
    policy_key: policy?.policy_key ?? req.policy_key,
    effective_from: req.effective_from,
    effective_to: req.effective_to,
    scope_filter: req.scope_filter,
    linter_result: linter as { valid: boolean; errors: string[]; warnings: string[] },
    dry_run_delta: req.dry_run_delta ?? policy?.dry_run_summary ?? {},
    outbox_ref: outbox as string | null,
    audit_history: audit as AuditEntry[],
    escalation_chain: escalationChain,
    next_authority: nextAuthority,
    resolved_delegate: delegate,
  };
}

/** Run an async reader, returning `fallback` on any error. */
async function safe<T>(
  fn: (() => Promise<T>) | undefined,
  fallback: T,
): Promise<T> {
  if (!fn) return fallback;
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/**
 * The outbox record that should accompany a forward (single-ACID-commit
 * pattern): an outbox event is enqueued so the relay drains it
 * (`FOR UPDATE SKIP LOCKED`) and the next authority sees the item in its
 * own queue without the caller re-keying it.
 */
export function forwardOutboxEvent(
  bundle: ForwardContextBundle,
): DomainOutboxEvent {
  return {
    id: "", // assigned by the caller (gen_random_uuid) at commit time
    event_type: "PERMISSION_CONTEXT_FORWARD",
    payload: {
      entity_id: bundle.entity_id,
      entity_type: bundle.entity_type,
      staff_category: bundle.staff_category,
      from_role: bundle.role_key,
      to_authority: bundle.next_authority,
      delegate: bundle.resolved_delegate,
      policy_version: bundle.policy_version,
      policy_key: bundle.policy_key,
      outbox_ref: bundle.outbox_ref,
      audit_tail: bundle.audit_history.length,
      dry_run_delta: bundle.dry_run_delta,
      scope_filter: bundle.scope_filter,
      forwarded_at: new Date().toISOString(),
    },
    status: "PENDING",
    attempts: 0,
    next_retry_at: new Date().toISOString(),
    last_error: null,
    created_at: new Date().toISOString(),
    processed_at: null,
  };
}

/**
 * Map a permission workflow_type to the leadership staff-category key.
 * This is the ONE place in the codebase that translates a workflow to a
 * staff category; it intentionally matches the catalog `staffCategories` keys
 * so the roster view and this bundle share one taxonomy.
 */
export function workflowToCategory(workflowType: string): string {
  const w = (workflowType || "").toLowerCase();
  if (/(exam|oie|regulation|result|condonation|hall.?ticket)/.test(w))
    return "academic_exam";
  if (
    /(leave|staff.?leave|outpass|hostel|curfew|mess|rebate|warden|emission)/
      .test(w)
  )
    return "hostel_estate_security_library";
  if (
    /(admission|accounts|challan|utr|bonafide|tc|library|desks|registry|memo)/
      .test(w)
  )
    return "admin_desk";
  if (/(lab|equipment|practical|stock|consumable|lab_access)/.test(w))
    return "technical_lab";
  if (/(outsourced|contract|vendor|service_provider)/.test(w))
    return "outsourced_contract";
  return "admin_desk";
}
