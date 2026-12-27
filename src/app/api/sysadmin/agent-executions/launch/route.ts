// src/app/api/sysadmin/agent-executions/launch/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/sysadmin/agent-executions/launch — admit and enqueue an agent
// execution (the control-plane entry point of the Phase 1 vertical slice).
//
// Flow: validate body → run the admission gate (kill switch, role policy,
// ACTIVE manifest, budget sanity, delegation depth) → create a durable QUEUED
// execution record + first event → return the execution id. The dispatcher
// worker then claims the QUEUED row and drives it; this route NEVER pretends
// the execution has run.
//
// Gated sysadmin+admin with step-up (launching an execution is a state-changing
// operation). CSRF is enforced by withMutationGuard.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { admitExecution, AdmissionDeniedError } from "@/lib/agent/execution/admission";
import type { AgentCategory } from "@/lib/agent/execution/repository";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const LaunchBody = z.object({
  agentKey: z.string().min(1).max(128),
  agentCategory: z.enum(["role", "task", "review", "coordinator", "privileged", "single_use"]),
  taskId: z.string().max(200).nullable().optional(),
  correlationId: z.string().max(200).nullable().optional(),
  parentExecutionId: z.string().uuid().nullable().optional(),
  scopeFilter: z.record(z.string(), z.unknown()).optional(),
  budget: z
    .object({
      tokens: z.number().int().positive().nullable().optional(),
      costNuc: z.number().nonnegative().nullable().optional(),
      toolCalls: z.number().int().positive().nullable().optional(),
      runtimeMs: z.number().int().positive().nullable().optional(),
      delegationDepth: z.number().int().nonnegative().optional(),
    })
    .optional(),
  singleUse: z.boolean().optional(),
  modelProfileKey: z.string().max(128).nullable().optional(),
  providerKey: z.string().max(128).nullable().optional(),
});

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;

  const parsed = LaunchBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail(
      "VALIDATION_FAILED",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400,
    );
  }
  const body = parsed.data;

  try {
    const result = await admitExecution({
      agentKey: body.agentKey,
      agentCategory: body.agentCategory as AgentCategory,
      initiatedByUserId: auth.userId,
      initiatedByRole: auth.role,
      departmentId: auth.department_id ?? null,
      scopeFilter: body.scopeFilter ?? {},
      taskId: body.taskId ?? null,
      correlationId: body.correlationId ?? null,
      parentExecutionId: body.parentExecutionId ?? null,
      budget: body.budget,
      singleUse: body.singleUse ?? false,
      modelProfileKey: body.modelProfileKey ?? null,
      providerKey: body.providerKey ?? null,
    });

    return ok(
      {
        executionId: result.execution.id,
        agentKey: result.execution.agent_key,
        state: result.execution.observed_state,
        delegated: result.delegated,
        delegationDepth: result.delegationDepth,
        note: "Execution queued. The dispatcher worker will claim and drive it.",
      },
      201,
    );
  } catch (err) {
    if (err instanceof AdmissionDeniedError) {
      return fail(err.code, err.message, err.status);
    }
    log.error({ msg: "sysadmin.agent_executions.launch.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Execution launch failed.", 500);
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin", "admin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_agent_executions_launch", maxRequests: 20 },
});