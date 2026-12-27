// src/lib/agent/tools/principal/prepare-tools.ts
// Principal SENSITIVE-ACTION PREPARATION tools.
//
// Contract: these handlers PREPARE and VALIDATE a proposed state change and
// return a confirmation-bound draft action card. They NEVER write and never
// execute. The card carries:
//   - the exact endpoint + method + payload that WOULD run
//   - the approval chain / execution boundary (step-up, quorum, CSRF)
//   - requires_confirmation: true
// The card is only ever executed by a separate, explicitly-confirmed call
// from the UI against the real guarded route (which re-checks role, CSRF,
// and step-up). A conversation message is not an approval.
//
// The role gate (PRINCIPAL_DRAFT_ROLES in the permission engine) runs before
// any handler; each handler re-asserts the executive role via assertExecutiveRole.

import type { AuthContext } from "@/lib/authContext";
import { buildDraftAction, type DraftActionCard } from "../../toolGateway";
import { assertExecutiveRole } from "@/lib/executive/context";
import { query } from "@/lib/postgres";

type Outcome =
  | { ok: true; draft: DraftActionCard }
  | { ok: false; reason: string; message: string };

function assertPrincipal(auth: AuthContext): string | null {
  try {
    assertExecutiveRole(auth.role);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "FORBIDDEN";
  }
}

/** Prepare a circular decision (approve / reject / note). */
export async function preparePrincipalCircularDecision(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertPrincipal(auth);
  if (denied) return { ok: false, reason: "NOT_EXECUTIVE_ROLE", message: denied };

  const circularId =
    typeof args.circular_id === "string"
      ? args.circular_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  if (!circularId) {
    return {
      ok: false,
      reason: "MISSING_CIRCULAR",
      message: "Provide a circular id (or reference) to prepare a decision for.",
    };
  }
  const decision = (args.decision === "reject" || args.decision === "note")
    ? args.decision
    : "approve";

  // Validate the circular exists and is in a decidable state (read-only).
  const { rows } = await query<{ id: string; title: string; status: string }>(
    `SELECT id, title, status FROM public.circular_requests WHERE id = $1::uuid LIMIT 1`,
    [circularId],
  ).catch(() => ({ rows: [] as never[] }));
  const circular = rows[0];
  if (!circular) {
    return { ok: false, reason: "CIRCULAR_NOT_FOUND", message: `No circular with id ${circularId}.` };
  }
  if (circular.status !== "published" && circular.status !== "pending") {
    return {
      ok: false,
      reason: "CIRCULAR_NOT_DECIDABLE",
      message: `Circular '${circular.title}' is in state '${circular.status}' and cannot be decided from this surface.`,
    };
  }

  const draft = buildDraftAction(auth, {
    action_type: "circular_decide",
    target_ref: circularId,
    title: `Circular decision: ${decision} '${circular.title}'`,
    summary: `Principal proposes ${decision} for ${circular.title}.`,
    payload: {
      decision,
      reason: typeof args.reason === "string" ? args.reason : undefined,
    },
  });
  return { ok: true, draft: { ...draft, approval_chain: ["principal"] } };
}

/** Prepare policy publication or rollback. Lint/dry-run first (existing
 *  capability), then a confirmation-bound publish-or-rollback card. */
export async function preparePrincipalPolicyPublication(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertPrincipal(auth);
  if (denied) return { ok: false, reason: "NOT_EXECUTIVE_ROLE", message: denied };

  const targetRef =
    typeof args.policy_ref === "string"
      ? args.policy_ref
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  const mode = args.mode === "rollback" ? "rollback" : "publish";
  if (!targetRef) {
    return {
      ok: false,
      reason: "MISSING_POLICY_REF",
      message: "Provide a policy reference (or version for rollback) to prepare.",
    };
  }

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: targetRef,
    title:
      mode === "rollback"
        ? `Policy rollback to ${targetRef}`
        : `Policy publication: ${targetRef}`,
    summary:
      mode === "rollback"
        ? "References an identifiable prior version. Lint + dry-run must pass first; the route re-checks authorization."
        : "Lint + dry-run must pass first; publication requires explicit authorized approval at the route.",
    payload: {
      policyRef: targetRef,
      mode,
      note: typeof args.note === "string" ? args.note : undefined,
    },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: "/api/principal/policy/publish-or-rollback",
      approval_chain: ["principal"],
    },
  };
}

/** Prepare a response to a VP escalation flag. */
export async function preparePrincipalEscalationResponse(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertPrincipal(auth);
  if (denied) return { ok: false, reason: "NOT_EXECUTIVE_ROLE", message: denied };

  const flagId =
    typeof args.flag_id === "string"
      ? args.flag_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  if (!flagId) {
    return { ok: false, reason: "MISSING_FLAG", message: "Provide the escalation flag id to respond to." };
  }
  const action = args.action === "resolve" ? "resolve" : "acknowledge";
  const note = typeof args.note === "string" ? args.note : "";

  const { rows } = await query<{ id: string; status: string; note: string }>(
    `SELECT id, status, note FROM public.vp_flags WHERE id = $1::uuid LIMIT 1`,
    [flagId],
  ).catch(() => ({ rows: [] as never[] }));
  const flag = rows[0];
  if (!flag) return { ok: false, reason: "FLAG_NOT_FOUND", message: `No escalation flag ${flagId}.` };
  if (flag.status !== "OPEN") {
    return {
      ok: false,
      reason: "FLAG_ALREADY_HANDLED",
      message: `Flag is '${flag.status}'; only OPEN flags need a response.`,
    };
  }

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: flagId,
    title: `Escalation response: ${action} — ${flag.note.slice(0, 80)}`,
    summary: "The Principal acknowledges or resolves the VP's escalation flag; the VP's bridge GET reflects the new state.",
    payload: { action, note },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: `/api/principal/inbound/${encodeURIComponent(flagId)}/respond`,
      approval_chain: ["principal"],
    },
  };
}

/** Prepare a time-bound delegation. Delegation never broadens the delegatee
 *  beyond what the underlying policy permits; expiry is mandatory. */
export async function preparePrincipalDelegation(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertPrincipal(auth);
  if (denied) return { ok: false, reason: "NOT_EXECUTIVE_ROLE", message: denied };

  const delegateeId = typeof args.delegatee_id === "string" ? args.delegatee_id : "";
  const delegatedRole = typeof args.role === "string" ? args.role : "";
  const scope = typeof args.scope === "string" ? args.scope : null;
  if (!delegateeId || !delegatedRole) {
    return {
      ok: false,
      reason: "MISSING_DELEGATION_FIELDS",
      message: "A delegation needs a delegatee id, the role to act as, and a scope + expiry.",
    };
  }
  const expiryDays =
    typeof args.expiry_days === "number" && args.expiry_days > 0
      ? Math.min(args.expiry_days, 90)
      : 14;

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: delegateeId,
    title: `Delegate '${delegatedRole}' duties to ${delegateeId} for ${expiryDays} days`,
    summary: `Time-bound delegation (scope: ${scope ?? "institution"}). The delegatee can act ONLY within the window and scope; the delegation id is carried into the audit trail.`,
    payload: {
      delegateeId,
      role: delegatedRole,
      scope,
      expiryDays,
      reason: typeof args.reason === "string" ? args.reason : undefined,
    },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: "/api/admin/roles/delegate",
      approval_chain: ["principal"],
    },
  };
}

/** Prepare a lockdown command (initiate or approve-pending). This is the
 *  highest-impact card: the note makes the execution boundary explicit and
 *  the route requires step-up re-auth + CSRF. */
export async function preparePrincipalLockdown(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertPrincipal(auth);
  if (denied) return { ok: false, reason: "NOT_EXECUTIVE_ROLE", message: denied };

  const action = args.action === "approve" ? "approve" : "initiate";
  const publicMessage = typeof args.public_message === "string" ? args.public_message.trim() : "";

  if (action === "approve") {
    const ruleId =
      typeof args.rule_id === "string"
        ? args.rule_id
        : typeof args.target_ref === "string"
          ? args.target_ref
          : "";
    if (!ruleId) {
      return { ok: false, reason: "MISSING_RULE_ID", message: "Provide the PENDING_PRINCIPAL rule id to approve." };
    }
    const draft = buildDraftAction(auth, {
      action_type: "workflow_transition",
      target_ref: ruleId,
      title: "Approve pending lockdown (Principal command)",
      summary:
        "PATCH /api/admin/lockdown — principal-only, step-up re-auth required. Approval makes the rule ACTIVE and blocks gate scans per scope.",
      payload: { id: ruleId },
    });
    return {
      ok: true,
      draft: {
        ...draft,
        endpoint: "/api/admin/lockdown",
        method: "PATCH",
        approval_chain: ["principal"],
      },
    };
  }

  if (!publicMessage) {
    return {
      ok: false,
      reason: "MISSING_PUBLIC_MESSAGE",
      message: "A lockdown initiation requires a public_message (what affected users will see).",
    };
  }
  const scopeType =
    typeof args.scope_type === "string" && args.scope_type !== "campus"
      ? args.scope_type
      : "campus";
  const targetValues: string[] = Array.isArray(args.target_values)
    ? (args.target_values as string[])
    : [];
  const expiryDays =
    typeof args.expiry_days === "number" && args.expiry_days > 0 ? args.expiry_days : null;

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: "lockdown",
    title: `Initiate ${scopeType} lockdown${targetValues.length ? ` on ${targetValues.join(", ")}` : ""}`,
    summary:
      "POST /api/admin/lockdown — principal activates immediately. Non-campus scopes must be time-boxed. Lift later via DELETE (step-up).",
    payload: {
      scope_type: scopeType,
      target_values: targetValues,
      public_message: publicMessage,
      evacuation: args.evacuation === true,
      expires_at: expiryDays
        ? new Date(Date.now() + expiryDays * 86_400_000).toISOString().slice(0, 10)
        : null,
    },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: "/api/admin/lockdown",
      approval_chain: ["principal"],
    },
  };
}
