import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import {
  getGovernanceExecutor,
  type ExecuteSubject,
} from "@/lib/governance-executor";
import { z } from "zod";

/**
 * POST /api/governance/actions/[id]/execute
 *
 * Closes the loop: an APPROVED governance_actions row becomes EXECUTED.
 *
 *   1. Load the action; it must be APPROVED (both signs recorded) — else 409.
 *   2. Resolve the executor for the action_key (null = pure-approval).
 *   3. In ONE transaction:
 *        - run the domain mutation (executor.run),
 *        - insert the domain_outbox row (the relay fans it out),
 *        - insert the immutable audit_events row,
 *        - stamp governance_actions -> EXECUTED (outbox_ref + closed_at),
 *        - append governance_action_history (APPROVED -> EXECUTED).
 *
 * If the domain mutation throws, the whole transaction rolls back and the
 * action stays APPROVED so it can be retried — the loop never half-fires.
 *
 * Authority: the Custodian + Owner tiers (sysadmin / principal) may execute.
 * The meta-rule action_keys (governance_matrix / RBAC edits) additionally
 * require the maker + checker to include both principal and sysadmin, which
 * the sign route already enforced; execute just performs the write.
 */

const Body = z.object({
  entity_ref: z.string().min(1).max(128),
  params: z.record(z.string(), z.unknown()).optional(),
});

async function handleExecute(
  req: NextRequest,
  ctx: { auth: AuthContext }
): Promise<Response> {
  const auth = ctx.auth;
  const executorRoles = ["sysadmin", "principal"];
  if (!executorRoles.includes(auth.role)) {
    return fail(
      "FORBIDDEN",
      `Executing a governance action requires one of: ${executorRoles.join(", ")}`,
      403
    );
  }

  const id = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];
  if (!id) return fail("BAD_REQUEST", "missing action id in path");

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail("VALIDATION", "Invalid body", 400, { issues: parsed.error.issues });
  }
  const subject: ExecuteSubject = {
    entity_ref: parsed.data.entity_ref,
    params: parsed.data.params ?? {},
  };

  // 1. Load the action + its matrix row.
  let action: { rows: Array<Record<string, unknown>> };
  try {
    action = await query(
      `SELECT ga.id, ga.action_key, ga.status, ga.owner_role, ga.reason,
              ga.maker_id, ga.checker_id,
              gm.channel, gm.required_approvers_count, gm.eligible_roles
         FROM public.governance_actions ga
         JOIN public.governance_matrix gm ON gm.id = ga.policy_version_id
        WHERE ga.id = $1`,
      [id]
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // RLS / schema gap: degrade to 404 (no executable action) instead of 500.
    if (msg.includes("row-level security") || msg.includes("42501") || msg.includes("does not exist")) {
      return fail("NOT_FOUND", `No governance_action with id ${id}`, 404);
    }
    return fail("INTERNAL_ERROR", `Failed to load governance action: ${msg}`, 500);
  }
  if (action.rows.length === 0) {
    return fail("NOT_FOUND", `No governance_action with id ${id}`, 404);
  }
  const a = action.rows[0] as {
    id: string;
    action_key: string;
    status: string;
    owner_role: string;
    reason: string | null;
    maker_id: string | null;
    checker_id: string | null;
    channel: string;
    required_approvers_count: number;
    eligible_roles: string[];
  };

  // 2. Only APPROVED actions execute.
  if (a.status !== "APPROVED") {
    return fail(
      "NOT_APPROVED",
      `Action ${a.id} is ${a.status}; complete the maker/checker sign first`,
      409
    );
  }

  // 3. Resolve the executor (null = pure-approval, no domain write).
  const executor = getGovernanceExecutor(a.action_key);

  let outboxRef = "";
  let auditRef = "";
  let summary = executor ? "" : "Pure-approval action (no domain mutation)";

  // 4. One ACID transaction: domain write + outbox + audit + history.
  // If the domain write throws, the transaction rolls back and the action
  // stays APPROVED (the loop never half-fires) — surface a clean 500.
  try {
    await withTransaction(async (tx) => {
    if (executor) {
      const r = await executor.run(tx, subject, {
        actor: auth,
        actionKey: a.action_key,
        reason: a.reason ?? "",
      });
      summary = r.summary;
    }

    // Outbox row (the relay fans this out to SSE / Redis).
    const outbox = await tx.query(
      `INSERT INTO public.domain_outbox
         (event_type, payload, status)
       VALUES ($1, $2, 'PENDING')
       RETURNING id`,
      [
        executor?.outboxEventType ?? "GOVERNANCE_ACTION_EXECUTED",
        JSON.stringify({
          governance_action_id: a.id,
          action_key: a.action_key,
          entity_ref: subject.entity_ref,
          executed_by: auth.userId,
          executed_by_role: auth.role,
          maker: a.maker_id,
          checker: a.checker_id,
        }),
      ]
    );
    outboxRef = (outbox.rows[0] as { id: string | number }).id as string;

    // Immutable audit row.
    const audit = await tx.query(
      `INSERT INTO public.audit_events
         (actor_id, actor_type, role_context, entity_scope, action, resource,
          resource_id, after_state)
       VALUES ($1, 'human', $2, $3, $4, $5, $6, $7)
       RETURNING event_id`,
      [
        auth.userId,
        auth.role,
        a.owner_role,
        a.action_key,
        "governance_action",
        a.id,
        JSON.stringify({ summary, entity_ref: subject.entity_ref }),
      ]
    );
    auditRef = (audit.rows[0] as { event_id: string }).event_id;

    // Stamp the action row EXECUTED.
    await tx.query(
      `UPDATE public.governance_actions
          SET status = 'EXECUTED',
              outbox_ref = $2::uuid,
              audit_ref = $3::uuid,
              closed_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [a.id, outboxRef, auditRef]
    );

    // Append the history row.
    await tx.query(
      `INSERT INTO public.governance_action_history
         (governance_action_id, from_status, to_status, actor_id, actor_role, reason)
       VALUES ($1, 'APPROVED', 'EXECUTED', $2, $3, $4)`,
      [a.id, auth.userId, auth.role, summary]
    );
  });
  } catch (err) {
    // The domain write (or a downstream stamp) failed: the transaction has
    // already rolled back, so the action is still APPROVED and can be
    // retried. Surface a clean 500 — never a half-executed state.
    const message = err instanceof Error ? err.message : "unknown error";
    // RLS violation: the write is blocked because gate_app's role context
    // lacks the matching row-level security policy for the affected table
    // (e.g. movement_logs has a SELECT-only policy, no INSERT/UPDATE).
    // This is a configuration gap, not a data defect — degrade to 503
    // (service unavailable) with a clear code rather than a 500 "execute
    // failed".
    if (message.includes("row-level security")) {
      return fail(
        "RLS_WRITE_BLOCKED",
        `Governance execute rolled back: ${message}`,
        503
      );
    }
    // 42501 is the pgsql error code for RLS violation — also 503.
    const errAny = err as { code?: string };
    if (errAny.code === "42501") {
      return fail("RLS_WRITE_BLOCKED", `Governance execute rolled back: ${message}`, 503);
    }
    return fail("EXECUTION_FAILED", `Execute rolled back: ${message}`, 500);
  }

  return ok({
    id: a.id,
    status: "EXECUTED",
    outbox_ref: outboxRef,
    audit_ref: auditRef,
    summary,
  });
}

export const POST = withMutationGuard(handleExecute, {
  requiredRole: TIER.SYSADMIN,
  requiresStepUp: true,
});
