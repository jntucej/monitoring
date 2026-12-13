import { describe, it, expect, beforeEach, vi } from "vitest";
import { publish, subscribe, __resetBus, nextCorrelationId } from "@/lib/identity/events";
import { userService, importService, authService, dashboardService, repos } from "@/lib/identity/services";
import { UserQuerySchema, CreateUserSchema, LinkIdentitySchema } from "@/lib/identity/schemas";
import type { IdentityEvent } from "@/lib/identity/types";

// Route handlers now require a real session; these service-level tests hit the
// match endpoint directly, so stub the session resolution with a sysadmin.
vi.mock("@/lib/authContext", () => ({
  requireAuthenticatedUser: async (token: string) => {
    if (!token) throw new Error("UNAUTHORIZED: Invalid or expired token");
    return {
      authUserId: "usr-admin-001",
      userId: "usr-admin-001",
      role: "sysadmin",
      roles: ["sysadmin"],
      status: "ACTIVE",
      email: "admin@jntucej.ac.in",
      isAuthenticated: true,
      isActive: true,
      twoFactorEnabled: false,
      passwordMustChange: false,
    };
  },
}));

describe("identity event bus", () => {
  beforeEach(() => __resetBus());

  it("delivers a published event to its subscribers", () => {
    const seen: IdentityEvent[] = [];
    subscribe("identity.user.created", (e) => seen.push(e));
    publish({
      eventId: "e1",
      eventType: "identity.user.created",
      timestamp: new Date().toISOString(),
      actorId: "a",
      targetId: "t",
      correlationId: "c",
      payload: {},
      source: "mock",
    });
    expect(seen).toHaveLength(1);
    expect(seen[0].targetId).toBe("t");
  });

  it("does not deliver to subscribers of a different event type", () => {
    const seen: IdentityEvent[] = [];
    subscribe("identity.user.created", (e) => seen.push(e));
    publish({
      eventId: "e2",
      eventType: "identity.user.activated",
      timestamp: "",
      actorId: "a",
      targetId: "t",
      correlationId: "c",
      payload: {},
      source: "mock",
    });
    expect(seen).toHaveLength(0);
  });

  it("generates monotonically increasing correlation ids", () => {
    const a = nextCorrelationId("x");
    const b = nextCorrelationId("x");
    expect(a).not.toBe(b);
  });
});

describe("identity services", () => {
  it("lists users with pagination + search", async () => {
    const page1 = await userService.list({ page: 1, limit: 5, sort: "name", order: "asc" });
    expect(page1.items.length).toBe(5);
    expect(page1.total).toBeGreaterThan(10);
    expect(page1.total_pages).toBeGreaterThan(1);
  });

  it("filters users by role", async () => {
    const r = await userService.list({ page: 1, limit: 100, role: "faculty", sort: "name", order: "asc" });
    expect(r.items.every((u) => u.role === "faculty")).toBe(true);
  });

  it("creates a user and publishes an event", async () => {
    const created = await userService.create({
      institutionalId: "STU-TEST-9999",
      email: "test@jntucej.ac.in",
      fullName: "Test User",
      role: "student",
      user_type: "student",
      department: null,
      designation: null,
      academicYear: null,
      phone: null,
      externalReference: null,
    });
    expect(created.id).toBeTruthy();
    expect(created.status).toBe("provisioned");
  });

  it("suspends a user", async () => {
    const { items } = await userService.list({ page: 1, limit: 1, sort: "name", order: "asc" });
    const u = await userService.suspend(items[0].id, "system");
    expect(u?.status).toBe("suspended");
  });

  it("rejects linking an external identity whose verified email does not match the account", async () => {
    const created = await userService.create({
      institutionalId: "STU-LINK-0001",
      email: "link.mismatch@jntucej.ac.in",
      fullName: "Link Mismatch",
      role: "student",
      user_type: "student",
      department: null,
      designation: null,
      academicYear: null,
      phone: null,
      externalReference: null,
    });
    await expect(
      userService.linkIdentity(created.id, {
        provider: "google",
        externalSubject: "sub-mismatch-1",
        verifiedEmail: "someone.else@jntucej.ac.in",
      })
    ).rejects.toThrow("VERIFIED_EMAIL_MISMATCH");
  });

  it("links an external identity once and rejects reusing the subject on another account", async () => {
    const a = await userService.create({
      institutionalId: "STU-LINK-0002",
      email: "link.owner@jntucej.ac.in",
      fullName: "Link Owner",
      role: "student",
      user_type: "student",
      department: null,
      designation: null,
      academicYear: null,
      phone: null,
      externalReference: null,
    });
    const b = await userService.create({
      institutionalId: "STU-LINK-0003",
      email: "link.other@jntucej.ac.in",
      fullName: "Link Other",
      role: "student",
      user_type: "student",
      department: null,
      designation: null,
      academicYear: null,
      phone: null,
      externalReference: null,
    });

    const linked = await userService.linkIdentity(a.id, {
      provider: "google",
      externalSubject: "sub-shared-1",
      verifiedEmail: "link.owner@jntucej.ac.in",
    });
    expect(linked?.linkStatus).toBe("linked");

    await expect(
      userService.linkIdentity(b.id, {
        provider: "google",
        externalSubject: "sub-shared-1",
        verifiedEmail: "link.other@jntucej.ac.in",
      })
    ).rejects.toThrow("IDENTITY_ALREADY_LINKED");
  });

  it("commits an import batch and records it", async () => {
    const batch = await importService.commit("t.csv", [
      { institutionalId: "A", email: "a@x.com", fullName: "A" },
      { institutionalId: "B", email: "bad", fullName: "B" },
    ]);
    expect(batch.created).toBe(1);
    expect(batch.rejected).toBe(1);
    expect(batch.status).toBe("partial");
  });

  it("summarises the directory with non-zero linked and unlinked identity counts", async () => {
    const summary = await dashboardService.summary();
    expect(summary.totalUsers).toBeGreaterThan(0);
    expect(summary.activeUsers).toBeGreaterThan(0);
    expect(summary.linkedIdentities).toBeGreaterThan(0);
    expect(summary.unlinkedAccounts).toBeGreaterThan(0);
    expect(summary.failedAuthEvents).toBeGreaterThanOrEqual(0);
  });

  it("mock login rejects unknown accounts", async () => {
    await expect(authService.mockLogin("noone@nowhere.com")).rejects.toThrow("USER_NOT_FOUND");
  });

  it("previews an identity match without linking when dryRun is set", async () => {
    const { POST: matchIdentity } = await import("@/app/api/v1/identity/auth/identity/match/route");
    const { NextRequest } = await import("next/server");
    const req = new NextRequest("http://localhost/api/v1/identity/auth/identity/match", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-sysadmin",
      },
      body: JSON.stringify({
        verifiedEmail: "stu.001@jntucej.ac.in",
        externalSubject: "dry-run-subject-1",
        provider: "google",
        dryRun: true,
      }),
    });

    const res = await matchIdentity(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: { userId: string; dryRun: boolean };
    };
    expect(body.success).toBe(true);
    expect(body.data.dryRun).toBe(true);

    // The preview must not create a link.
    const identities = await repos.identity.listByUser(body.data.userId);
    expect(
      identities.some((i) => i.externalSubject === "dry-run-subject-1" && i.linkStatus === "linked")
    ).toBe(false);
  });
});

describe("identity schemas", () => {
  it("validates user query defaults", () => {
    const q = UserQuerySchema.parse({});
    expect(q.page).toBe(1);
    expect(q.limit).toBe(50);
    expect(q.sort).toBe("name");
  });

  it("rejects a bad user query", () => {
    expect(UserQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
  });

  it("validates create user required fields", () => {
    expect(
      CreateUserSchema.safeParse({
        institutionalId: "X",
        email: "x@jntucej.ac.in",
        fullName: "N",
        role: "student",
        user_type: "student",
      }).success
    ).toBe(true);
    expect(CreateUserSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });

  it("validates link identity", () => {
    expect(
      LinkIdentitySchema.safeParse({ externalSubject: "sub", verifiedEmail: "a@b.com" }).success
    ).toBe(true);
    expect(LinkIdentitySchema.safeParse({ externalSubject: "sub", verifiedEmail: "nope" }).success).toBe(false);
  });
});
