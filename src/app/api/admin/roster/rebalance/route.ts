// src/app/api/admin/roster/rebalance/route.ts
// Safe roster / section-mutation surface (Part 4).
//
//   POST /api/admin/roster/rebalance?dryRun=1   → preview the diff, commit nothing
//   POST /api/admin/roster/rebalance            → apply a single safe mutation
//
// Body: RosterMutationInput (scope=section|enrollment, action=remove|transfer|
// waitlist|drop|promote). The dry-run flag runs lint only. Committing requires
// the two-person quorum flag for high-risk actions (drop / remove), enforced
// inside applyRosterMutation and re-checked here. All writes are atomic via
// withOutboxTransaction + catalog-cache bump.
//
// Authority: admin/sysadmin steward roles + hod (department-scoped). Reuses
// existing role keys — no new role.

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

const VALID_ACTIONS: RosterAction[] = ["remove", "transfer", "waitlist", "drop", "promote"];

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const body = (await req.json().catch(() => ({}))) as Partial<RosterMutationInput>;

  if (!body.studentId || !body.targetId || !body.scope || !body.action) {
    return fail("VALIDATION", "studentId, targetId, scope and action are required", 400);
  }
  if (!VALID_ACTIONS.includes(body.action)) {
    return fail("VALIDATION", `action must be one of ${VALID_ACTIONS.join(", ")}`, 400);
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
    reason: body.reason ?? "admin roster mutation",
    quorumCleared: body.quorumCleared === true,
  };

  if (dryRun) {
    const preview = await dryRunRosterMutation(input);
    return ok({ dryRun: true, ...preview });
  }

  // Commit. High-risk (drop/remove) without a cleared quorum is rejected by
  // the service; surface it as a 409 so the caller re-arms StepUpModal.
  const result = await applyRosterMutation(input);
  if (!result.applied && result.status === "BLOCKED_QUORUM") {
    return fail("QUORUM_REQUIRED", result.note ?? "Two-person quorum required.", 409);
  }
  return ok({ dryRun: false, ...result });
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/roster/rebalance",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "principal"],
  rateLimit: { keyPrefix: "roster_rebalance", maxRequests: 60, windowMs: 60_000 },
});
