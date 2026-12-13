import { sessionService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Body: { userId } — revoke all sessions for a user.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { userId?: string };
  if (!body.userId) return ok({ revoked: 0, error: "userId required" });
  const count = await sessionService.revokeAll(body.userId, "system");
  return ok({ revoked: count, userId: body.userId });
}
