import { NextRequest } from "next/server";
import { ok } from "@/lib/identity/envelope";

export const dynamic = "force-dynamic";

// Reserved for future OIDC callback. In mock mode, this is a stub.
export async function GET(_req: NextRequest) {
  return ok({
    status: "reserved",
    message: "OIDC callback not implemented in mock mode. Real Keycloak/Google flow lands with AUTH_MODE=keycloak.",
  });
}
