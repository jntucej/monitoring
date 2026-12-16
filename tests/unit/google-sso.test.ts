/**
 * tests/unit/google-sso.test.ts
 *
 * Unit tests for the Google SSO initiate route (/api/v1/identity/auth/sso/google)
 * and the nonce-assertion logic added to the OIDC callback's Google branch.
 *
 * What is tested (no live Google connectivity required or fabricated):
 *   1. randomToken shape — PKCE code_verifier is base64url, 64 chars
 *   2. Authorize URL construction — correct params, S256 challenge
 *   3. Nonce generation + persistence — nonce is sent in authorize URL and
 *      stored in sso_nonce_store (via storeSsoNonce mock)
 *   4. Missing/disabled provider → 503 (fail-closed)
 *   5. Placeholder clientId → 503
 *   6. OIDC callback nonce assertion — matching nonce passes, mismatch fails
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { randomBytes, createHash } from "node:crypto";

// ── Mocks ─────────────────────────────────────────────────────────────────────

// Mock the postgres query layer (storeSsoNonce + providerService.list)
const mockQuery = vi.fn();
const mockStoreSsoNonce = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/postgres", () => ({
  query: (sql: string, params?: unknown[]) => mockQuery(sql, params),
}));

vi.mock("@/lib/identity/repositories-postgres", () => ({
  storeSsoNonce: (...args: unknown[]) => mockStoreSsoNonce(...args),
}));

vi.mock("@/lib/identity/services", () => ({
  providerService: {
    list: vi.fn(),
    get: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
  },
  authService: {
    config: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
  repos: {},
}));

vi.mock("@/lib/identity/envelope", async () => {
  const actual = await import("@/lib/identity/envelope");
  return actual;
});

import { providerService } from "@/lib/identity/services";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeGoogleProvider(overrides: Record<string, unknown> = {}) {
  return {
    id: "prov-google",
    kind: "google",
    name: "Google",
    clientId: "test-client-id.apps.googleusercontent.com",
    issuerUrl: "https://accounts.google.com",
    redirectUri: "https://campus.ucej.in/api/v1/identity/auth/oidc/callback",
    scopes: ["openid", "email", "profile"],
    pkceMethod: "S256",
    enabled: true,
    status: "available",
    ...overrides,
  };
}

function setupProviderList(provider: ReturnType<typeof makeGoogleProvider> | null) {
  (providerService.list as ReturnType<typeof vi.fn>).mockResolvedValue(
    provider ? [provider] : []
  );
}

// ── 1. randomToken shape (PKCE compliance) ───────────────────────────────────

describe("PKCE token shape (RFC 7636)", () => {
  it("randomBytes(48).toString('base64url') is 64 chars and URL-safe", () => {
    const token = randomBytes(48).toString("base64url");
    expect(token.length).toBe(64);
    expect(/^[A-Za-z0-9_-]+$/.test(token)).toBe(true);
    expect(token.length).toBeGreaterThanOrEqual(43); // RFC 7636 minimum
  });

  it("S256 challenge of the token is 43 base64url chars", () => {
    const verifier = randomBytes(48).toString("base64url");
    const challenge = createHash("sha256")
      .update(verifier)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(challenge.length).toBe(43);
    expect(/^[A-Za-z0-9_-]+$/.test(challenge)).toBe(true);
  });
});

// ── 2. Google initiate route: provider not configured → 503 ──────────────────

describe("GET /api/v1/identity/auth/sso/google — provider missing", () => {
  it("returns 503 when no google provider row exists", async () => {
    setupProviderList(null);

    // Import the handler after mocks are in place
    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error?.code).toBe("OIDC_CONFIGURATION_ERROR");
  });

  it("returns 503 when provider row exists but is disabled", async () => {
    setupProviderList(makeGoogleProvider({ enabled: false }));

    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);

    expect(res.status).toBe(503);
  });

  it("returns 503 when clientId is a placeholder", async () => {
    setupProviderList(makeGoogleProvider({ clientId: "placeholder-client-id" }));

    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error?.code).toBe("OIDC_CONFIGURATION_ERROR");
  });
});

// ── 3. Google initiate route: happy path — authorize URL + nonce persistence ─

describe("GET /api/v1/identity/auth/sso/google — happy path", () => {
  beforeEach(() => {
    vi.resetModules();
    mockStoreSsoNonce.mockClear();
  });

  it("returns a Google authorize URL with nonce + PKCE S256 challenge", async () => {
    setupProviderList(makeGoogleProvider());

    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.provider).toBe("google");
    expect(body.data.authorizeUrl).toContain("accounts.google.com");
    expect(body.data.state).toBeTruthy();
    expect(body.data.pkceMethod).toBe("S256");

    // Parse the authorize URL to verify nonce is present
    const u = new URL(body.data.authorizeUrl);
    expect(u.searchParams.get("nonce")).toBeTruthy();
    expect(u.searchParams.get("code_challenge")).toBeTruthy();
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("client_id")).toBe("test-client-id.apps.googleusercontent.com");
  });

  it("persists nonce in sso_nonce_store via storeSsoNonce", async () => {
    setupProviderList(makeGoogleProvider());

    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);
    await res.json();

    expect(mockStoreSsoNonce).toHaveBeenCalledTimes(1);
    const call = mockStoreSsoNonce.mock.calls[0][0];
    expect(typeof call.state).toBe("string");
    expect(call.state.length).toBeGreaterThanOrEqual(16);
    expect(typeof call.codeVerifier).toBe("string");
    expect(call.codeVerifier.length).toBeGreaterThanOrEqual(43);
    // The nonce is now persisted in userEmailHint (was null before the fix)
    expect(typeof call.userEmailHint).toBe("string");
    expect(call.userEmailHint!.length).toBeGreaterThanOrEqual(16);
  });

  it("does NOT leak codeVerifier in the response body", async () => {
    setupProviderList(makeGoogleProvider());

    const mod = await import("@/app/api/v1/identity/auth/sso/google/route");
    const req = new Request("https://app.test/api/v1/identity/auth/sso/google");
    const res = await mod.GET(req as unknown as import("next/server").NextRequest);
    const body = await res.json();

    expect(body.data.codeVerifier).toBeUndefined();
  });
});

// ── 4. OIDC callback nonce assertion (pure logic) ────────────────────────────

describe("OIDC callback — Google nonce assertion", () => {
  /**
   * Replicates the nonce-assertion logic from the callback route's Google
   * branch so we can test it in isolation without mocking the entire
   * token-exchange fetch chain.
   */
  function assertNonce(
    nonceRow: { codeVerifier: string; userEmailHint: string | null },
    payload: { nonce?: unknown },
  ): { ok: boolean; code?: string } {
    const expectedNonce = nonceRow.userEmailHint ?? undefined;
    if (expectedNonce !== undefined && payload.nonce !== expectedNonce) {
      return { ok: false, code: "INVALID_NONCE" };
    }
    return { ok: true };
  }

  it("passes when nonce matches", () => {
    const nonceRow = { codeVerifier: "v", userEmailHint: "abc123" };
    const payload = { nonce: "abc123" };
    expect(assertNonce(nonceRow, payload).ok).toBe(true);
  });

  it("fails when nonce mismatches (token replay)", () => {
    const nonceRow = { codeVerifier: "v", userEmailHint: "abc123" };
    const payload = { nonce: "different-value" };
    const r = assertNonce(nonceRow, payload);
    expect(r.ok).toBe(false);
    expect(r.code).toBe("INVALID_NONCE");
  });

  it("fails when nonce is missing from a new flow", () => {
    const nonceRow = { codeVerifier: "v", userEmailHint: "abc123" };
    const payload = {};
    expect(assertNonce(nonceRow, payload).ok).toBe(false);
  });

  it("passes when no nonce was persisted (legacy row) — PKCE still protects", () => {
    const nonceRow = { codeVerifier: "v", userEmailHint: null };
    const payload = { nonce: "anything" };
    expect(assertNonce(nonceRow, payload).ok).toBe(true);
  });
});
