import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { sessionService, repos } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sessions = await sessionService.listByUser(id);
  const session = sessions.find((s) => s.id === id);
  if (!session) return notFound("session not found");
  return ok(session);
}

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  const s = await sessionService.revoke(id, actor.userId);
  if (!s) return notFound("session not found");
  return ok(s);
}

export const GET = withIamAuth("view_sessions", handleGET);
export const POST = withIamMutation("revoke_sessions", handlePOST);
