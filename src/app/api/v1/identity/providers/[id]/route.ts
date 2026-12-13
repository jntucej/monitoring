import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { ProviderConfigSchema } from "@/lib/identity/schemas";
import { providerService } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.get(id);
  if (!p) return notFound("provider not found");
  return ok({ ...p, secrets: "hidden" });
}

async function handlePATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }, actor: IamActor) {
  const { id } = await params;
  let body;
  try {
    body = ProviderConfigSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid provider config", (e as { issues?: unknown }).issues);
  }
  const p = await providerService.update(id, body, actor.userId);
  if (!p) return notFound("provider not found");
  return ok({ ...p, secrets: "hidden" });
}

export const GET = withIamAuth("view_providers", handleGET);
export const PATCH = withIamMutation("manage_sso", handlePATCH);
