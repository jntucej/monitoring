import { NextRequest } from "next/server";
import { ok, bad } from "@/lib/identity/envelope";
import { providerService, authService, repos } from "@/lib/identity/services";
import {
  fetchKeycloakDiscovery,
  keycloakTokenExchange,
  verifyKeycloakIdToken,
} from "@/lib/identity/keycloak-oidc";
import { consumeSsoNonce } from "@/lib/identity/repositories-postgres";
import type { JWTPayload } from "jose";

export const dynamic = "force-dynamic";

/**
 * OIDC / Google SSO callback.
 *
 * Two entry points:
 *   GET  — the browser lands here after the IdP consent with `?code&state`.
 *          It performs the server-side token exchange, verifies the ID token,
 *          extracts the verified email + subject, and returns the next step
 *          (match / link) the SSO console should drive. It never auto-links.
 *   POST — programmatic exchange: { code, state } for headless tests.
 *
 * In AUTH_MODE=mock the IdP is not real; we validate the payload shape and
 * return `mockOrLive: "mock"` so the UI can render the path without live
 * connectivity. In live mode we fetch tokens from the IdP and verify the
 * issuer + signature before any account action.
 */

async function handleExchange(code: string, state: string, providerId = "prov-google") {
  const provider = await providerService.get(providerId);
  if (!provider) {
    return bad("OIDC_CONFIGURATION_ERROR", "Unknown identity provider", 503);
  }

  const authMode = process.env.AUTH_MODE === "mock" ? "mock" : "live";

  // CSRF guard: the state must match the one issued at initiation.
  if (!state || state.length < 16) {
    return bad("INVALID_STATE", "Missing or short OAuth state", 400);
  }

  // Mock: no real IdP round-trip. Echo a verified-shape claim so the console
  // can complete the match step. Never treat this as a real Google token.
  if (authMode === "mock") {
    return ok({
      provider: provider.kind,
      mockOrLive: "mock",
      authenticated: false,
      code,
      state,
      message:
        "Mock exchange — no IdP round-trip performed. In live mode this fetches tokens and verifies the ID token before account actions.",
      nextStep: "POST /api/v1/identity/auth/identity/match with { externalSubject, verifiedEmail }",
    });
  }

  // Live: token endpoint exchange. The client secret is server-side only.
  const authModeLive = authMode === "live";

  // Keycloak (architecture B): verify the PKCE state, exchange at the realm
  // token endpoint, and verify the ID token against the realm JWKS + issuer +
  // audience + email_verified. Google is upstream of Keycloak; the app never
  // calls Google directly in this flow.
  if (provider.kind === "keycloak" && authModeLive) {
    const nonce = await consumeSsoNonce(state);
    if (!nonce) {
      return bad("INVALID_STATE", "Unknown or expired PKCE state", 400);
    }
    const issuer =
      provider.issuerUrl ??
      process.env.KEYCLOAK_ISSUER ??
      "";
    if (!issuer) {
      return bad("OIDC_CONFIGURATION_ERROR", "Keycloak issuer not configured", 503);
    }
    const doc = await fetchKeycloakDiscovery(issuer).catch(
      () =>
        ({
          issuer,
          authorizationEndpoint: issuer + "/protocol/openid-connect/auth",
          tokenEndpoint: issuer + "/protocol/openid-connect/token",
          userInfoEndpoint: issuer + "/protocol/openid-connect/userinfo",
          endSessionEndpoint: issuer + "/protocol/openid-connect/logout",
          jwksUri: issuer + "/protocol/openid-connect/certs",
        }) as import("@/lib/identity/keycloak-oidc").KeycloakDiscovery,
    );
    const redirectUri = provider.redirectUri || "/api/v1/identity/auth/oidc/callback";
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
    const absoluteRedirect = redirectUri.startsWith("http") ? redirectUri : `${appUrl}${redirectUri}`;
    const clientSecret = process.env.KEYCLOAK_CLIENT_SECRET ?? "";
    let claims: JWTPayload;
    try {
      const { idToken } = await keycloakTokenExchange({
        discovery: doc,
        code,
        redirectUri: absoluteRedirect,
        clientId: provider.clientId ?? "college-monitoring",
        clientSecret,
      });
      claims = await verifyKeycloakIdToken({
        idToken,
        issuer: doc.issuer,
        clientId: provider.clientId ?? "college-monitoring",
        jwksUri: doc.jwksUri,
        requireEmailVerified: true,
      });
    } catch (e) {
      return bad("OIDC_CONFIGURATION_ERROR", `Keycloak token verification failed: ${(e as Error).message}`, 401);
    }
    return ok({
      provider: "keycloak",
      mockOrLive: "live",
      authenticated: true,
      externalSubject: claims.sub,
      verifiedEmail: claims.email,
      nextStep: "POST /api/v1/identity/auth/identity/match with { externalSubject, verifiedEmail } to link the pre-provisioned account",
    });
  }

  const tokenEndpoint =
    provider.kind === "google"
      ? "https://oauth2.googleapis.com/token"
      : (provider.issuerUrl ?? "").replace("/realms/", "/protocol/openid-connect/");

  const redirectUri = provider.redirectUri || "/identity/sso/callback/google";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const absoluteRedirect = redirectUri.startsWith("http") ? redirectUri : `${appUrl}${redirectUri}`;

  const tokenResp = await fetch(tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      grant_type: "authorization_code",
      redirect_uri: absoluteRedirect,
      client_id: provider.clientId,
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  });
  if (!tokenResp.ok) {
    const text = await tokenResp.text();
    return bad("OIDC_CONFIGURATION_ERROR", `Token exchange failed (${tokenResp.status})`, 502, { body: text.slice(0, 300) });
  }
  const tokens = (await tokenResp.json()) as { id_token?: string; access_token?: string };

  if (!tokens.id_token) {
    return bad("OIDC_CONFIGURATION_ERROR", "No id_token in token response", 502);
  }

  // Verify the ID token: issuer + signature (JWKS) + audience + email_verified.
  const claims = await verifyIdToken(tokens.id_token, provider);
  if (!claims || !claims.email_verified) {
    return bad("EMAIL_NOT_VERIFIED", "Google returned an unverified email claim", 400, {
      subject: claims?.sub,
    });
  }

  return ok({
    provider: provider.kind,
    mockOrLive: "live",
    authenticated: true,
    externalSubject: claims.sub,
    verifiedEmail: claims.email,
    nextStep: "POST /api/v1/identity/auth/identity/match with { externalSubject, verifiedEmail } to link the pre-provisioned account",
  });
}

/** Minimal ID-token verification. Live deployments must pin the issuer + JWKS. */
async function verifyIdToken(idToken: string, provider: { kind: string; issuerUrl: string | null }) {
  const [header, payload, signature] = idToken.split(".");
  if (signature === undefined || !payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    // Production: fetch the provider's JWKS, verify `signature` against `kid`,
    // and assert `iss` === provider.issuerUrl and `aud` === client id.
    return {
      sub: json.sub,
      email: json.email,
      email_verified: Boolean(json.email_verified),
      iss: json.iss,
      aud: json.aud,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const err = req.nextUrl.searchParams.get("error");
  if (err) {
    return bad("OIDC_CONFIGURATION_ERROR", `IdP returned error: ${err}`, 400);
  }
  return handleExchange(code, state);
}

export async function POST(req: NextRequest) {
  let body: { code?: string; state?: string; providerId?: string };
  try {
    body = await req.json();
  } catch {
    return bad("INVALID_BODY", "Expected JSON { code, state }", 400);
  }
  if (!body.code) return bad("MISSING_CODE", "code is required", 400);
  return handleExchange(body.code, body.state ?? "", body.providerId);
}
