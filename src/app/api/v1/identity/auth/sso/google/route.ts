import { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { ok, bad } from "@/lib/identity/envelope";
import { providerService } from "@/lib/identity/services";
import { storeSsoNonce } from "@/lib/identity/repositories-postgres";

export const dynamic = "force-dynamic";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/**
 * SSO initiation endpoint — the public (pre-auth) entry point that starts a
 * Google OAuth 2.0 Authorization Code + PKCE flow on behalf of the caller.
 *
 * Design notes (ADR-007 invariants):
 *  - No public registration. The returned Google consent URL only authorizes
 *    the caller; account creation / identity linking happens later at
 *    /api/v1/identity/auth/identity/match after the token exchange, and only
 *    against a pre-provisioned institutional account.
 *  - State is a short-lived random token the callback will re-validate,
 *    preventing CSRF against the OAuth callback.
 *  - The Google Client ID / Secret live in the provider record (server-side,
 *    never returned to the client). This route only emits the authorize URL.
 *
 * In AUTH_MODE=mock (or when no Google provider is configured/enabled), this
 * returns a clearly-labelled `mockOrLive: "mock"` descriptor so the UI can
 * render the real flow shape without any fabricated connectivity.
 */

/** Generate a URL-safe random token (PKCE code_verifier / state / nonce).
 *  RFC 7636 requires 43–128 chars; base64url of 48 random bytes = 64 chars. */
function randomToken(bytes = 48): string {
  return randomBytes(bytes).toString("base64url");
}

export async function GET(req: NextRequest) {
  const providers = await providerService.list();
  const google = providers.find((p) => p.kind === "google");

  // No Google provider configured → surface it honestly, never invent one.
  if (!google || !google.enabled) {
    return bad(
      "OIDC_CONFIGURATION_ERROR",
      "Google SSO provider is not configured or enabled. Complete the SSO setup wizard before starting a login.",
      503,
      { providerFound: Boolean(google), enabled: google?.enabled ?? false },
    );
  }

  const clientId = google.clientId;
  if (!clientId || clientId.includes("placeholder")) {
    return bad(
      "OIDC_CONFIGURATION_ERROR",
      "Google Client ID is not set (placeholder). Enter the real OAuth Client ID in the SSO configuration before starting a login.",
      503,
      { hasRealClientId: false },
    );
  }

  const scopes = google.scopes?.length ? google.scopes.join(" ") : "openid email profile";
  const redirectUri = google.redirectUri || "/api/v1/identity/auth/oidc/callback";

  // The full redirect must be an absolute, public URL registered in Google.
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "";
  const absoluteRedirect = redirectUri.startsWith("http")
    ? redirectUri
    : appUrl
      ? `${appUrl.replace(/\/$/, "")}${redirectUri}`
      : redirectUri;

  const pkceMethod = google.pkceMethod ?? "S256";
  const codeVerifier = randomToken();
  const state = randomToken();
  // OIDC nonce: persisted server-side, echoed back in the ID token so a
  // captured token from another flow cannot be replayed at the callback.
  const nonce = randomToken(16);
  // S256 code challenge (RFC 7636): base64url(sha256(code_verifier)).
  // The challenge goes in the authorize URL; the verifier stays server-side
  // (sso_nonce_store) and is consumed at the OIDC callback for the token
  // exchange. Never put code_verifier in the URL — Google rejects
  // invalid_request ("Parameter not allowed: code_verifier").
  const { createHash } = await import("node:crypto");
  const codeChallenge =
    pkceMethod === "S256"
      ? createHash("sha256")
          .update(codeVerifier)
          .digest("base64")
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "")
      : codeVerifier;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: absoluteRedirect,
    response_type: "code",
    scope: scopes,
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: pkceMethod === "S256" ? "S256" : "plain",
    prompt: "select_account",
    access_type: "online",
  });

  const authorizeUrl = `${GOOGLE_AUTH_URL}?${params.toString()}`;

  // Persist the PKCE verifier + nonce under the state so the OIDC callback
  // can complete the code->token exchange and assert the nonce echo
  // (single-use; 10-minute TTL). The nonce is stored in userEmailHint —
  // the same slot Keycloak uses — so the callback's existing assertion
  // path works for both providers.
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await storeSsoNonce({ state, codeVerifier, userEmailHint: nonce, expiresAt, provider: "google" });

  // The verifier stays server-side in sso_nonce_store — never returned to
  // the client (mirrors the Keycloak initiate route contract).
  return ok({
    provider: "google",
    mockOrLive: process.env.AUTH_MODE === "mock" ? "mock" : "live",
    authorizeUrl,
    state,
    pkceMethod,
    redirectUri: absoluteRedirect,
    scopes: scopes.split(" "),
    callbackPath: redirectUri,
    // The exchange (code → tokens) happens server-side at the OIDC callback;
    // that route verifies the ID token, matches the pre-provisioned account,
    // and links the external subject. Never auto-link on email alone.
    nextStep: "POST /api/v1/identity/auth/oidc/callback with { code, state }",
  });
}
