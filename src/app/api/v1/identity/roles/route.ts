import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/lib/identity/services";
import { ok, created, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET() {
  const roles = await repos.role.list();
  return ok(roles);
}

const CreateSchema = z.object({
  name: z.string().min(1).max(80),
  roleKey: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/, "roleKey must be lowercase letters, digits, - or _"),
  description: z.string().max(240).optional(),
});

async function handlePOST(req: NextRequest) {
  let body;
  try {
    body = CreateSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid role payload", (e as { issues?: unknown }).issues);
  }
  const existing = await repos.role.list();
  if (existing.some((r) => r.roleKey === body.roleKey)) {
    return validationError("roleKey already exists", [{ path: ["roleKey"], message: "duplicate roleKey" }]);
  }
  const role = await repos.role.create({
    id: `role-${body.roleKey}`,
    name: body.name,
    roleKey: body.roleKey,
    description: body.description ?? "",
    permissionCount: 0,
    assignedUserCount: 0,
    active: true,
  });
  return created(role);
}

export const GET = withIamAuth("view_users", handleGET);
export const POST = withIamMutation("manage_roles", handlePOST);
