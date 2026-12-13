import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { UpdateUserSchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await userService.get(id);
  if (!detail) return notFound("user not found");
  return ok(detail);
}

async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  let body;
  try {
    body = UpdateUserSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid update payload", (e as { issues?: unknown }).issues);
  }
  const updated = await userService.update(id, body, actor.userId);
  if (!updated) return notFound("user not found");
  return ok(updated);
}

export const GET = withIamAuth("view_users", handleGET);
export const PATCH = withIamMutation("manage_users", handlePATCH);
