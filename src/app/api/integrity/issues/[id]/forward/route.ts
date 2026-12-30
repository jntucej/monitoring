// POST /api/integrity/issues/[id]/forward — Forward with Full Context.
//
// Reassigns an open issue to another role/scope carrying the context
// (comment + history stay in integrity_issue_events), and pings the new
// owner role. Used when the wired field belongs to another authority or the
// current owner is on leave / out of scope (spec §3 step 4).
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { getIssue, assertCanModifyIssue, forwardIssue } from "@/lib/integrity/wire";
import { publishNotification } from "@/lib/notifications/bus";
import type { AuthContext } from "@/lib/authContext";

interface ForwardBody {
  to?: { role?: string; scope?: string | null; comment?: string };
}

async function implPost(req: NextRequest, auth: AuthContext) {
  const id = decodeURIComponent(req.nextUrl.pathname.split("/").filter(Boolean)[3] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("VALIDATION_ERROR", "Invalid issue id", 400);

  const issue = await getIssue(id);
  if (!issue) return fail("NOT_FOUND", `No integrity issue '${id}'`, 404);

  try {
    await assertCanModifyIssue(issue, auth);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail(msg.startsWith("FORBIDDEN") ? "FORBIDDEN" : "FORWARD_ERROR", msg, 403);
  }

  const body = (await req.json().catch(() => null)) as ForwardBody | null;
  const to = body?.to;
  if (!to?.role || !to?.comment) {
    return fail("VALIDATION_ERROR", "body.to = { role, comment (required, context), scope? } expected", 400);
  }

  try {
    const result = await forwardIssue(issue, { role: to.role, scope: to.scope ?? null, comment: to.comment }, auth);

    // Ping the new owner role (transition-based: one notification per forward).
    await publishNotification({
      eventType: "integrity_issue",
      scope: `role:${result.ownerRole}`,
      payload: {
        rule: issue.rule,
        entity: issue.entity_type,
        entity_id: issue.entity_id,
        severity: issue.severity,
        owner_role: result.ownerRole,
        state: "FORWARDED",
      },
      priority: issue.severity === "critical" ? "urgent" : issue.severity === "high" ? "high" : "normal",
      actorRole: auth.role,
    }).catch(() => null);

    return ok({
      issue_id: issue.id,
      forwarded_to: result,
      from: { role: issue.owner_role, scope: issue.owner_scope },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail(msg.startsWith("VALIDATION") ? "VALIDATION_ERROR" : msg.startsWith("VALUE_NOT_FOUND") ? "VALUE_NOT_FOUND" : "FORWARD_ERROR", msg, msg.startsWith("VALUE_NOT_FOUND") ? 422 : 400);
  }
}

export const POST = withApiChain(
  (req, ctx) => implPost(req, ctx.auth),
  {
    route: "/api/integrity/issues/[id]/forward",
    auth: "user",
    requiredRole: ["student", "faculty", "hod", "dean", "principal", "admin", "sysadmin", "hostel_manager", "deputy_warden"],
    rateLimit: { keyPrefix: "integrity-forward", maxRequests: 30, windowMs: 60_000 },
  },
);
