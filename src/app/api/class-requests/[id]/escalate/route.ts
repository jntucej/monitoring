// src/app/api/class-requests/[id]/escalate/route.ts
// POST — an active class coordinator escalates a COLLECTIVE (rep-raised) request
// to the next rung on the academics ladder.
//
// Deliberate boundary (see canModifyAcademicRecords in lib/class-coordinator.ts):
// a coordinator may ESCALATE (route upward) but must NOT resolve or close another
// student's individual request. Only requests with raised_by_rep = TRUE (raised
// on behalf of the class) are eligible; individual student requests return 403.
// class_level_issues are surfaced read-only in the CR view because their status
// CHECK constraint has no 'escalated' state — escalation of an aggregate happens
// through the collective requests that feed it.

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { escalateClassRequest } from "@/lib/class-requests";
import { canReadClassRequests } from "@/lib/class-coordinator";
import { nextActor } from "@/lib/escalation-ladder";

function getRequestId(req: NextRequest): string {
  // /api/class-requests/<id>/escalate → segment index 2
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[2] ?? "");
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const id = getRequestId(req);
  if (!id) return fail("MISSING_PARAM", "Request id required", 400);
  const body = await req.json().catch(() => null);
  const reason = body?.reason ? String(body.reason).slice(0, 500) : "Escalated by class representative";

  const { rows } = await query<{
    class_id: string;
    student_id: string;
    raised_by_rep: boolean;
    status: string;
    assigned_role: string | null;
  }>(
    `SELECT class_id, student_id, raised_by_rep, status, assigned_role
       FROM public.class_requests WHERE id = $1::uuid`,
    [id],
  );
  if (rows.length === 0) return fail("NOT_FOUND", "Request not found", 404);
  const row = rows[0];

  // Caller must be an active coordinator of the request's class.
  if (!(await canReadClassRequests(auth.userId, row.class_id))) {
    return fail("FORBIDDEN", "Not an active coordinator of this class", 403);
  }
  // Collective (rep-raised) requests are in scope for any active rep of the
  // class; a coordinator may also escalate their OWN request. Explicitly
  // forbidden: another student's individual request — communication is not
  // authority (see canModifyAcademicRecords).
  const isOwn = row.student_id === auth.userId;
  if (!row.raised_by_rep && !isOwn) {
    return fail(
      "FORBIDDEN",
      "Only collective (rep-raised) requests or your own request can be escalated by a coordinator",
      403,
    );
  }
  if (["resolved", "closed", "rejected"].includes(row.status)) {
    return fail("CONFLICT", "Request is already closed", 409);
  }

  // Next rung above the assigned owner on the academics ladder, else HOD.
  const blocked = {
    allowed: false,
    reason: "tier_too_low",
    message: "Coordinator escalation routes past the current owner.",
  } as const;
  const inAcademicsLadder = [
    "faculty",
    "hod",
    "vice_principal",
    "principal",
  ].includes(row.assigned_role ?? "");
  const next = inAcademicsLadder
    ? nextActor(row.assigned_role ?? "hod", "academics", blocked)
    : null;
  const targetRole = next?.targetRole ?? "hod";

  try {
    const result = await escalateClassRequest(id, auth.userId, reason, targetRole);
    return ok(result);
  } catch (e) {
    return fail("DOMAIN_ERROR", e instanceof Error ? e.message : "Failed to escalate", 400);
  }
}

export const POST = withMutationGuard(implPost, {});