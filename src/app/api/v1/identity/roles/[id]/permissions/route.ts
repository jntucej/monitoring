import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  const perms = await repos.role.permissions();
  return ok(perms);
}

const BodySchema = z.object({ permissionId: z.string().min(1) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const role = await repos.role.get(id);
  if (!role) return notFound("role not found");
  let body;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    return validationError("permissionId required", (e as { issues?: unknown }).issues);
  }
  role.permissionCount += 1;
  return ok({ added: body.permissionId, role });
}
