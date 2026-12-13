import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  const [permissions, allPermissions, users] = await Promise.all([
    repos.role.permissionsFor(id),
    repos.role.permissions(),
    repos.role.usersFor(id),
  ]);
  return ok({ role, permissions, allPermissions, users });
}

const PatchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  active: z.boolean().optional(),
});

async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = PatchSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid patch", (e as { issues?: unknown }).issues);
  }
  const role = await repos.role.update(id, body);
  if (!role) return notFound("role not found");
  return ok(role);
}

export const GET = withIamAuth("view_users", handleGET);
export const PATCH = withIamMutation("manage_roles", handlePATCH);
