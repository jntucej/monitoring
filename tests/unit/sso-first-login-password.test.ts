/**
 * tests/unit/sso-first-login-password.test.ts
 *
 * Pins the SSO first-login password-gate decision table on the legacy
 * /api/auth/sso callback (route.ts "2j" step) and its surrounding
 * invariants:
 *
 *   - SSO-only account (no stored hash)  → password_must_change set +
 *     redirect to /settings/password, NO tokens issued.
 *   - Account with a password            → normal token issuance (unchanged).
 *   - byEmail fallback resolution carries the same gate as bySubject
 *     (regression for 3266e75e7 — email-bound local-password holders were
 *     wrongly forced into the set-password flow).
 *   - Non-ACTIVE account → account_* redirect, no flag write, no tokens.
 *   - JIT provisioning is fail-closed on role mapping (no default role)
 *     and PENDING users hit the 2i gate first.
 *
 * No live IdP, no live DB: the Supabase service client + sso lib +
 * token signing + audit are all mocked; the route's own branching is
 * what is under test.
 *
 * NOTE: this file was lost once to a parallel-session working-tree sweep
 * (2026-12-27). It is committed alongside its wave — keep it tracked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ── scenario knobs (set per test) ─────────────────────────────────────────
const S = {
  bySubject: null as Record<string, unknown> | null,
  byEmail: null as Record<string, unknown> | null,
  jitCreated: null as Record<string, unknown> | null,
  mappedRole: "faculty" as string | null,
};

const flagUpdates: Array<{ userId: string; value: unknown }> = [];

// ── mocks ──────────────────────────────────────────────────────────────────
vi.mock("@/lib/sso", () => ({
  getSSOConfig: vi.fn().mockResolvedValue({
    enabled: true,
    providerId: "google",
    clientId: "client-x",
    issuerUrl: "https://issuer.example",
  }),
  mapExternalGroupToRole: vi.fn(() => S.mappedRole),
  validateOIDCIdToken: vi.fn().mockResolvedValue({
    valid: true,
    claims: { email: "svc@corp.test", email_verified: true, sub: "sub-1", groups: ["g-faculty"] },
  }),
  exchangeOIDCAuthorizationCode: vi.fn().mockResolvedValue({ success: true, idToken: "IDT" }),
  getAuthorizationUrl: vi.fn().mockReturnValue("https://authorize.example/?x=1"),
}));

vi.mock("@/lib/auth-token", () => ({
  signAccessToken: vi.fn().mockResolvedValue("AT-1"),
  signRefreshToken: vi.fn().mockResolvedValue("RT-1"),
}));

vi.mock("@/lib/db", () => ({
  addAudit: vi.fn().mockResolvedValue(undefined),
  query: vi.fn().mockResolvedValue({ rows: [] }),
}));

vi.mock("@/lib/cookies", () => ({
  secureCookieOptions: () => ({ httpOnly: true, secure: true, sameSite: "strict" as const }),
}));

vi.mock("@/lib/dbClient", () => ({
  getSupabaseServiceClient: () => ({
    from(table: string) {
      if (table === "sso_authorization_states") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  state: "st-1", nonce: "n", code_verifier: "v",
                  provider_id: "google", expires_at: new Date(Date.now() + 60_000).toISOString(),
                  consumed_at: null, redirect_to: "/dashboard",
                },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              is: () => ({
                // the route destructures `{ data }` from the awaited select
                select: async () => ({ data: [{ state: "st-1" }], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "users") {
        return {
          select(cols: string) {
            // Discriminate the two users lookups by their .eq() keys (the
            // column lists both mention sso_provider after the has_password
            // hardening): bySubject chains eq("sso_provider")…; byEmail
            // chains eq("email").
            const eqArgs: string[] = [];
            const terminal = {
              maybeSingle: async () => {
                const isBySubject = eqArgs.includes("sso_provider");
                const rows = isBySubject ? S.bySubject : S.byEmail;
                return { data: rows ? (Array.isArray(rows) ? rows[0] : rows) : null, error: null };
              },
            };
            const chain: Record<string, unknown> = {
              ...terminal,
              eq: (key: string) => {
                eqArgs.push(key);
                return chain;
              },
            };
            return chain;
          },
          update(patch: Record<string, unknown>) {
            return {
              eq: (key: string, value: unknown) => {
                if (patch.password_must_change !== undefined) {
                  flagUpdates.push({ userId: String(value), value: patch.password_must_change });
                }
                return { select: async () => [{}] };
              },
            };
          },
          insert(rows: Record<string, unknown>) {
            return {
              select: () => ({
                single: async () => ({ data: S.jitCreated ?? { ...rows, id: "jit-1" }, error: null }),
              }),
            };
          },
        };
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      };
    },
  }),
}));

import { GET } from "@/app/api/auth/sso/route";
import { signAccessToken } from "@/lib/auth-token";

const call = () => new NextRequest("http://localhost:3000/api/auth/sso?code=CODE&state=st-1", { method: "GET" });
const destination = (res: { headers: Headers }) => res.headers.get("location") ?? "";

beforeEach(() => {
  S.bySubject = null;
  S.byEmail = null;
  S.jitCreated = null;
  S.mappedRole = "faculty";
  flagUpdates.length = 0;
  vi.mocked(signAccessToken).mockClear();
});

const baseUser = (over: Record<string, unknown>) => ({
  id: "u-1", role: "faculty", status: "ACTIVE", unique_id: "U1",
  name: "SVC", email: "svc@corp.test", sso_provider: "google", sso_subject: "sub-1",
  ...over,
});

describe("SSO first-login password gate (route 2j)", () => {
  it("SSO-only account: sets password_must_change, redirects to set-password, issues NO tokens", async () => {
    S.bySubject = baseUser({ has_password: false });
    const res = await GET(call());
    expect(destination(res)).toContain("/settings/password");
    expect(flagUpdates).toEqual([{ userId: "u-1", value: true }]);
    expect(signAccessToken).not.toHaveBeenCalled();
  });

  it("account WITH a password: normal token issuance, no flag write (unchanged behavior)", async () => {
    S.bySubject = baseUser({ has_password: true });
    const res = await GET(call());
    expect(destination(res)).toContain("/dashboard"); // stateRow.redirect_to
    expect(flagUpdates.length).toBe(0);
    expect(signAccessToken).toHaveBeenCalledTimes(1);
    expect(res.headers.get("set-cookie") ?? "").toContain("access_token");
  });

  it("byEmail fallback WITH a local password: tokens issued (regression 3266e75e7)", async () => {
    S.bySubject = null;
    S.byEmail = baseUser({ has_password: true, sso_provider: null, sso_subject: null });
    const res = await GET(call());
    expect(destination(res)).toContain("/dashboard");
    expect(signAccessToken).toHaveBeenCalledTimes(1);
    expect(flagUpdates.length).toBe(0);
  });

  it("byEmail fallback WITHOUT a password: same gate as bySubject", async () => {
    S.bySubject = null;
    S.byEmail = baseUser({ has_password: false, sso_provider: null, sso_subject: null });
    const res = await GET(call());
    expect(destination(res)).toContain("/settings/password");
    expect(flagUpdates.length).toBe(1);
    expect(signAccessToken).not.toHaveBeenCalled();
  });

  it("non-ACTIVE account: account_* redirect, no flag write, no tokens", async () => {
    S.bySubject = baseUser({ status: "PENDING", has_password: false });
    const res = await GET(call());
    expect(destination(res)).toContain("sso_error=account_pending");
    expect(flagUpdates.length).toBe(0);
    expect(signAccessToken).not.toHaveBeenCalled();
  });

  it("JIT provisioning with no role mapping: fail-closed denial, nothing created", async () => {
    S.mappedRole = null;
    const res = await GET(call());
    expect(destination(res)).toContain("sso_error=no_access");
    expect(signAccessToken).not.toHaveBeenCalled();
  });

  it("JIT provisioning: new PENDING user gets the pending redirect (gate applies after activation)", async () => {
    S.jitCreated = baseUser({ id: "jit-1", has_password: false, status: "PENDING" });
    const res = await GET(call());
    expect(destination(res)).toContain("sso_pending=1");
    expect(signAccessToken).not.toHaveBeenCalled();
  });

  it("id_token without a sub claim: fail-closed denial (no 500)", async () => {
    const { validateOIDCIdToken } = await import("@/lib/sso");
    vi.mocked(validateOIDCIdToken).mockResolvedValueOnce({
      valid: true,
      claims: { email: "svc@corp.test", email_verified: true } as never, // no sub
    });
    const res = await GET(call());
    expect(destination(res)).toContain("sso_error=invalid_id_token");
    expect(signAccessToken).not.toHaveBeenCalled();
    vi.mocked(validateOIDCIdToken).mockResolvedValue({
      valid: true,
      claims: { email: "svc@corp.test", email_verified: true, sub: "sub-1", groups: ["g-faculty"] } as never,
    });
  });
});
