import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { SignJWT } from "jose";
import {
  sha256Base64Url,
  signAccessToken,
  verifyAccessToken,
  readOAuthBody,
  oauthSecretKey,
  oauthIssuer,
} from "@/lib/mcp/oauth/oauth";
import { isAllowedRedirectUri } from "@/lib/mcp/oauth/redirect-uri";
import {
  parseBasicCredentials,
  verifyClientSecret,
} from "@/lib/mcp/oauth/client-auth";
import { allowedScopesForRole } from "@/lib/mcp/security/request-authorization";
import "@/lib/mcp/register-external-tools";

const originalSecret = process.env.MCP_OAUTH_SECRET;

beforeAll(() => {
  process.env.MCP_OAUTH_SECRET = "test-oauth-secret";
});

afterAll(() => {
  if (originalSecret === undefined) delete process.env.MCP_OAUTH_SECRET;
  else process.env.MCP_OAUTH_SECRET = originalSecret;
});

describe("OAuth 2.1 helpers", () => {
  it("parses Basic client credentials and rejects malformed headers", () => {
    const encoded = Buffer.from("client-id:s3cret").toString("base64");
    expect(parseBasicCredentials(`Basic ${encoded}`)).toEqual({
      client_id: "client-id",
      client_secret: "s3cret",
    });
    expect(parseBasicCredentials("Bearer token")).toBeNull();
    expect(parseBasicCredentials("Basic not-base64")).toBeNull();
    expect(parseBasicCredentials("Basic nocolon")).toBeNull();
  });

  it("verifies client secrets with constant-time hash comparison", () => {
    const hash = sha256Base64Url("s3cret");
    expect(verifyClientSecret("s3cret", hash)).toBe(true);
    expect(verifyClientSecret("wrong", hash)).toBe(false);
    expect(verifyClientSecret("s3cret", null)).toBe(false);
  });
  it("allows HTTPS and loopback HTTP redirect URIs", () => {
    expect(isAllowedRedirectUri("https://client.example/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://localhost:3000/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1:3000/callback")).toBe(true);
  });

  it("rejects arbitrary http, non-http schemes, and invalid URIs", () => {
    expect(isAllowedRedirectUri("http://evil.example/callback")).toBe(false);
    expect(isAllowedRedirectUri("javascript:alert(1)")).toBe(false);
    expect(isAllowedRedirectUri("not-a-url")).toBe(false);
    expect(isAllowedRedirectUri("")).toBe(false);
  });

  it("maps role permissions to tool scopes, not the legacy mcp:read namespace", () => {
    const scopes = allowedScopesForRole("student");
    expect(scopes).toContain("student:academic:read");
    expect(scopes).not.toContain("mcp:read");
  });

  it("issues and verifies a scoped access token", async () => {
    const token = await signAccessToken({
      userId: "user-1",
      clientId: "client-1",
      scopes: ["mcp:read"],
    });
    const payload = await verifyAccessToken(token);
    expect(payload?.sub).toBe("user-1");
    expect(payload?.client_id).toBe("client-1");
    expect(payload?.scope).toBe("mcp:read");
  });

  it("rejects malformed tokens", async () => {
    expect(await verifyAccessToken("not-a-jwt")).toBeNull();
  });

  it("rejects wrong audience and issuer", async () => {
    const base = {
      sub: "user-1",
      client_id: "client-1",
      scope: "mcp:read",
    };
    const wrongAudience = await new SignJWT(base)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(oauthIssuer())
      .setAudience("other")
      .setJti("wrong-audience")
      .setExpirationTime("1h")
      .sign(oauthSecretKey());
    expect(await verifyAccessToken(wrongAudience)).toBeNull();

    const wrongIssuer = await new SignJWT(base)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("other")
      .setAudience("cejos-mcp")
      .setJti("wrong-issuer")
      .setExpirationTime("1h")
      .sign(oauthSecretKey());
    expect(await verifyAccessToken(wrongIssuer)).toBeNull();
  });

  it("parses OAuth form-encoded token requests", async () => {
    const req = new Request("http://localhost/api/oauth/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=authorization_code&code=abc&code_verifier=verifier",
    });
    expect(await readOAuthBody(req)).toEqual({
      grant_type: "authorization_code",
      code: "abc",
      code_verifier: "verifier",
    });
  });

  it("hashes PKCE verifier values", () => {
    expect(sha256Base64Url("verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
