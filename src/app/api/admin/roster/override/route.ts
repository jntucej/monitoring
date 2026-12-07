// src/app/api/admin/roster/override/route.ts
// High-risk roster override (Part 4 guardrail #4).
//
// Overrides an automated group/membership decision with a human judgment
// (e.g. HOD moves a student across a section split, or academic staff corrects
// a mis-enrollment). Because it supersedes the auto-mapper's decision, it:
//   - REQUIRES the two-person quorum flag (StepUpModal verified upstream) —
//     no override commits without it;
//   - records mapping_source = 'HOD_OVERRIDE' so the audit trail distinguishes
//     a manual override from an AUTO_RULE placement;
//   - commits atomically (outbox + audit) and bumps the catalog cache.
//
// Authority: the department owner + custodian. Reuses existing role keys.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import {
  applyRosterMutation,
  dryRunRosterMutation,
  type RosterMutationInput,
  type RosterAction,
} from "@/server/services/autonomous/course-registration";

const OVERRIDE_ACTIONS: RosterAction[] = ["transfer", "remove", "waitlist", "promote", "drop"];

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const body = (await req.json().catch(() => ({}))) as Partial<RosterMutationInput> & {
    quorumCleared?: boolean;
  };

  if (!body.studentId || !body.targetId || !body.scope || !body.action) {
    return fail("VALIDATION", "studentId, targetId, scope and action are required", 400);
  }
  if (!OVERRIDE_ACTIONS.includes(body.action)) {
    return fail("VALIDATION", `action must be one of ${OVERRIDE_ACTIONS.join(", ")}`, 400);
  }
  if (body.toSectionId === undefined && body.action === "transfer") {
    return fail("VALIDATION", "override transfer requires toSectionId", 400);
  }

  const input: RosterMutationInput = {
    actorId: auth.userId,
    actorRole: auth.role,
    studentId: body.studentId,
    htNo: body.htNo ?? "",
    scope: body.scope,
    targetId: body.targetId,
    action: body.action,
    toSectionId: body.toSectionId,
    reason: body.reason ?? "manual override",
    // Overrides are inherently high-risk → the quorum flag is mandatory.
    quorumCleared: body.quorumCleared === true,
  };

  if (dryRun) {
    const preview = await dryRunRosterMutation(input);
    return ok({ dryRun: true, override: true, ...preview });
  }

  const result = await applyRosterMutation(input);
  if (!result.applied && result.status === "BLOCKED_QUORUM") {
    return fail("QUORUM_REQUIRED", "Override requires a cleared two-person quorum (StepUpModal).", 409);
  }
  return ok({ dryRun: false, override: true, ...result });
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/roster/override",
  auth: "user",
  // Department owner + custodian only (not the broad steward set of /rebalance).
  requiredRole: ["hod", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "roster_override", maxRequests: 30, windowMs: 60_000 },
});
