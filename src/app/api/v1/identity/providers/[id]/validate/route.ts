import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { providerService } from "@/lib/identity/services";
import { ok, notFound } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.get(id);
  if (!p) return notFound("provider not found");
  const result = await providerService.validate(id);
  return ok(result);
}

export const POST = withIamMutation("diagnostics", handlePOST);
