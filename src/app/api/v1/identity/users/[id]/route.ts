import { NextRequest } from "next/server";
import { UpdateUserSchema } from "@/lib/identity/schemas";
import { userService } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await userService.get(id);
  if (!detail) return notFound("user not found");
  return ok(detail);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = UpdateUserSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid update payload", (e as { issues?: unknown }).issues);
  }
  const updated = await userService.update(id, body, "system");
  if (!updated) return notFound("user not found");
  return ok(updated);
}
