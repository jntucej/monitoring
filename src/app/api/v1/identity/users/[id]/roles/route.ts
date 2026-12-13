import { NextRequest } from "next/server";
import { z } from "zod";
import { userService, repos } from "@/lib/identity/services";
import { ok, validationError, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

const BodySchema = z.object({ roleId: z.string().min(1) });

/** List or assign a role to the user. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repos.user.get(id);
  if (!user) return notFound("user not found");
  const roles = await repos.role.list();
  return ok({ role: user.role, allRoles: roles });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("roleId required", (e as { issues?: unknown }).issues);
  }
  const u = await userService.assignRole(id, body.roleId, "system");
  if (!u) return notFound("user or role not found");
  return ok(u);
}
