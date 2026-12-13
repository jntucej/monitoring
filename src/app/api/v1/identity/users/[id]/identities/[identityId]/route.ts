import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleDELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; identityId: string }> }, actor: IamActor) {
  const { id, identityId } = await params;
  const identity = await userService.unlinkIdentity(identityId, actor.userId);
  if (!identity) return notFound("identity not found");
  return ok(identity);
}

export const DELETE = withIamMutation("manage_users", handleDELETE);
