import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor, IamRouteContext } from "@/lib/identity/authz";
import { sessionService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Body: { userId } — revoke all sessions for a user.
async function handlePOST(req: Request, _ctx: IamRouteContext<Record<string, never>>, actor: IamActor) {
  const body = (await req.json().catch(() => ({}))) as { userId?: string };
  if (!body.userId) return ok({ revoked: 0, error: "userId required" });
  const count = await sessionService.revokeAll(body.userId, actor.userId);
  return ok({ revoked: count, userId: body.userId });
}

export const POST = withIamMutation("revoke_sessions", handlePOST);
