// src/app/api/sysadmin/agent-executions/[id]/cancel/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/sysadmin/agent-executions/[id]/cancel — request cancellation of an
// execution (control-plane intent).
//
// Honesty contract (§5): this sets the DESIRED state to 'cancelling' and
// signals the dispatcher to confirm the OBSERVED cancellation. It does NOT
// report the execution as stopped merely because a row changed — the response
// carries the cancellation status and an explicit note that termination is
// confirmed only when the execution plane observes it.
//
// Gated sysadmin+admin with step-up (cancelling a running execution is a
// dangerous operation). CSRF enforced by withMutationGuard.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { requestCancellation, ExecutionRepositoryError } from "@/lib/agent/execution/repository";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
  params: Promise<{ id: string }>,
) {
  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return fail("BAD_REQUEST", "id must be a UUID.", 400);
  }
  const auth = ctx.auth;
  const body = (await req.json().catch(() => ({}))) as { reason?: string };

  try {
    const row = await requestCancellation(id, { userId: auth.userId, reason: body.reason });
    if (!row) {
      return fail("NOT_FOUND", `No execution with id ${id}.`, 404);
    }

    await addAudit({
      action: "sysadmin.agent_execution.cancel",
      userId: auth.userId,
      role: auth.role,
      details: { executionId: id, reason: body.reason ?? null, desiredState: row.desired_state, observedState: row.observed_state },
    });

    const alreadyTerminal = row.observed_state === "cancelled";
    return ok({
      executionId: id,
      desiredState: row.desired_state,
      observedState: row.observed_state,
      cancellationRequested: row.desired_state === "cancelling",
      note: alreadyTerminal
        ? "Execution was already cancelled."
        : "Cancellation requested. Termination is confirmed only when the execution plane observes it (desired state is now 'cancelling').",
    });
  } catch (err) {
    if (err instanceof ExecutionRepositoryError) {
      if (err.code === "INVALID_STATE") return fail("INVALID_STATE", err.message, 409);
      log.error({ msg: "sysadmin.agent_executions.cancel.repo", err: String(err) });
      return fail("INTERNAL_ERROR", "Cancellation failed.", 500);
    }
    log.error({ msg: "sysadmin.agent_executions.cancel.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Cancellation failed.", 500);
  }
}

export const POST = withMutationGuard(handlePost as unknown as (req: NextRequest, ctx: { auth: AuthContext }) => Promise<Response>, {
  requiredRole: ["sysadmin", "admin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_agent_executions_cancel", maxRequests: 30 },
});