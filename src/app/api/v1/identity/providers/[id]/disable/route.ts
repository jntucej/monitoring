import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { providerService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  const p = await providerService.update(id, { enabled: false }, actor.userId);
  if (!p) return notFound("provider not found");
  return ok(p);
}

export const POST = withIamMutation("manage_sso", handlePOST);
