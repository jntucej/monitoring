import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Mock: removing a role reverts the user to a default institutional role.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; roleId: string }> }) {
  const { id, roleId } = await params;
  const u = await userService.assignRole(id, "role-student", "system");
  if (!u) return notFound("user or role not found");
  return ok({ removed: roleId, user: u });
}
