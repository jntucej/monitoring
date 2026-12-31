/**
 * Server-side authorization for the identity module.
 *
 * Two layers are covered here:
 *   1. the pure grant table (`iam-policy.ts`) — who has which capability;
 *   2. the route guard (`withIamAuth`) — what a caller actually gets when they
 *      hit an identity endpoint without a session or without the capability.
 *
 * The route layer is the one that matters: the console's AuthGuard and hidden
 * nav links are UX only, so these tests call the handlers directly, exactly
 * like an attacker bypassing the UI would.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Hoisted so the module factory below can see it.
const { SESSION_ROLES } = vi.hoisted(() => ({
  SESSION_ROLES: {
    "tok-sysadmin": "sysadmin",
    "tok-admin": "admin",
    "tok-principal": "principal",
    "tok-hod": "hod",
    "tok-faculty": "faculty",
    "tok-staff": "staff",
    "tok-student": "student",
  } as Record<string, string>,
}));

vi.mock("@/lib/authContext", () => ({
  requireAuthenticatedUser: async (token: string) => {
    const role = SESSION_ROLES[token];
    if (!role) throw new Error("UNAUTHORIZED: Invalid or expired token");
    return {
      authUserId: `usr-${role}`,
      userId: `usr-${role}`,
      role,
      roles: [role],
      status: "ACTIVE",
      email: `${role}@jntucej.ac.in`,
      isAuthenticated: true,
      isActive: true,
      twoFactorEnabled: false,
      passwordMustChange: false,
    };
  },
}));

import {
  IAM_ROLE_GRANTS,
  IAM_PERMISSIONS,
  hasIamPermission,
  iamPermissionsFor,
  canOpenIdentityPage,
} from "@/lib/identity/iam-policy";
import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import { ROLES } from "@/lib/roles";

const TOKEN = {
  sysadmin: "tok-sysadmin",
  admin: "tok-admin",
  principal: "tok-principal",
  hod: "tok-hod",
  faculty: "tok-faculty",
  staff: "tok-staff",
  student: "tok-student",
} as const;

function req(url: string, token?: string, init: RequestInit = {}): NextRequest {
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  return new NextRequest(url, { ...init, headers });
}

/** The permission matrix the IAM spec requires, written out independently. */
const EXPECTED_ADMIN_GRANTS = [
  "view_users",
  "manage_users",
  "provision_users",
  "manage_imports",
  "view_sessions",
  "view_audit",
  "view_providers",
  "manage_sso",
  "diagnostics",
  "manage_settings",
].sort();

describe("IAM permission policy", () => {
  it("registers every institutional role, without adding one", () => {
    expect(Object.keys(IAM_ROLE_GRANTS).sort()).toEqual(Object.values(ROLES).sort());
    expect(Object.values(ROLES)).not.toContain("iam_admin");
    expect(Object.values(ROLES)).not.toContain("identity_admin");
  });

  it("gives sysadmin the full capability set", () => {
    expect(iamPermissionsFor("sysadmin")).toEqual(IAM_PERMISSIONS);
  });

  it("gives admin exactly the restricted set in the matrix", () => {
    expect([...iamPermissionsFor("admin")].sort()).toEqual(EXPECTED_ADMIN_GRANTS);
  });

  it("withholds role/permission authoring, session revocation, and audit-export from admin", () => {
    for (const denied of [
      "manage_roles",
      "manage_permissions",
      "revoke_sessions",
      "export_audit",
    ] as const) {
      expect(hasIamPermission("admin", denied)).toBe(false);
    }
  });

  it("grants admin provider/SSO/diagnostics/settings after the SSO console change", () => {
    for (const granted of [
      "view_providers",
      "manage_sso",
      "diagnostics",
      "manage_settings",
    ] as const) {
      expect(hasIamPermission("admin", granted)).toBe(true);
    }
  });

  it.each(["principal", "hod", "faculty", "staff", "student", "operator"] as const)(
    "leaves %s with no identity capability",
    (role) => {
      expect(iamPermissionsFor(role)).toEqual([]);
      expect(hasIamPermission(role, "view_users")).toBe(false);
    }
  );

  it("treats unknown and missing roles as unprivileged", () => {
    expect(iamPermissionsFor(undefined)).toEqual([]);
    expect(iamPermissionsFor(null)).toEqual([]);
    expect(iamPermissionsFor("not-a-role")).toEqual([]);
  });

  it("hides sysadmin-only pages from admin but keeps the shared ones", () => {
    expect(canOpenIdentityPage("admin", "/identity/users")).toBe(true);
    expect(canOpenIdentityPage("admin", "/identity/audit")).toBe(true);
    expect(canOpenIdentityPage("admin", "/identity/roles")).toBe(false);
    expect(canOpenIdentityPage("admin", "/identity/providers")).toBe(true);
    expect(canOpenIdentityPage("admin", "/identity/sso")).toBe(true);
    expect(canOpenIdentityPage("admin", "/identity/settings")).toBe(true);
    expect(canOpenIdentityPage("sysadmin", "/identity/roles")).toBe(true);
  });
});

describe("withIamAuth", () => {
  const handler = vi.fn(async (_req: NextRequest, _ctx: unknown, actor: { role: string }) => {
    return new Response(JSON.stringify({ success: true, actor: actor.role }), { status: 200 });
  });
  const guarded = withIamAuth("view_users", handler as never);

  beforeEach(() => {
    handler.mockClear();
  });

  it("401s without a session and never reaches the handler", async () => {
    const res = await guarded(req("http://x/api/v1/identity/users"));
    expect(res.status).toBe(401);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("UNAUTHORIZED");
    expect(handler).not.toHaveBeenCalled();
  });

  it("401s on an unknown token", async () => {
    const res = await guarded(req("http://x/api/v1/identity/users", "tok-garbage"));
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("403s for a role with no identity grant", async () => {
    const res = await guarded(req("http://x/api/v1/identity/users", TOKEN.student));
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("FORBIDDEN");
    expect(body.error.message).toContain("view_users");
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes the resolved actor to an authorized handler", async () => {
    const res = await guarded(req("http://x/api/v1/identity/users", TOKEN.sysadmin), {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
    const actor = handler.mock.calls[0][2] as unknown as { role: string; userId: string };
    expect(actor.role).toBe("sysadmin");
    expect(actor.userId).toBe("usr-sysadmin");
  });

  it("accepts the access_token cookie the console actually sends", async () => {
    const r = new NextRequest("http://x/api/v1/identity/users", {
      headers: { cookie: `access_token=${TOKEN.sysadmin}` },
    });
    const res = await guarded(r);
    expect(res.status).toBe(200);
  });

  it("treats a null permission as authentication only", async () => {
    const selfOnly = withIamAuth(null, handler as never);
    expect((await selfOnly(req("http://x/api/v1/identity/auth/session", TOKEN.student))).status).toBe(200);
    expect((await selfOnly(req("http://x/api/v1/identity/auth/session"))).status).toBe(401);
  });
});

describe("identity route authorization", () => {
  it("allows admin to list users", async () => {
    const { GET } = await import("@/app/api/v1/identity/users/route");
    const res = await GET(req("http://x/api/v1/identity/users", TOKEN.admin) as never, {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
  });

  it("allows admin to read the audit feed but not export it", async () => {
    const events = await import("@/app/api/v1/identity/audit/events/route");
    const eventsRes = await events.GET(req("http://x/api/v1/identity/audit/events", TOKEN.admin) as never, {
      params: Promise.resolve({}),
    });
    expect(eventsRes.status).toBe(200);

    const exp = await import("@/app/api/v1/identity/audit/export/route");
    const expRes = await exp.GET(req("http://x/api/v1/identity/audit/export", TOKEN.admin) as never, {
      params: Promise.resolve({}),
    });
    expect(expRes.status).toBe(403);
  });

  it("denies admin role authoring, but allows SSO/identity settings after the SSO console change", async () => {
    const roles = await import("@/app/api/v1/identity/roles/route");
    const createRes = await roles.POST(
      req("http://x/api/v1/identity/roles", TOKEN.admin, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Temp", roleKey: "temp-role" }),
      }) as never,
      { params: Promise.resolve({}) }
    );
    expect(createRes.status).toBe(403);

    const settings = await import("@/app/api/v1/identity/settings/route");
    const settingsRes = await settings.GET(
      req("http://x/api/v1/identity/settings", TOKEN.admin) as never,
      { params: Promise.resolve({}) }
    );
    expect(settingsRes.status).toBe(200);
  });

  it("allows sysadmin the same endpoints admin is denied", async () => {
    const roles = await import("@/app/api/v1/identity/roles/route");
    const createRes = await roles.POST(
      req("http://x/api/v1/identity/roles", TOKEN.sysadmin, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Temp", roleKey: "temp-role" }),
      }) as never,
      { params: Promise.resolve({}) }
    );
    expect(createRes.status).toBe(201);

    const settings = await import("@/app/api/v1/identity/settings/route");
    const settingsRes = await settings.GET(
      req("http://x/api/v1/identity/settings", TOKEN.sysadmin) as never,
      { params: Promise.resolve({}) }
    );
    expect(settingsRes.status).toBe(200);

    const providers = await import("@/app/api/v1/identity/providers/route");
    const providersRes = await providers.GET(
      req("http://x/api/v1/identity/providers", TOKEN.sysadmin) as never,
      { params: Promise.resolve({}) }
    );
    expect(providersRes.status).toBe(200);
  });

  it.each(["principal", "hod", "faculty", "staff", "student"] as const)(
    "denies %s across the identity API",
    async (role) => {
      const users = await import("@/app/api/v1/identity/users/route");
      const summary = await import("@/app/api/v1/identity/dashboard/summary/route");
      const ctx = { params: Promise.resolve({}) };
      expect((await users.GET(req("http://x/api/v1/identity/users", TOKEN[role]) as never, ctx)).status).toBe(403);
      expect(
        (await summary.GET(req("http://x/api/v1/identity/dashboard/summary", TOKEN[role]) as never, ctx)).status
      ).toBe(403);
    }
  );

  it("requires a session on the pre-auth session endpoint", async () => {
    const session = await import("@/app/api/v1/identity/auth/session/route");
    const ctx = { params: Promise.resolve({}) };
    expect((await session.GET(req("http://x/api/v1/identity/auth/session") as never, ctx)).status).toBe(401);
    expect(
      (await session.GET(req("http://x/api/v1/identity/auth/session", TOKEN.admin) as never, ctx)).status
    ).toBe(200);
  });

  it("leaves mock login reachable without a session", async () => {
    // The mock login endpoint is the way in — it must stay unauthenticated.
    const mod = await import("@/app/api/v1/identity/auth/login/mock/route");
    expect(Object.keys(mod)).toContain("POST");
  });
});

describe("withIamMutation (CSRF on state-changing identity routes)", () => {
  const calls: unknown[][] = [];
  const handler = vi.fn(async (...args: unknown[]) => {
    calls.push(args);
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  });
  const lastActor = () => (calls.length ? calls[calls.length - 1][2] : undefined);
  beforeEach(() => {
    handler.mockClear();
    calls.length = 0;
  });

  function csReq(url: string, token: string, fetchSite: string | null): NextRequest {
    const headers = new Headers({ authorization: `Bearer ${token}` });
    if (fetchSite) headers.set("sec-fetch-site", fetchSite);
    return new NextRequest(url, { method: "POST", headers });
  }

  it("blocks a cross-site POST even when the session + IAM grant are valid", async () => {
    const guarded = withIamMutation("manage_users", handler as never);
    const res = await guarded(csReq("http://x/api/v1/identity/users/abc", TOKEN.sysadmin, "cross-site") as never, {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("FORBIDDEN");
    expect(handler).not.toHaveBeenCalled();
  });

  it("still 403s a cross-site POST from a role with no IAM grant (capability check first)", async () => {
    const guarded = withIamMutation("manage_roles", handler as never);
    const res = await guarded(csReq("http://x/api/v1/identity/roles", TOKEN.student, "cross-site") as never, {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("lets a same-origin POST through to the handler with the resolved actor", async () => {
    const guarded = withIamMutation("manage_users", handler as never);
    const res = await guarded(csReq("http://x/api/v1/identity/users/abc", TOKEN.sysadmin, "same-origin") as never, {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
    expect((lastActor() as { role: string })?.role).toBe("sysadmin");
  });

  it("lets a no-fetch-site POST through (default-allow, matching the module's session model)", async () => {
    const guarded = withIamMutation("manage_users", handler as never);
    const res = await guarded(csReq("http://x/api/v1/identity/users/abc", TOKEN.sysadmin, null) as never, {
      params: Promise.resolve({}),
    });
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does NOT apply the CSRF block to GET requests on a mutation-guarded route", async () => {
    const guarded = withIamMutation("view_users", handler as never);
    const get = new NextRequest("http://x/api/v1/identity/users", {
      headers: { authorization: `Bearer ${TOKEN.sysadmin}` },
    });
    const res = await guarded(get as never, { params: Promise.resolve({}) });
    expect(res.status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
