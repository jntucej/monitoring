/**
 * Keycloak OIDC verification for architecture B (decision D5).
 *
 * The application authenticates against Keycloak (realm "college", client
 * "college-monitoring"), NOT directly against Google. Google is an upstream
 * identity provider *inside* Keycloak; the app only ever sees Keycloak's
 * ID tokens. This module:
 *
 *   1. Fetches the realm's OIDC discovery document (token_endpoint, jwks_uri,
 *      end_session_endpoint, issuer).
 *   2. Exchanges the authorization code for tokens using the Keycloak client
 *      secret (server-side only, from env).
 *   3. Verifies the ID token signature against the realm JWKS, and asserts
 *      issuer + audience + email_verified.
 *
 * `jose` (already a project dependency) is used for the signature check — no
 * new package. Everything is additive and testable in isolation; nothing here
 * writes to the DB.
 */

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export interface KeycloakDiscovery {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  userInfoEndpoint: string;
  endSessionEndpoint: string | null;
  jwksUri: string;
}

export interface KeycloakProviderConfig {
  /** Realm issuer, e.g. https://keycloak:8081/realms/college */
  issuer: string;
  /** OIDC client id. */
  clientId: string;
  /** Absolute redirect URI registered on the Keycloak client (callback B). */
  redirectUri: string;
  /** OAuth scopes (default "openid email profile"). */
  scopes?: string[];
}

/** Fetch + cache the realm's OIDC discovery document. */
const discoveryCache = new Map<string, { at: number; doc: KeycloakDiscovery }>();

export async function fetchKeycloakDiscovery(issuer: string): Promise<KeycloakDiscovery> {
  const hit = discoveryCache.get(issuer);
  if (hit && Date.now() - hit.at < 60_000) return hit.doc;
  const url = `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Keycloak discovery failed (${res.status})`);
  const d = (await res.json()) as Record<string, string | null>;
  const doc: KeycloakDiscovery = {
    issuer: (d.issuer as string) ?? issuer,
    authorizationEndpoint: d.authorization_endpoint as string,
    tokenEndpoint: d.token_endpoint as string,
    userInfoEndpoint: d.userinfo_endpoint as string,
    endSessionEndpoint: (d.end_session_endpoint as string) ?? null,
    jwksUri: d.jwks_uri as string,
  };
  discoveryCache.set(issuer, { at: Date.now(), doc });
  return doc;
}

/**
 * Exchange the authorization code for tokens at the realm token endpoint.
 * The client secret is read from the environment (server-side only) and is
 * never returned to the client.
 */
export async function keycloakTokenExchange(opts: {
  discovery: KeycloakDiscovery;
  code: string;
  /** PKCE verifier persisted at initiation; MUST be sent or KC rejects. */
  codeVerifier: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ idToken: string; accessToken: string; refreshToken?: string }> {
  const res = await fetch(opts.discovery.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: opts.code,
      code_verifier: opts.codeVerifier,
      redirect_uri: opts.redirectUri,
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Keycloak token exchange failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const json = (await res.json()) as { access_token?: string; id_token?: string; refresh_token?: string };
  if (!json.id_token) throw new Error("Keycloak token response missing id_token");
  return { idToken: json.id_token, accessToken: json.access_token ?? "", refreshToken: json.refresh_token };
}

/**
 * Verify a Keycloak ID token: signature against the realm JWKS + issuer +
 * audience + (optionally) email_verified. Throws on any failure.
 */
export async function verifyKeycloakIdToken(opts: {
  idToken: string;
  issuer: string;
  clientId: string;
  jwksUri: string;
  requireEmailVerified?: boolean;
  /**
   * Expected OIDC `nonce` claim. When the initiate route sent a nonce,
   * the callback MUST assert the ID token echoes it verbatim — otherwise
   * a captured token from another flow could be replayed here. jose's
   * jwtVerify does not check `nonce` for us, so we compare manually.
   */
  expectedNonce?: string;
}): Promise<JWTPayload> {
  const jwks = createRemoteJWKSet(new URL(opts.jwksUri));
  const { payload } = await jwtVerify(opts.idToken, jwks, {
    issuer: opts.issuer,
    audience: opts.clientId,
  });
  if (opts.expectedNonce) {
    if (payload.nonce !== opts.expectedNonce) {
      throw new Error("Keycloak ID token nonce mismatch");
    }
  }
  if (opts.requireEmailVerified) {
    const verified = payload.email_verified;
    if (verified !== true) throw new Error("Keycloak ID token email_verified is not true");
  }
  return payload;
}

/**
 * Build the Keycloak authorize URL for the initiate route (callback B is the
 * redirect). PKCE S256: the code_challenge is S256(code_verifier); the
 * verifier is returned to the caller to persist (httpOnly) and is supplied
 * at the token exchange.
 */
export async function buildKeycloakAuthorizeUrl(opts: {
  config: KeycloakProviderConfig;
  codeVerifier: string;
  state: string;
  nonce?: string;
}): Promise<{ authorizeUrl: string; codeVerifier: string; state: string }> {
  const doc = await fetchKeycloakDiscovery(opts.config.issuer);
  const challenge = await s256Challenge(opts.codeVerifier);
  const scope = opts.config.scopes?.length ? opts.config.scopes.join(" ") : "openid email profile";
  const params = new URLSearchParams({
    client_id: opts.config.clientId,
    redirect_uri: opts.config.redirectUri,
    response_type: "code",
    scope,
    state: opts.state,
    nonce: opts.nonce ?? opts.state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return {
    authorizeUrl: `${doc.authorizationEndpoint}?${params.toString()}`,
    codeVerifier: opts.codeVerifier,
    state: opts.state,
  };
}

/** RFC 7636 S256 code challenge: base64url(sha256(verifier)). */
export async function s256Challenge(verifier: string): Promise<string> {
  const crypto = await import("node:crypto");
  return crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
