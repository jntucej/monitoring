import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/lib/identity/services";
import { ok, created, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  const roles = await repos.role.list();
  return ok(roles);
}

const CreateSchema = z.object({
  name: z.string().min(1),
  roleKey: z.string().min(1),
  description: z.string().optional(),
});

export async function POST(req: NextRequest) {
  let body;
  try {
    body = CreateSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid role payload", (e as { issues?: unknown }).issues);
  }
  const role = {
    id: `role-${Date.now().toString(36)}`,
    name: body.name,
    roleKey: body.roleKey,
    description: body.description ?? "",
    permissionCount: 0,
    assignedUserCount: 0,
    active: true,
  };
  return created(role);
}
