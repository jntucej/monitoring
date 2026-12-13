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
  const perms = await repos.role.permissionsFor(id);
  return ok(perms);
}

const BodySchema = z.object({ permissionId: z.string().min(1) });

/** Grant a permission to the role. */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("permissionId required", (e as { issues?: unknown }).issues);
  }
  const perms = await repos.role.addPermission(id, body.permissionId);
  if (!perms) return notFound("permission not found");
  return ok({ role: await repos.role.get(id), permissions: perms });
}

/** Revoke a permission from the role. */
async function handleDELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("permissionId required", (e as { issues?: unknown }).issues);
  }
  const perms = await repos.role.removePermission(id, body.permissionId);
  if (!perms) return notFound("role not found");
  return ok({ role: await repos.role.get(id), permissions: perms });
}

/** Replace the full permission set for the role (matrix save). */
async function handlePUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  let body;
  try {
    body = z.object({ permissionIds: z.array(z.string()) }).parse(await req.json());
  } catch (e) {
    return validationError("permissionIds required", (e as { issues?: unknown }).issues);
  }
  const perms = await repos.role.setPermissions(id, body.permissionIds);
  return ok({ role: await repos.role.get(id), permissions: perms });
}

export const GET = withIamAuth("view_users", handleGET);
export const POST = withIamMutation("manage_permissions", handlePOST);
export const DELETE = withIamMutation("manage_permissions", handleDELETE);
export const PUT = withIamMutation("manage_permissions", handlePUT);
