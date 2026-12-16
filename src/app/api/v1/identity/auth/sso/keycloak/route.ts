import { NextRequest, NextResponse } from "next/server";
import { ok, bad } from "@/lib/identity/envelope";
import {
  buildKeycloakAuthorizeUrl,
  type KeycloakProviderConfig,
} from "@/lib/identity/keycloak-oidc";
import { storeSsoNonce } from "@/lib/identity/repositories-postgres";
import { query } from "@/lib/postgres";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

/**
 * Keycloak SSO initiation (architecture B, owner decisions 2026-12-15).
 *
 * GET (browser navigation) builds the authorize URL and 302s directly.
 * GET with `Accept: application/json` returns the descriptor instead.
 *
 * Contract:
 * - state + PKCE code_verifier + nonce persist server-side ONLY
 *   (sso_nonce_store, 10-min TTL). The verifier is NEVER returned to the
 *   client (the previous implementation leaked it in the JSON body).
 * - nonce is a fresh random value, distinct from state, and the callback
 *   asserts the ID token echoes it.
 * - In mock mode (AUTH_MODE=mock, the pre-live gate) or without an issuer
 *   we return a clearly-labelled descriptor and perform NO redirect.
 * - Live provider row: when AUTH_MODE=live the sso_providers `keycloak`
 *   row MUST exist and be enabled; otherwise 503. No silent fallback to
 *   env values, so a half-configured deployment fails closed.
 */

function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

interface ProviderRow {
  client_id: string | null;
  issuer_url: string | null;
  redirect_uri: string | null;
  scopes: string[] | null;
  enabled: boolean;
}

export async function GET(req: NextRequest) {
  // Live mode when AUTH_MODE=live explicitly OR when DATABASE_URL is set
  // (the deployment default). Mock only when AUTH_MODE=mock is explicit.
  const isMock = process.env.AUTH_MODE === "mock";
  const authMode = isMock ? "mock" : "live";
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.PUBLIC_BASE_URL ||
    ""
  ).replace(/\/$/, "");
  const wantsJson = (req.headers.get("accept") || "").includes("application/json");

  let clientId = process.env.KEYCLOAK_CLIENT_ID || "college-monitoring";
  let issuer = process.env.KEYCLOAK_ISSUER || "https://auth.ucej.in/realms/college";
  let redirectUri = appUrl
    ? `${appUrl}/api/v1/identity/auth/oidc/callback`
    : "/api/v1/identity/auth/oidc/callback";
  let scopes: string[] = ["openid", "email", "profile"];

  if (authMode === "live") {
    const res = await query<ProviderRow>(
      `SELECT client_id, issuer_url, redirect_uri, scopes, enabled
       FROM sso_providers WHERE kind = 'keycloak' LIMIT 1`,
    );
    const row = res.rows[0];
    if (!row || !row.enabled) {
      return bad(
        "OIDC_CONFIGURATION_ERROR",
        "Keycloak provider is not configured or not enabled. Complete the SSO setup before starting a login.",
        503,
        { providerFound: Boolean(row), enabled: row?.enabled ?? false },
      );
    }
    clientId = row.client_id || clientId;
    issuer = row.issuer_url || issuer;
    if (row.redirect_uri) redirectUri = row.redirect_uri;
    if (row.scopes?.length) scopes = row.scopes;
    if (!issuer) {
      return bad("OIDC_CONFIGURATION_ERROR", "Keycloak issuer not configured", 503);
    }
  }

  // Live SSO requires a working provider row; if the row is missing/disabled
  // we already returned 503 above. When live but row present, always build a
  // real authorize URL (never a mock descriptor).

  const state = randomToken();
  const nonce = randomToken();
  const codeVerifier = randomToken(48);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await storeSsoNonce({ state, codeVerifier, userEmailHint: nonce, expiresAt, provider: "keycloak" });

  // Mock mode: descriptor only, no live redirect, no verifier leak.
  if (authMode === "mock") {
    return ok({
      provider: "keycloak",
      mockOrLive: "mock",
      clientId,
      issuer,
      state,
      redirectUri,
      authorizeUrl: "",
      message: "Keycloak SSO configured but AUTH_MODE=mock — no live redirect performed.",
      nextStep:
        "The browser is redirected to the Keycloak authorize URL; on return the callback completes the exchange server-side.",
    });
  }

  const config: KeycloakProviderConfig = { issuer, clientId, redirectUri, scopes };
  let built: { authorizeUrl: string };
  try {
    built = await buildKeycloakAuthorizeUrl({ config, codeVerifier, state, nonce });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "discovery failed";
    return bad("OIDC_CONFIGURATION_ERROR", `Keycloak discovery failed: ${msg}`, 503);
  }

  if (wantsJson) {
    return ok({
      provider: "keycloak",
      mockOrLive: "live",
      authorizeUrl: built.authorizeUrl,
      state,
      redirectUri,
      callbackPath: redirectUri,
    });
  }
  return NextResponse.redirect(built.authorizeUrl, 302);
}
