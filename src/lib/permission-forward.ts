/**
 * permission-forward.ts
 *
 * Orchestrates hostel-permission forwards and step-up authentication.
 */
import { errMsg, errCode } from "@/lib/err-msg";
import { query, withTransaction } from "@/lib/postgres";
import { verifyPassword, hashPassword } from "@/lib/auth-token";
import { forwardTicket, type ForwardTicketResult } from "@/lib/permission-workflow-pure";
import { addAudit, addNotification } from "@/lib/db";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { forwardOutboxEvent, workflowToCategory, type ForwardContextBundle } from "@/lib/permission-forward-bundle";
import type { Role } from "@/lib/types";
import { NextResponse } from "next/server";

/**
 * Normalize a delegation delegate_role value. After the principal/warden
 * consolidation (20261125000001), any legacy "warden" delegate_target should be
 * treated as "principal" so downstream lookups resolve to the right actors.
 */
export function normalizeDelegateRole(role: string): string {
  return role === "warden" ? "principal" : role;
}

export const DIRECT_GENERATE_ROLES: Role[] = [
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "principal",
  "admin",
  "sysadmin",
];

export const APPROVAL_PASSWORD_MIN_LENGTH = 12;

export async function hashApprovalPassword(pw: string): Promise<string> {
  return hashPassword(pw);
}

export async function validateApprovalPasswordPolicy(
  pw: string,
  loginHash?: string | null,
  currentHash?: string | null
): Promise<{ code: string; message: string } | null> {
  if (!pw || pw.length < APPROVAL_PASSWORD_MIN_LENGTH) {
    return { code: "WEAK_PASSWORD", message: `Password must be at least ${APPROVAL_PASSWORD_MIN_LENGTH} characters long.` };
  }
  if (loginHash && (await verifyPassword(pw, loginHash))) {
    return { code: "PASSWORD_MATCHES_LOGIN", message: "Approval password cannot match your login password." };
  }
  if (currentHash && (await verifyPassword(pw, currentHash))) {
    return { code: "PASSWORD_MATCHES_CURRENT", message: "New approval password must be different from current approval password." };
  }
  return null;
}

export interface StepupOutcome {
  ok: boolean;
  code: string;
  message: string;
  failed?: boolean;
}

export async function checkStepupPassword(
  userId: string,
  role: Role | string,
  password: string = ""
): Promise<StepupOutcome> {
  if (!password) {
    return { ok: false, code: "STEPUP_PASSWORD_REQUIRED", message: "Approval password required" };
  }
  const { rows } = await query<{ approval_password_hash: string | null }>(
    `SELECT approval_password_hash FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  const hash = rows[0]?.approval_password_hash;
  if (!hash) {
    return { ok: false, code: "APPROVAL_PASSWORD_NOT_SET", message: "Approval password not set for this account" };
  }
  const valid = await verifyPassword(password, hash);
  if (!valid) {
    await addAudit({
      action: "PERMISSION_STEPUP_FAILED",
      userId,
      role: String(role) as Role,
      details: JSON.stringify({ reason: "incorrect_approval_password" }),
    });
    return { ok: false, code: "INVALID_APPROVAL_PASSWORD", message: "Incorrect approval password", failed: true };
  }
  return { ok: true, code: "OK", message: "Success" };
}

export async function prepareHostelForward(args: {
  ticketParam: string;
  authUserId: string;
  authUserRole: string;
  authUserEmail?: string;
  actorName: string;
  body: { targetRole?: string; comment?: string; stepupPassword?: string };
}) {
  const { getScopedTicket } = await import("@/lib/permission-workflow");
  const scoped = await getScopedTicket(args.ticketParam, args.authUserId, args.authUserRole);
  if ("notFound" in scoped) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "Ticket not found" } }, { status: 404 }) };
  }
  if ("forbidden" in scoped) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "FORBIDDEN", message: "Not allowed" } }, { status: 403 }) };
  }
  const ticket = scoped.request;
  const targetRole = normalizeDelegateRole(args.body.targetRole ?? "");
  const comment = args.body.comment;
  if (!targetRole) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "MISSING_TARGET", message: "targetRole required" } }, { status: 400 }) };
  }
  if (!comment || !comment.trim()) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "COMMENT_REQUIRED", message: "Forward comment is required" } }, { status: 400 }) };
  }
  return {
    ok: true as const,
    ticket,
    actor: { id: args.authUserId, name: args.actorName, role: args.authUserRole },
    targetRole,
    comment,
    stepupVerified: false,
  };
}

export async function applyHostelForward(args: {
  ticket: any;
  actor: { id: string; name: string; role: string };
  targetRole: string;
  comment: string;
  stepupVerified: boolean;
  authUserRole: string;
  authUserEmail?: string;
  authUserId: string;
}): Promise<{ ok: boolean; response?: NextResponse }> {
  let result: ForwardTicketResult;
  try {
    result = forwardTicket({
      ticket: args.ticket,
      actor: args.actor,
      targetRole: args.targetRole,
      comment: args.comment,
      stepupVerified: args.stepupVerified,
    });
  } catch (err) {
    const code = errCode(err) ?? "FORWARD_RULE_ERROR";
    const status = code === "STEPUP_REQUIRED" ? 400 : 422;
    return { ok: false, response: NextResponse.json({ success: false, error: { code, message: errMsg(err) } }, { status }) };
  }

  const ticket = args.ticket;
  const staffCategory = workflowToCategory(ticket.workflow_type);

  const bundle: ForwardContextBundle = {
    entity_id: ticket.id,
    entity_type: "permission",
    staff_category: staffCategory,
    role_key: ticket.current_stage,
    policy_version: 1,
    policy_key: `permission.${ticket.workflow_type}`,
    effective_from: new Date().toISOString(),
    effective_to: null,
    scope_filter: { ticket_id: ticket.id, workflow_type: ticket.workflow_type },
    linter_result: { valid: true, errors: [], warnings: [] },
    dry_run_delta: {},
    outbox_ref: null,
    audit_history: [],
    escalation_chain: [],
    next_authority: args.targetRole,
    resolved_delegate: null,
  };

  try {
    await withOutboxTransaction(
      async (tx) => {
        const u = result.updates;
        await tx.query(
          `UPDATE public.permissions
             SET current_stage = $1,
                 stage_history = $2,
                 routed_to_role = $3,
                 forwarded_from_role = $4,
                 forward_comment = $5,
                 stepup_verified_at = $6,
                 updated_at = now()
           WHERE id = $7`,
          [
            u.current_stage,
            u.stage_history,
            u.routed_to_role,
            u.forwarded_from_role,
            u.forward_comment,
            u.stepup_verified_at ?? null,
            ticket.id,
          ],
        );
      },
      {
        tenantId: "00000000-0000-0000-0000-000000000000",
        eventType: "PERMISSION_CONTEXT_FORWARD",
        scopeFilter: { ticket_id: ticket.id, workflow_type: ticket.workflow_type },
        payload: forwardOutboxEvent(bundle).payload,
      },
      undefined,
      {
        tenantId: "00000000-0000-0000-0000-000000000000",
        actorId: args.authUserId,
        actorRole: args.authUserRole,
        actionKey: result.effects.auditAction,
        isNotedAudit: true,
        reason: args.comment,
        payloadSnapshot: {
          ticket_id: ticket.id,
          ticket_number: ticket.ticket_number,
          target_role: args.targetRole,
          comment: args.comment,
          bundle,
        },
      },
    );
  } catch (err) {
    const code = errCode(err) ?? "DB_ERROR";
    const status = code === "STEPUP_REQUIRED" ? 400 : 500;
    return { ok: false, response: NextResponse.json({ success: false, error: { code, message: errMsg(err) } }, { status }) };
  }

  if (result.effects.notifyUserId) {
    await addNotification(
      "user",
      result.effects.notifyUserId,
      "permission",
      "Ticket Forwarded",
      result.effects.notifyMessage ?? "Your ticket has been forwarded"
    );
  }

  return { ok: true };
}

export async function prepareEscalateUp(args: {
  ticketParam: string;
  authUserId: string;
  authUserRole: string;
}) {
  const { getScopedTicket } = await import("@/lib/permission-workflow");
  const scoped = await getScopedTicket(args.ticketParam, args.authUserId, args.authUserRole);
  if ("notFound" in scoped) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "NOT_FOUND", message: "Ticket not found" } }, { status: 404 }) };
  }
  if ("forbidden" in scoped) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "FORBIDDEN", message: "Not allowed" } }, { status: 403 }) };
  }
  const ticket = scoped.request;
  const currentStage = ticket.current_stage;
  const { resolveNextStage } = await import("@/lib/permission-workflow");
  const nextStage = resolveNextStage(ticket.workflow_type, currentStage);
  if (!nextStage) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: { code: "CANNOT_ESCALATE", message: "Ticket is already at final stage" } }, { status: 400 }) };
  }
  return { ok: true as const, ticket, nextStage };
}

export async function applyEscalateUp(args: {
  ticket: any;
  nextStage: string;
  actor: { id: string; name: string; role: string };
  authUserEmail?: string;
  reason?: string;
}) {

  const { appendStageHistory } = await import("@/lib/permission-workflow");
  const history = appendStageHistory(
    args.ticket.stage_history,
    args.actor,
    "ESCALATE",
    args.reason ?? "Escalated by supervisor",
    { from: args.ticket.current_stage, to: args.nextStage }
  );

  let dbError: string | null = null;
  try {
    const res = await withTransaction(
      async (tx) =>
        tx.query(
          `UPDATE public.permissions
            SET current_stage = $1, routed_to_role = $1, stage_history = $2::jsonb, updated_at = now()
          WHERE id = $3::uuid
          RETURNING id`,
          [args.nextStage, JSON.stringify(history), args.ticket.id]
        ),
      { currentUserId: args.ticket.requester_user_id, currentRole: args.actor.role }
    );
    if (res.rowCount === 0) {
      dbError = "RLS policy did not permit the stage update (0 rows affected)";
      console.error("[permissions escalate] RLS no-op update", dbError);
    }
  } catch (e) {
    dbError = errMsg(e) ?? "unknown error";
    if (errCode(e) === "42501") {
      console.error("[permissions escalate] RLS blocked update", errMsg(e));
    } else {
      console.error("[permissions escalate] DB error", errMsg(e));
    }
  }

  if (dbError) {
    return { ok: false, response: NextResponse.json({ success: false, error: { code: "DB_ERROR", message: dbError } }, { status: 500 }) };
  }

  await addAudit({
    action: "PERMISSION_ESCALATED",
    userId: args.actor.id,
    userName: args.authUserEmail ?? args.actor.id,
    role: args.actor.role as Role,
    details: JSON.stringify({ ticket: args.ticket.ticket_number, nextStage: args.nextStage }),
  });

  return { ok: true };
}
