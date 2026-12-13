import { withIamAuth } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { repos } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

/**
 * List audit events (append-only, newest first).
 *
 * Query:
 *   ?type=login_failure   filter by event type
 *   ?target=<userId>      filter by target id (per-user history)
 *   ?actor=<userId>       filter by actor id
 */
async function handleGET(req: NextRequest) {
  const qs = req.nextUrl.searchParams;
  const type = qs.get("type") ?? undefined;
  const target = qs.get("target");
  const actor = qs.get("actor");

  let events = await repos.audit.list(type as never);
  if (target) events = events.filter((e) => e.targetId === target);
  if (actor) events = events.filter((e) => e.actorId === actor);

  return ok(events);
}

export const GET = withIamAuth("view_audit", handleGET);
