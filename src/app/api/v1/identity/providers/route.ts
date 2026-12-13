import { withIamAuth } from "@/lib/identity/authz";
import { providerService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

async function handleGET() {
  const providers = await providerService.list();
  return ok(providers.map((p) => ({ ...p, secrets: "hidden" })));
}

export const GET = withIamAuth("view_providers", handleGET);
