import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock: removing a role reverts the user to a default institutional role.
async function handleDELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; roleId: string }> }, actor: IamActor) {
  const { id, roleId } = await params;
  const u = await userService.assignRole(id, "role-student", actor.userId);
  if (!u) return notFound("user or role not found");
  return ok({ removed: roleId, user: u });
}

export const DELETE = withIamMutation("manage_users", handleDELETE);
