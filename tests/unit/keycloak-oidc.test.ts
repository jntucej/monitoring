/**
 * tests/unit/keycloak-oidc.test.ts
 *
 * Deterministic tests for the Keycloak OIDC helper (architecture B). These
 * exercise the pure logic — PKCE S256 challenge derivation and the authorize
 * URL shape — plus the unverified-email guard. No live Keycloak / Google
 * connectivity is required or fabricated; discovery + token exchange are
 * covered by the live test plan in
 * docs/identity/keycloak-institutional-onboarding.md (§H rows 2,3).
 */

import { describe, it, expect } from "vitest";
import {
  s256Challenge,
  buildKeycloakAuthorizeUrl,
  verifyKeycloakIdToken,
  type KeycloakProviderConfig,
} from "../../src/lib/identity/keycloak-oidc";
import { createRemoteJWKSet, SignJWT, jwtVerify } from "jose";
import { generateKeyPair, createPublicKey } from "node:crypto";
import type { KeyObject } from "node:crypto";

// ── PKCE challenge ────────────────────────────────────────────────────

describe("s256Challenge", () => {
  it("equals base64url(sha256(verifier)) for arbitrary input (self-consistent)", async () => {
    const verifier = "dBjftJeZ4CVP-mB92K27hBzILA6IKjBfbq1i-F4WiFpp8ju8Hg";
    const crypto = await import("node:crypto");
    const expected = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    // The RFC 7636 S256 formula is exactly this; assert it matches locally.
    expect(await s256Challenge(verifier)).toBe(expected);
    // And it must be 43 chars (32-byte sha256 → base64url).
    expect((await s256Challenge(verifier)).length).toBe(43);
  });
});

// ── Authorize URL shape ───────────────────────────────────────────────

describe("buildKeycloakAuthorizeUrl (mock: no live discovery)", () => {
  // The helper fetches discovery live; in a unit test we assert the *contract*
  // by stubbing global fetch to return a discovery document.
  const cfg: KeycloakProviderConfig = {
    issuer: "https://kc.example/realms/college",
    clientId: "college-monitoring",
    redirectUri: "https://campus.ucej.in/api/v1/identity/auth/oidc/callback",
    scopes: ["openid", "email", "profile"],
  };

  it("builds a Keycloak authorize URL with PKCE S256 + registered redirect", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("/.well-known/openid-configuration")) {
        return new Response(
          JSON.stringify({
            issuer: "https://kc.example/realms/college",
            authorization_endpoint: "https://kc.example/realms/college/protocol/openid-connect/auth",
            token_endpoint: "https://kc.example/realms/college/protocol/openid-connect/token",
            jwks_uri: "https://kc.example/realms/college/protocol/openid-connect/certs",
            end_session_endpoint: "https://kc.example/realms/college/protocol/openid-connect/logout",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return realFetch(url as Parameters<typeof realFetch>[0]);
    }) as typeof fetch;

    const built = await buildKeycloakAuthorizeUrl({
      config: cfg,
      codeVerifier: "verifier-value",
      state: "state-value",
    });

    expect(built.authorizeUrl.startsWith("https://kc.example/realms/college/protocol/openid-connect/auth?")).toBe(true);
    const u = new URL(built.authorizeUrl);
    expect(u.searchParams.get("client_id")).toBe("college-monitoring");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("redirect_uri")).toBe(cfg.redirectUri);
    expect(u.searchParams.get("scope")).toBe("openid email profile");
    expect(u.searchParams.get("state")).toBe("state-value");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    // The challenge must equal S256(the verifier).
    expect(u.searchParams.get("code_challenge")).toBe(await s256Challenge("verifier-value"));

    globalThis.fetch = realFetch;
  });
});

// ── ID-token verification guard ───────────────────────────────────────

describe("verifyKeycloakIdToken", () => {
  // A minimal stub JWKS server backed by an in-memory EC P-256 key.
  function jwkFromJWK(jwk: KeyObject) {
    return jwk.export({ format: "jwk" }) as { kty: string; x?: string; y?: string; crv?: string };
  }

  it("accepts a signature-valid token with email_verified=true", async () => {
    const { publicKey, privateKey } = await new Promise<{ publicKey: KeyObject; privateKey: KeyObject }>(
      (resolve, reject) =>
        generateKeyPair("ec", { namedCurve: "P-256" }, (err, pub, priv) =>
          err ? reject(err) : resolve({ publicKey: pub, privateKey: priv }),
        ),
    );
    const jwk = jwkFromJWK(publicKey);
    const realFetch = globalThis.fetch;
    const jwksUri = "https://kc.example/realms/college/protocol/openid-connect/certs";
    globalThis.fetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("/certs")) {
        return new Response(
          JSON.stringify({ keys: [{ ...jwk, kid: "k1", alg: "ES256", use: "sig" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return realFetch(url as Parameters<typeof realFetch>[0]);
    }) as typeof fetch;

    const issuer = "https://kc.example/realms/college";
    const token = await new SignJWT({ email: "stu@jntucej.ac.in", email_verified: true })
      .setProtectedHeader({ alg: "ES256", typ: "JWT" })
      .setSubject("kc-user-123")
      .setIssuer(issuer)
      .setAudience("college-monitoring")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);

    const claims = await verifyKeycloakIdToken({
      idToken: token,
      issuer,
      clientId: "college-monitoring",
      jwksUri,
      requireEmailVerified: true,
    });
    expect(claims.sub).toBe("kc-user-123");
    expect(claims.email).toBe("stu@jntucej.ac.in");
    globalThis.fetch = realFetch;
  });

  it("rejects a token whose email_verified is not true", async () => {
    const { publicKey, privateKey } = await new Promise<{ publicKey: KeyObject; privateKey: KeyObject }>(
      (resolve, reject) =>
        generateKeyPair("ec", { namedCurve: "P-256" }, (err, pub, priv) =>
          err ? reject(err) : resolve({ publicKey: pub, privateKey: priv }),
        ),
    );
    const jwk = jwkFromJWK(publicKey);
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (String(url).includes("/certs")) {
        return new Response(
          JSON.stringify({ keys: [{ ...jwk, kid: "k1", alg: "ES256", use: "sig" }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return realFetch(url as Parameters<typeof realFetch>[0]);
    }) as typeof fetch;

    const issuer = "https://kc.example/realms/college";
    const token = await new SignJWT({ email: "stu@jntucej.ac.in", email_verified: false })
      .setProtectedHeader({ alg: "ES256", typ: "JWT" })
      .setSubject("kc-user-999")
      .setIssuer(issuer)
      .setAudience("college-monitoring")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);

    await expect(
      verifyKeycloakIdToken({
        idToken: token,
        issuer,
        clientId: "college-monitoring",
        jwksUri: "https://kc.example/realms/college/protocol/openid-connect/certs",
        requireEmailVerified: true,
      }),
    ).rejects.toThrow(/email_verified/);
    globalThis.fetch = realFetch;
  });
});
