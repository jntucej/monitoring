import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  const u = await userService.deactivate(id, actor.userId);
  if (!u) return notFound("user not found");
  return ok(u);
}

export const POST = withIamMutation("manage_users", handlePOST);
