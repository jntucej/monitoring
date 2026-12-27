// src/lib/agent/tools/vice-principal/prepare-tools.ts
// Vice Principal SENSITIVE-ACTION PREPARATION tools.
//
// Same contract as the Principal family: prepare + validate only, return a
// confirmation-bound draft action card, never write, never execute.
//
// The one first-class capability here is the escalation bridge: the VP
// raises a structured flag to the Principal. The flag row is created by the
// real, guarded POST /api/vp/bridge when the operator confirms the card —
// not by this handler.

import type { AuthContext } from "@/lib/authContext";
import { buildDraftAction, type DraftActionCard } from "../../toolGateway";
import { assertExecutiveRole } from "@/lib/executive/context";
import { query } from "@/lib/postgres";

type Outcome =
  | { ok: true; draft: DraftActionCard }
  | { ok: false; reason: string; message: string };

/** VP-only gate: admin/sysadmin (operator surface) pass; the principal and
 *  everyone else fail closed. The VP family is the VP's own queue. */
function assertVpAuth(auth: AuthContext): string | null {
  try {
    const r = assertExecutiveRole(auth.role);
    if (r === "principal") {
      return "The Principal uses the principal executive tool family; the Vice Principal bridge is raised by the Vice Principal (or the admin/sysadmin operator surface).";
    }
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "FORBIDDEN";
  }
}

/** Prepare a structured escalation flag to the Principal (the bridge). */
export async function prepareVpEscalation(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertVpAuth(auth);
  if (denied) return { ok: false, reason: "ROLE_MISMATCH", message: denied };

  const note = (typeof args.note === "string" ? args.note : "").trim();
  if (!note || note.length < 10) {
    return {
      ok: false,
      reason: "NOTE_TOO_SHORT",
      message:
        "An escalation needs a substantive note (>= 10 chars): what changed, why it needs the Principal, and what decision is requested.",
    };
  }
  const ticketId =
    typeof args.ticket_id === "string" && args.ticket_id
      ? args.ticket_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : null;

  // Attach source references when a permission ticket is cited: verify it
  // exists so the flag is evidence-backed, never fabricated.
  let ticketRef: { ticket: string; status: string; workflowType: string } | null = null;
  if (ticketId) {
    const { rows } = await query<{
      ticket_number: string;
      status: string;
      workflow_type: string;
    }>(
      `SELECT ticket_number, status, workflow_type
         FROM public.permissions
        WHERE id = $1::uuid OR ticket_number = $1
        LIMIT 1`,
      [ticketId],
    ).catch(() => ({ rows: [] as never[] }));
    const t = rows[0];
    if (!t) {
      return {
        ok: false,
        reason: "TICKET_NOT_FOUND",
        message: `No permission ticket matching '${ticketId}'. Escalate with a valid reference or a standalone note.`,
      };
    }
    ticketRef = {
      ticket: t.ticket_number,
      status: t.status,
      workflowType: t.workflow_type,
    };
  }

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: ticketId ?? "bridge",
    title: `Escalation to Principal: ${note.slice(0, 80)}`,
    summary:
      "Raises a structured flag on the Principal's bridge (vp_flags). The Principal's agent + inbox surface reflect it; their response is tracked via the same bridge history.",
    payload: {
      note,
      ticketId,
      evidence: ticketRef
        ? {
            ticket: ticketRef.ticket,
            status: ticketRef.status,
            workflowType: ticketRef.workflowType,
          }
        : undefined,
      context: typeof args.context === "string" ? args.context : undefined,
      requestedDecision:
        typeof args.requested_decision === "string" ? args.requested_decision : undefined,
    },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: "/api/vp/bridge",
      approval_chain: ["vice_principal"],
      // The bridge POST is the VP's own action; no second approver is needed
      // to RAISE a flag (the Principal's response is a separate, Principal-
      // side action with its own guard).
    },
  };
}

/** Prepare a circular decision on behalf of the VP's shared deputy-governance
 *  authority (VP is in TIER.APPROVER). */
export async function prepareVpCircularDecision(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertVpAuth(auth);
  if (denied) return { ok: false, reason: "ROLE_MISMATCH", message: denied };

  const circularId =
    typeof args.circular_id === "string"
      ? args.circular_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  if (!circularId) {
    return { ok: false, reason: "MISSING_CIRCULAR", message: "Provide a circular id to prepare a decision for." };
  }
  const decision =
    args.decision === "reject" || args.decision === "note" ? args.decision : "approve";

  const { rows } = await query<{ id: string; title: string; status: string }>(
    `SELECT id, title, status FROM public.circular_requests WHERE id = $1::uuid LIMIT 1`,
    [circularId],
  ).catch(() => ({ rows: [] as never[] }));
  const circular = rows[0];
  if (!circular) {
    return { ok: false, reason: "CIRCULAR_NOT_FOUND", message: `No circular with id ${circularId}.` };
  }

  const draft = buildDraftAction(auth, {
    action_type: "circular_decide",
    target_ref: circularId,
    title: `Circular decision (VP): ${decision} '${circular.title}'`,
    summary: `Vice Principal proposes ${decision} for ${circular.title}.`,
    payload: { decision, reason: typeof args.reason === "string" ? args.reason : undefined },
  });
  return {
    ok: true,
    draft: {
      ...draft,
      endpoint: `/api/circulars/${encodeURIComponent(circularId)}/decide`,
      approval_chain: ["vice_principal"],
    },
  };
}

/** Prepare an academic-deadline change (institutional_deadlines). The write
 *  happens only through the guarded route after confirmation. */
export async function prepareVpDeadlineChange(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertVpAuth(auth);
  if (denied) return { ok: false, reason: "ROLE_MISMATCH", message: denied };

  const deadlineId =
    typeof args.deadline_id === "string"
      ? args.deadline_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  const newDueAt = typeof args.new_due_at === "string" ? args.new_due_at : "";
  if (!deadlineId || !newDueAt) {
    return {
      ok: false,
      reason: "MISSING_DEADLINE_FIELDS",
      message: "A deadline change needs the deadline id (or reference) and the new due date (YYYY-MM-DD or ISO).",
    };
  }
  if (Number.isNaN(Date.parse(newDueAt))) {
    return { ok: false, reason: "INVALID_DUE_DATE", message: `'${newDueAt}' is not a parseable date.` };
  }

  const { rows } = await query<{ id: string; name: string; deadline_at: string | null }>(
    `SELECT id, name, deadline_at::text AS deadline_at FROM public.institutional_deadlines WHERE id = $1::uuid LIMIT 1`,
    [deadlineId],
  ).catch(() => ({ rows: [] as never[] }));
  const dl = rows[0];
  if (!dl) {
    return { ok: false, reason: "DEADLINE_NOT_FOUND", message: `No institutional deadline '${deadlineId}'.` };
  }

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: deadlineId,
    title: `Deadline change: '${dl.name}' ${dl.deadline_at ? `(${dl.deadline_at})` : "(undated)"} → ${newDueAt}`,
    summary:
      "VP proposes a deadline change. The change-set is versioned; if the source record is edited after this card is built, the prepared change-set is invalidated and must be rebuilt.",
    payload: { deadlineId, newDueAt, reason: typeof args.reason === "string" ? args.reason : undefined },
  });
  return { ok: true, draft: { ...draft, approval_chain: ["vice_principal"] } };
}

/** Prepare an exam-access exception decision (the queue the VP coordinates
 *  with the exam office). */
export async function prepareVpExamAccessDecision(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<Outcome> {
  const denied = assertVpAuth(auth);
  if (denied) return { ok: false, reason: "ROLE_MISMATCH", message: denied };

  const ticket =
    typeof args.ticket_id === "string"
      ? args.ticket_id
      : typeof args.target_ref === "string"
        ? args.target_ref
        : "";
  if (!ticket) {
    return { ok: false, reason: "MISSING_TICKET", message: "Provide the exam-access exception ticket to decide." };
  }
  const decision = args.decision === "reject" ? "reject" : "grant";

  const draft = buildDraftAction(auth, {
    action_type: "workflow_transition",
    target_ref: ticket,
    title: `Exam access decision (VP): ${decision} ${ticket}`,
    summary:
      "VP prepares an exam-access exception decision; execution goes through the exam-access route's own guard (scoped to the exam chain).",
    payload: { ticketId: ticket, decision, reason: typeof args.reason === "string" ? args.reason : undefined },
  });
  return { ok: true, draft: { ...draft, approval_chain: ["vice_principal", "principal"] } };
}
