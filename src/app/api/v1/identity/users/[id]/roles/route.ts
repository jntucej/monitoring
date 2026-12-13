import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { userService, repos } from "@/lib/identity/services";
import { ok, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ roleId: z.string().min(1) });

/** List or assign a role to the user. */
async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repos.user.get(id);
  if (!user) return notFound("user not found");
  const roles = await repos.role.list();
  return ok({ role: user.role, allRoles: roles });
}

async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("roleId required", (e as { issues?: unknown }).issues);
  }
  const u = await userService.assignRole(id, body.roleId, actor.userId);
  if (!u) return notFound("user or role not found");
  return ok(u);
}

export const GET = withIamAuth("view_users", handleGET);
export const POST = withIamMutation("manage_users", handlePOST);
