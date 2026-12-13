import { withIamAuth } from "@/lib/identity/authz";
import { providerService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Available identity providers (mock list).
async function handleGET() {
  const providers = await providerService.list();
  // Never expose secrets — only public configuration fields.
  return ok(
    providers.map((p) => ({
      id: p.id,
      kind: p.kind,
      name: p.name,
      status: p.status,
      clientId: p.clientId,
      issuerUrl: p.issuerUrl,
      redirectUri: p.redirectUri,
      scopes: p.scopes,
      pkceMethod: p.pkceMethod,
      enabled: p.enabled,
      lastSyncAt: p.lastSyncAt,
    }))
  );
}

export const GET = withIamAuth("view_providers", handleGET);
