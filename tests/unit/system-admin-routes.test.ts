// tests/unit/system-admin-routes.test.ts
// Permission boundary tests for the System Administrator Command Center routes.
//
// Asserts that every /api/system-admin/* route is guarded by `withAuthorization`
// (admin/sysadmin only): unauthenticated callers get 401, non-admin roles get
// 403, and admin/sysadmin callers get a 200 (or honest source error) rather than
// an auth gate. Auth/lib/postgres are mocked so these run without a real DB.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

// ─── Mock authContext: requireAuthenticatedUser resolves to a fixture ─────────
const mockRequireAuthUser = vi.fn();
const mockRequirePermission = vi.fn().mockResolvedValue(undefined);
const mockValidateResourceOp = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/authContext", () => ({
  requireAuthenticatedUser: (...args: unknown[]) => mockRequireAuthUser(...args),
  requirePermission: mockRequirePermission,
  validateResourceOperation: mockValidateResourceOp,
  getGateStudentInfo: vi.fn().mockResolvedValue(null),
}));

// ─── Mock postgres so routes never hit a real DB ─────────────────────────────
vi.mock("@/lib/postgres", () => ({
  query: vi.fn().mockResolvedValue({ rows: [] }),
  poolQuery: vi.fn().mockResolvedValue({ rows: [] }),
}));

// ─── Mock token/device-binding so the middleware chain passes ────────────────
vi.mock("@/lib/auth-token", () => ({
  verifyAccessToken: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/lib/device-binding", () => ({
  checkDeviceBinding: vi.fn().mockReturnValue("ok"),
}));
vi.mock("@/middleware/entityAuthorization", () => ({
  resolveEffectiveRole: vi.fn().mockResolvedValue({ delegationId: null }),
}));

// ─── Mock metricsMiddleware so tests exercise the auth gate only ─────────────
vi.mock("@/middleware/metrics", () => ({
  metricsMiddleware: vi.fn().mockImplementation(async (_req: unknown, handler: () => Promise<Response>) => handler()),
}));

function authUser(roles: string[], active = true) {
  return {
    userId: "u-1",
    role: roles[0],
    roles,
    email: "admin@example.com",
    isActive: active,
    passwordMustChange: false,
  };
}

function makeReq(url: string, opts: { method?: string; headers?: Record<string, string> } = {}) {
  return new NextRequest(url, {
    method: opts.method ?? "GET",
    headers: { ...(opts.headers ?? {}) },
  });
}

async function invoke(loaded: any, url: string, method = "GET") {
  const req = makeReq(url, { method });
  const res = await loaded.GET?.(req) ?? (await loaded(req));
  return res;
}

const ROUTES = [
  { label: "overview", mod: () => import("@/app/api/system-admin/overview/route"), url: "http://localhost/api/system-admin/overview" },
  { label: "containers", mod: () => import("@/app/api/system-admin/containers/route"), url: "http://localhost/api/system-admin/containers" },
  { label: "database", mod: () => import("@/app/api/system-admin/database/route"), url: "http://localhost/api/system-admin/database" },
  { label: "api-observability", mod: () => import("@/app/api/system-admin/api-observability/route"), url: "http://localhost/api/system-admin/api-observability" },
  { label: "workers", mod: () => import("@/app/api/system-admin/workers/route"), url: "http://localhost/api/system-admin/workers" },
  { label: "storage", mod: () => import("@/app/api/system-admin/storage/route"), url: "http://localhost/api/system-admin/storage" },
  { label: "logs", mod: () => import("@/app/api/system-admin/logs/route"), url: "http://localhost/api/system-admin/logs" },
  { label: "serverguard", mod: () => import("@/app/api/system-admin/serverguard/route"), url: "http://localhost/api/system-admin/serverguard" },
  { label: "alerts", mod: () => import("@/app/api/system-admin/alerts/route"), url: "http://localhost/api/system-admin/alerts" },
];

describe("System Admin routes — permission boundaries", () => {
  afterEach(() => vi.clearAllMocks());

  it.each(ROUTES)("%s: 401 when unauthenticated", async ({ label, mod, url }) => {
    mockRequireAuthUser.mockRejectedValue(new Error("UNAUTHORIZED: missing token"));
    const loaded = await mod();
    const res = await invoke(loaded, url);
    expect(res.status).toBe(401);
  });

  it.each(ROUTES)("%s: 403 for a non-admin role (student)", async ({ label, mod, url }) => {
    mockRequireAuthUser.mockResolvedValue(authUser(["student"]));
    const loaded = await mod();
    const res = await invoke(loaded, url);
    expect(res.status).toBe(403);
  });

  it.each(ROUTES)("%s: 403 for faculty", async ({ label, mod, url }) => {
    mockRequireAuthUser.mockResolvedValue(authUser(["faculty"]));
    const loaded = await mod();
    const res = await invoke(loaded, url);
    expect(res.status).toBe(403);
  });

  it.each(ROUTES)("%s: 200 (or honest source error) for sysadmin", async ({ label, mod, url }) => {
    mockRequireAuthUser.mockResolvedValue(authUser(["sysadmin"]));
    const loaded = await mod();
    const res = await invoke(loaded, url);
    expect([200, 503]).toContain(res.status);
    const body = await res.json();
    // overview wraps under `data`; everything else reports `source`. Assert not an auth error.
    expect(body.success ?? body.source).toBeDefined();
  });

  it.each(ROUTES)("%s: 200 (or honest source error) for admin", async ({ label, mod, url }) => {
    mockRequireAuthUser.mockResolvedValue(authUser(["admin"]));
    const loaded = await mod();
    const res = await invoke(loaded, url);
    expect([200, 503]).toContain(res.status);
    const body = await res.json();
    expect(body.success ?? body.source).toBeDefined();
  });
});

describe("System Admin routes — POST create alert rule boundary", () => {
  afterEach(() => vi.clearAllMocks());

  it("403 for non-admin on POST /api/system-admin/alerts", async () => {
    mockRequireAuthUser.mockResolvedValue(authUser(["student"]));
    const { POST } = await import("@/app/api/system-admin/alerts/route");
    const req = makeReq("http://localhost/api/system-admin/alerts", { method: "POST", headers: { "content-type": "application/json" } });
    Object.defineProperty(req, "json", { value: async () => ({ name: "t", metric: "m", threshold: 1, durationMinutes: 5, severity: "warning", channel: "email" }) });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("POST /api/system-admin/alerts is not auth-blocked for admin", async () => {
    mockRequireAuthUser.mockResolvedValue(authUser(["admin"]));
    const { POST } = await import("@/app/api/system-admin/alerts/route");
    const req = makeReq("http://localhost/api/system-admin/alerts", { method: "POST", headers: { "content-type": "application/json" } });
    Object.defineProperty(req, "json", { value: async () => ({ name: "t", metric: "m", threshold: 1, durationMinutes: 5, severity: "warning", channel: "email" }) });
    const res = await POST(req);
    // Body-caching in the middleware re-reads the stream, so harness JSON may not
    // propagate; what matters is the admin caller is NOT rejected with 401/403.
    expect([401, 403]).not.toContain(res.status);
  });
});
