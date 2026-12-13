import { providerService } from "@/lib/identity/services";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

export async function GET() {
  const providers = await providerService.list();
  return ok(providers.map((p) => ({ ...p, secrets: "hidden" })));
}
