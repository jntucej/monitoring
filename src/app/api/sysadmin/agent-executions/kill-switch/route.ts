// src/app/api/sysadmin/agent-executions/kill-switch/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET  /api/sysadmin/agent-executions/kill-switch?scope=global|agent&agent=<k>
//        — current kill-switch status + honest termination report.
// POST /api/sysadmin/agent-executions/kill-switch  { scope, agent?, engaged, reason }
//        — engage/disengage the switch. Engaging signals cancellation to active
//          executions (desired state); it does NOT claim they have stopped.
//
// Gated sysadmin-only with step-up (a kill switch is the most dangerous
// operation in the control plane). CSRF enforced by withMutationGuard.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  getKillSwitchStatus,
  setKillSwitch,
  getTerminationReport,
  KillSwitchError,
} from "@/lib/agent/execution/kill-switch";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const KillSwitchBody = z.object({
  scope: z.enum(["global", "agent"]),
  agent: z.string().max(128).optional(),
  engaged: z.boolean(),
  reason: z.string().min(3).max(500),
});

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const url = new URL(req.url);
  const scope = (url.searchParams.get("scope") ?? "global") as "global" | "agent";
  const agentKey = url.searchParams.get("agent") ?? undefined;
  if (scope !== "global" && scope !== "agent") {
    return fail("BAD_REQUEST", "scope must be 'global' or 'agent'.", 400);
  }
  try {
    const [status, report] = await Promise.all([
      getKillSwitchStatus(scope, agentKey),
      getTerminationReport(scope, agentKey),
    ]);
    return ok({ status, report });
  } catch (err) {
    if (err instanceof KillSwitchError) return fail("BAD_REQUEST", err.message, 400);
    log.error({ msg: "sysadmin.agent_executions.kill_switch.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to read kill-switch status.", 500);
  }
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const parsed = KillSwitchBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail(
      "VALIDATION_FAILED",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400,
    );
  }
  const body = parsed.data;
  if (body.scope === "agent" && !body.agent) {
    return fail("BAD_REQUEST", "agent is required when scope=agent.", 400);
  }

  try {
    const result = await setKillSwitch(
      body.scope,
      body.engaged,
      body.agent,
      { userId: auth.userId, role: auth.role },
      body.reason,
    );

    await addAudit({
      action: body.engaged ? "sysadmin.agent_execution.kill_switch.engage" : "sysadmin.agent_execution.kill_switch.disengage",
      userId: auth.userId,
      role: auth.role,
      details: {
        scope: body.scope,
        agent: body.agent ?? null,
        engaged: body.engaged,
        reason: body.reason,
        cancellationRequested: result.cancellationRequested,
      },
    });

    return ok({
      status: result.status,
      cancellationRequested: result.cancellationRequested,
      note: body.engaged
        ? `Kill switch engaged. ${result.cancellationRequested} active execution(s) signalled for cancellation. Termination is confirmed only when the execution plane reports it — see the termination report.`
        : "Kill switch disengaged.",
    });
  } catch (err) {
    if (err instanceof KillSwitchError) return fail("BAD_REQUEST", err.message, 400);
    log.error({ msg: "sysadmin.agent_executions.kill_switch.set.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to operate the kill switch.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_agent_executions_kill_switch", maxRequests: 10 },
});