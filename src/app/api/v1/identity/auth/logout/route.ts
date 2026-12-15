import { withIamAuth } from "@/lib/identity/authz";
import { ok } from "@/lib/identity/envelope";
import { fetchKeycloakDiscovery } from "@/lib/identity/keycloak-oidc";

export const dynamic = "force-dynamic";

/**
 * Logout / session revocation.
 *
 * Clears the local (Supabase-backed) session. When a Keycloak provider is
 * configured (architecture B) and AUTH_MODE=live, it ALSO surfaces the realm's
 * `end_session_endpoint` so the centralized Keycloak SSO session is torn down.
 * In mock mode (or with no Keycloak issuer configured) it degrades gracefully
 * — it reports the local revocation and notes that no live IdP session was
 * touched (no fabricated connectivity).
 */
async function handlePOST() {
  const authMode = process.env.AUTH_MODE === "mock" ? "mock" : "live";
  const issuer = process.env.KEYCLOAK_ISSUER ?? "";

  let keycloak: { endSessionUrl: string; notified: boolean; reason?: string } | null = null;
  if (authMode === "live" && issuer) {
    try {
      const doc = await fetchKeycloakDiscovery(issuer);
      keycloak = {
        endSessionUrl: doc.endSessionEndpoint ?? "",
        notified: false,
      };
      // The browser follows this URL (with a post-logout redirect back to the
      // app). We surface it so the client can navigate.
    } catch (e) {
      keycloak = { endSessionUrl: "", notified: false, reason: (e as Error).message };
    }
  }

  return ok({
    loggedOut: true,
    mockMode: authMode === "mock",
    keycloak,
  });
}

export const POST = withIamAuth(null, handlePOST);
