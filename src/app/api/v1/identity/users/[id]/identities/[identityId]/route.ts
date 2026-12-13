import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; identityId: string }> }) {
  const { id, identityId } = await params;
  const identity = await userService.unlinkIdentity(identityId, "system");
  if (!identity) return notFound("identity not found");
  return ok(identity);
}
