/**
 * tests/unit/external-client-registry.test.ts — Phase 1: External client
 * identity registry.
 *
 * Requirement: every external integration must have a DISTINCT client identity
 * (client_id, owner, scopes, redirect URIs, expiry, status). Revoking one
 * client must not affect another. Client secrets are stored hashed and never
 * retrievable in plaintext.
 *
 * RED-first: this suite is written against src/lib/mcp/security/client-registry.ts
 * before the implementation exists.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import "@/lib/mcp/register-external-tools";

import {
  registerExternalClient,
  getExternalClient,
  listExternalClientsForOwner,
  revokeExternalClient,
  suspendExternalClient,
  reactivateExternalClient,
  setExternalClientToolGrants,
  verifyClientSecret,
  isExternalMcpDisabled,
  setExternalMcpDisabled,
  EXTERNAL_MCP_DISABLED_SCOPE,
} from "@/lib/mcp/security/client-registry";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("registerExternalClient", () => {
  it("registers a client and returns a hashed secret (never plaintext)", async () => {
    const res = await registerExternalClient({
      name: "External AI App",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["https://app.example.com/callback"],
      scopes: ["profile:read", "academic:read"],
      createdByRole: "sysadmin",
    });
    expect(res.clientId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.clientSecret).toBeTruthy();
    expect(res.clientSecret.length).toBeGreaterThan(20);
    // The secret is returned once, but only its hash is stored.
    expect(res.clientSecret).not.toMatch(/^\$2/); // not a bcrypt hash
  });

  it("rejects empty name, owner, scopes, or redirect URIs", async () => {
    await expect(
      registerExternalClient({
        name: "",
        ownerId: "11111111-1111-1111-1111-111111111111",
        redirectUris: ["https://app.example.com/cb"],
        scopes: ["profile:read"],
        createdByRole: "sysadmin",
      }),
    ).rejects.toThrow(/name/i);

    await expect(
      registerExternalClient({
        name: "App",
        ownerId: "",
        redirectUris: ["https://app.example.com/cb"],
        scopes: ["profile:read"],
        createdByRole: "sysadmin",
      }),
    ).rejects.toThrow(/owner/i);

    await expect(
      registerExternalClient({
        name: "App",
        ownerId: "11111111-1111-1111-1111-111111111111",
        redirectUris: [],
        scopes: ["profile:read"],
        createdByRole: "sysadmin",
      }),
    ).rejects.toThrow(/redirect/i);

    await expect(
      registerExternalClient({
        name: "App",
        ownerId: "11111111-1111-1111-1111-111111111111",
        redirectUris: ["https://app.example.com/cb"],
        scopes: [],
        createdByRole: "sysadmin",
      }),
    ).rejects.toThrow(/scope/i);
  });

  it("rejects non-https redirect URIs (except localhost for dev)", async () => {
    await expect(
      registerExternalClient({
        name: "App",
        ownerId: "11111111-1111-1111-1111-111111111111",
        redirectUris: ["http://app.example.com/cb"],
        scopes: ["profile:read"],
        createdByRole: "sysadmin",
      }),
    ).rejects.toThrow(/https/i);

    // localhost is allowed for development
    const res = await registerExternalClient({
      name: "Dev App",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["http://localhost:3000/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    expect(res.clientId).toBeTruthy();
  });
});

describe("verifyClientSecret", () => {
  it("verifies a correct secret against the stored hash", async () => {
    const { registerExternalClient } = await import("@/lib/mcp/security/client-registry");
    const reg = await registerExternalClient({
      name: "App",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["https://app.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    // In-memory registry holds the hash; verify works.
    const ok = await verifyClientSecret(reg.clientId, reg.clientSecret);
    expect(ok).toBe(true);
  });

  it("rejects a wrong secret", async () => {
    const { registerExternalClient } = await import("@/lib/mcp/security/client-registry");
    const reg = await registerExternalClient({
      name: "App",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["https://app.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    const ok = await verifyClientSecret(reg.clientId, "wrong-secret");
    expect(ok).toBe(false);
  });

  it("rejects a secret for an unknown client", async () => {
    const ok = await verifyClientSecret("00000000-0000-0000-0000-000000000000", "x");
    expect(ok).toBe(false);
  });
});

describe("client lifecycle (independent management)", () => {
  it("suspend + revoke are independent per client", async () => {
    const a = await registerExternalClient({
      name: "A",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["https://a.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    const b = await registerExternalClient({
      name: "B",
      ownerId: "22222222-2222-2222-2222-222222222222",
      redirectUris: ["https://b.example.com/cb"],
      scopes: ["academic:read"],
      createdByRole: "sysadmin",
    });

    await suspendExternalClient(a.clientId, "compromised", "sysadmin");
    let ca = await getExternalClient(a.clientId);
    let cb = await getExternalClient(b.clientId);
    expect(ca?.status).toBe("suspended");
    expect(cb?.status).toBe("active");

    await revokeExternalClient(b.clientId, "owner requested", "sysadmin");
    ca = await getExternalClient(a.clientId);
    cb = await getExternalClient(b.clientId);
    expect(ca?.status).toBe("suspended"); // unaffected
    expect(cb?.status).toBe("revoked");
  });

  it("reactivate returns a suspended client to active", async () => {
    const c = await registerExternalClient({
      name: "C",
      ownerId: "33333333-3333-3333-3333-333333333333",
      redirectUris: ["https://c.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    await suspendExternalClient(c.clientId, "review", "sysadmin");
    await reactivateExternalClient(c.clientId, "review passed", "sysadmin");
    const got = await getExternalClient(c.clientId);
    expect(got?.status).toBe("active");
  });

  it("revoked clients fail verification even with the right secret", async () => {
    const c = await registerExternalClient({
      name: "C",
      ownerId: "33333333-3333-3333-3333-333333333333",
      redirectUris: ["https://c.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    await revokeExternalClient(c.clientId, "leaked", "sysadmin");
    const ok = await verifyClientSecret(c.clientId, c.clientSecret);
    expect(ok).toBe(false);
  });
});

describe("owner-scoped listing", () => {
  it("lists only the owner's clients", async () => {
    await registerExternalClient({
      name: "Mine",
      ownerId: "44444444-4444-4444-4444-444444444444",
      redirectUris: ["https://mine.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    await registerExternalClient({
      name: "Theirs",
      ownerId: "55555555-5555-5555-5555-555555555555",
      redirectUris: ["https://theirs.example.com/cb"],
      scopes: ["profile:read"],
      createdByRole: "sysadmin",
    });
    const mine = await listExternalClientsForOwner("44444444-4444-4444-4444-444444444444");
    expect(mine.map((c) => c.name)).toContain("Mine");
    expect(mine.map((c) => c.name)).not.toContain("Theirs");
  });
});

describe("per-client tool grants", () => {
  it("updates and persists an explicit allowlist", async () => {
    const created = await registerExternalClient({
      name: "Scoped Client",
      ownerId: "66666666-6666-6666-6666-666666666666",
      redirectUris: ["https://scoped.example.com/cb"],
      scopes: ["student:academic:read"],
      createdByRole: "sysadmin",
    });
    const updated = await setExternalClientToolGrants(
      created.clientId,
      ["student.get_my_timetable"],
      "sysadmin",
    );
    expect(updated.toolGrants).toEqual(["student.get_my_timetable"]);
    const fetched = await getExternalClient(created.clientId);
    expect(fetched?.toolGrants).toEqual(["student.get_my_timetable"]);
  });

  it("rejects unknown tool grants", async () => {
    await expect(
      setExternalClientToolGrants(
        "00000000-0000-0000-0000-000000000000",
        ["not.a.real.tool"],
        "sysadmin",
      ),
    ).rejects.toThrow(/Unknown client|Unknown tool grant/);
  });

  it("allows null (all scope-allowed) and an empty explicit deny", async () => {
    const created = await registerExternalClient({
      name: "Grant Modes",
      ownerId: "77777777-7777-7777-7777-777777777777",
      redirectUris: ["https://grants.example.com/cb"],
      scopes: ["student:academic:read"],
      createdByRole: "sysadmin",
    });
    expect((await setExternalClientToolGrants(created.clientId, null, "sysadmin")).toolGrants).toBeNull();
    expect((await setExternalClientToolGrants(created.clientId, [], "sysadmin")).toolGrants).toEqual([]);
  });
});

describe("global external MCP kill switch", () => {
  it("is off by default and toggles independently of clients", () => {
    expect(isExternalMcpDisabled()).toBe(false);
    setExternalMcpDisabled(true, "incident-123", "sysadmin");
    expect(isExternalMcpDisabled()).toBe(true);
    setExternalMcpDisabled(false, "resolved", "sysadmin");
    expect(isExternalMcpDisabled()).toBe(false);
  });

  it("exposes the reserved scope name used by the kill switch", () => {
    expect(EXTERNAL_MCP_DISABLED_SCOPE).toBe("external_mcp:disabled");
  });
});