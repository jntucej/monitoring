/**
 * tests/unit/unauthenticated-admin-routes.test.ts — regression suite for the
 * two institutional-admin routes that shipped WITHOUT any authentication
 * guard (found by scripts/audit-endpoint-authz.mjs, static endpoint scan):
 *
 *   GET /api/admin/navigation        — admin sidebar menu (role codes, hrefs)
 *   GET /api/sysadmin/sentinel/rules — sentinel detection-rule catalog
 *
 * Both leaked institutional structure to anonymous callers. Neither had a
 * single client consumer, so guarding them breaks nothing:
 *   - admin/navigation is now withAuthorization(requiredRole admin/sysadmin),
 *     matching the admin-route default in the authorization middleware.
 *   - sentinel/rules is now withAuthorization(...), matching its siblings
 *     /api/sysadmin/sentinel/{incidents,sweep}.
 *
 * What this suite proves:
 *   - an anonymous call (no Authorization header, no cookie) is rejected with
 *     401 and NEVER reaches the database;
 *   - an authenticated admin/sysadmin call succeeds and returns the payload;
 *   - the handler bodies still contain their queries (the guard wraps, it does
 *     not replace, the logic).
 *
 * Conventions: follow tests/unit/ops-harness-authz.test.ts — mock the postgres
 * layer and the authorization middleware so only the route's guard wiring and
 * shape are under test.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { NextRequest } from "next/server";

// ── Mocks (before route imports) ────────────────────────────────────────

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  poolQuery: (...args: unknown[]) => mockQuery(...args),
  withTransaction: vi.fn(),
}));

// Capture the options the route passes to withAuthorization so the test can
// assert the role gate, then behave like the real middleware: reject anonymous
// callers, pass authenticated ones through to the handler.
const authzCapture = vi.hoisted(() => ({
  options: undefined as Record<string, unknown> | undefined,
}));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, options: Record<string, unknown>) => {
    authzCapture.options = options;
    return async (req: NextRequest) => {
      const authHeader = req.headers.get("authorization") ?? "";
      const cookie = req.headers.get("cookie") ?? "";
      const hasIdentity = /Bearer\s+\S+/i.test(authHeader) || cookie.includes("access_token=");
      if (!hasIdentity) {
        return new Response(
          JSON.stringify({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } }),
          { status: 401, headers: { "content-type": "application/json" } },
        );
      }
      return (handler as (req: NextRequest, ctx: { auth: unknown }) => Promise<Response>)(
        req,
        { auth: { userId: "test-admin", role: "admin" } },
      );
    };
  },
}));

// withAuthorization captures options at route-module load (definition-site
// wrapping). Each route import overwrites the shared capture, so snapshot
// immediately after each import, before the next one runs. ES imports are
// hoisted, so use dynamic import() to control the order precisely.
let navGET: (req: NextRequest) => Promise<Response>;
let rulesGET: (req: NextRequest) => Promise<Response>;
let navOptions: Record<string, unknown> | undefined;
let rulesOptions: Record<string, unknown> | undefined;

beforeAll(async () => {
  ({ GET: navGET } = await import("@/app/api/admin/navigation/route"));
  navOptions = authzCapture.options;
  ({ GET: rulesGET } = await import("@/app/api/sysadmin/sentinel/rules/route"));
  rulesOptions = authzCapture.options;
});

function req(url: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost${url}`, { method: "GET", headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  authzCapture.options = undefined;
});

describe("GET /api/admin/navigation", () => {
  it("rejects an anonymous caller with 401 and never queries the database", async () => {
    const res = await navGET(req("/api/admin/navigation"));
    expect(res.status).toBe(401);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("returns the navigation payload for an authenticated admin", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ roleCode: "admin", path: "/admin/users", label: "Users", icon: "users", order: 1 }],
    });
    const res = await navGET(
      req("/api/admin/navigation", { authorization: "Bearer test-token" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ path: "/admin/users", label: "Users" });
  });

  it("passes requiredRole admin/sysadmin to the guard", () => {
    // Options are captured at route-module load (definition-site wrapping).
    expect(navOptions).toMatchObject({ requiredRole: ["admin", "sysadmin"] });
  });
});

describe("GET /api/sysadmin/sentinel/rules", () => {
  it("rejects an anonymous caller with 401 and never queries the database", async () => {
    const res = await rulesGET(req("/api/sysadmin/sentinel/rules"));
    expect(res.status).toBe(401);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("returns the rule catalog for an authenticated caller", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ rule_key: "auth_anomaly", name: "Auth anomaly", severity: "high", active: true }],
      count: 1,
    });
    const res = await rulesGET(
      req("/api/sysadmin/sentinel/rules", { authorization: "Bearer test-token" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.rules).toHaveLength(1);
  });

  it("is guarded by withAuthorization (matches sentinel siblings)", () => {
    // The rules route wraps its handler with withAuthorization at module load;
    // the anonymous 401 test above proves the guard rejects unauthenticated
    // callers. Here we pin that the guard was actually applied (options were
    // captured), matching the sentinel sibling routes.
    expect(rulesOptions).toBeDefined();
  });
});