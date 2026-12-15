import { NextRequest } from "next/server";
import { ok, bad } from "@/lib/identity/envelope";
import { providerService } from "@/lib/identity/services";
import {
  buildKeycloakAuthorizeUrl,
  fetchKeycloakDiscovery,
  type KeycloakProviderConfig,
} from "@/lib/identity/keycloak-oidc";
import { storeSsoNonce, consumeSsoNonce } from "@/lib/identity/repositories-postgres";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

/**
 * Keycloak SSO initiation (architecture B).
 *
 * The app authenticates against Keycloak (realm "college", client
 * "college-monitoring") — Google is an *upstream* IdP inside Keycloak and the
 * app never talks to Google directly. This route builds the Keycloak authorize
 * URL (PKCE S256) and persists state + code_verifier in `sso_nonce_store` so
 * the callback can re-validate. No provider row is required for the URL to be
 * buildable in mock mode; in live mode it reads the real `keycloak` provider
 * config.
 */

function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export async function GET(_req: NextRequest) {
  const providers = await providerService.list();
  const kc = providers.find((p) => p.kind === "keycloak");

  const authMode = process.env.AUTH_MODE === "mock" ? "mock" : "live";
  const issuer =
    kc?.issuerUrl ?? process.env.KEYCLOAK_ISSUER ?? "";
  const clientId =
    kc?.clientId ?? process.env.KEYCLOAK_CLIENT_ID ?? "college-monitoring";

  // The redirect (callback B) is the app's own OIDC callback, absolute.
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const redirectUri = kc?.redirectUri && kc.redirectUri.startsWith("http")
    ? kc.redirectUri
    : `${appUrl}/api/v1/identity/auth/oidc/callback`;

  const state = randomToken();
  const codeVerifier = randomToken(48);
  // 10-minute TTL for the PKCE exchange.
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Persist the nonce so the callback can verify + consume it (replay-safe).
  await storeSsoNonce({ state, codeVerifier, userEmailHint: null, expiresAt });

  // In mock mode we do not fetch a live discovery doc (no fabricated
  // connectivity) — we return a clearly-labelled descriptor. In live mode we
  // build the real authorize URL from the realm's discovery document.
  if (authMode === "mock" || !issuer) {
    return ok({
      provider: "keycloak",
      mockOrLive: "mock",
      clientId,
      issuer: issuer || "(KEYCLOAK_ISSUER not set)",
      state,
      codeVerifier,
      redirectUri,
      authorizeUrl: "",
      message:
        issuer
          ? "Keycloak SSO configured but AUTH_MODE=mock — no live redirect performed."
          : "Keycloak issuer not set. Configure KEYCLOAK_ISSUER (realm 'college') before starting a live login.",
      nextStep: "The browser is redirected to the Keycloak authorize URL; on return, POST /api/v1/identity/auth/oidc/callback with { code, state }.",
    });
  }

  const config: KeycloakProviderConfig = {
    issuer,
    clientId,
    redirectUri,
    scopes: kc?.scopes?.length ? kc.scopes : ["openid", "email", "profile"],
  };
  const built = await buildKeycloakAuthorizeUrl({ config, codeVerifier, state });
  return ok({
    provider: "keycloak",
    mockOrLive: "live",
    authorizeUrl: built.authorizeUrl,
    state: built.state,
    codeVerifier: built.codeVerifier,
    redirectUri,
    callbackPath: redirectUri,
    nextStep: `GET ${built.authorizeUrl} → return to ${redirectUri}`,
  });
}

// Re-export the discovery helper so a diagnostics endpoint can surface the
// realm's endpoints without duplicating the fetch.
export { fetchKeycloakDiscovery };
export { consumeSsoNonce };
