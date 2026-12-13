import { NextRequest } from "next/server";
import { ProviderConfigSchema } from "@/lib/identity/schemas";
import { providerService } from "@/lib/identity/services";
import { ok, notFound, validationError } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.get(id);
  if (!p) return notFound("provider not found");
  return ok({ ...p, secrets: "hidden" });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body;
  try {
    body = ProviderConfigSchema.parse(await req.json());
  } catch (e) {
    return validationError("invalid provider config", (e as { issues?: unknown }).issues);
  }
  const p = await providerService.update(id, body, "system");
  if (!p) return notFound("provider not found");
  return ok({ ...p, secrets: "hidden" });
}
