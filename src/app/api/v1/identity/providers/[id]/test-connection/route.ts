import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { providerService } from "@/lib/identity/services";
import { ok, notFound, bad } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handlePOST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await providerService.get(id);
  if (!p) return notFound("provider not found");
  // Mock: google (simulated) "connects"; keycloak (unavailable) fails.
  if (p.status === "unavailable") {
    return bad("SERVICE_UNAVAILABLE", "Provider endpoint unreachable in mock mode", 503);
  }
  return ok({ connected: true, provider: p.kind, latencyMs: 42 });
}

export const POST = withIamMutation("diagnostics", handlePOST);
