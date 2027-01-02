/**
 * tests/unit/external-security-persistence.test.ts — proves the DB persistence
 * wiring is correct: hooks are installed, writes go to the right tables with
 * the right columns, failures are recorded (not swallowed silently), and
 * hydration reads clients back.
 *
 * RED-first: written against src/lib/mcp/security/persistence.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

const queryMock = vi.fn(async () => ({ rows: [] }));
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => queryMock(...args),
  poolQuery: (...args: unknown[]) => queryMock(...args),
}));

import "@/lib/mcp/register-external-tools";

import {
  installSecurityPersistence,
  loadPersistedClients,
  __resetSecurityPersistenceForTests,
} from "@/lib/mcp/security/persistence";
import {
  registerExternalClient,
  setExternalClientToolGrants,
  getExternalClient,
  __resetClientRegistryForTests,
} from "@/lib/mcp/security/client-registry";
import {
  appendAuditRecord,
  getAuditRecords,
  resetAuditTrailForTests,
} from "@/lib/mcp/security/audit-trail";
import {
  getSecurityMetricsSnapshot,
  resetSecurityMetricsForTests,
} from "@/lib/mcp/security/telemetry";

beforeEach(() => {
  __resetSecurityPersistenceForTests();
  __resetClientRegistryForTests();
  resetAuditTrailForTests();
  resetSecurityMetricsForTests();
  queryMock.mockClear();
  queryMock.mockResolvedValue({ rows: [] });
});

describe("installSecurityPersistence", () => {
  it("is idempotent — second call returns false", () => {
    const first = installSecurityPersistence();
    const second = installSecurityPersistence();
    expect(first).toBe(true);
    expect(second).toBe(false);
  });
});

describe("client persistence hook", () => {
  it("writes a registered client to external_mcp_clients", async () => {
    installSecurityPersistence();
    await registerExternalClient({
      name: "Persisted App",
      ownerId: "11111111-1111-1111-1111-111111111111",
      redirectUris: ["https://app.example.com/cb"],
      scopes: ["academic:read"],
      createdByRole: "sysadmin",
    });

    // The hook fired an INSERT into external_mcp_clients.
    const clientInsert = queryMock.mock.calls.find(
      (call) => typeof call[0] === "string" && call[0].includes("external_mcp_clients"),
    );
    expect(clientInsert).toBeDefined();
    // The secret hash (not plaintext) is what gets written.
    const params = clientInsert![1] as unknown[];
    expect(params.some((p) => typeof p === "string" && (p as string).startsWith("cejs_"))).toBe(false);
    expect(String(clientInsert![0])).toContain("tool_grants");
    expect(params).toContain("null");
  });

  it("persists per-client tool grants", async () => {
    installSecurityPersistence();
    const created = await registerExternalClient({
      name: "Grant App",
      ownerId: "88888888-8888-8888-8888-888888888888",
      redirectUris: ["https://grants.example.com/cb"],
      scopes: ["student:academic:read"],
      createdByRole: "sysadmin",
    });
    await setExternalClientToolGrants(
      created.clientId,
      ["student.get_my_timetable"],
      "sysadmin",
    );
    const update = queryMock.mock.calls.at(-1);
    expect(update).toBeDefined();
    expect(String(update![0])).toContain("tool_grants = EXCLUDED.tool_grants");
    expect(update![1]).toContainEqual(JSON.stringify(["student.get_my_timetable"]));
    expect((await getExternalClient(created.clientId))?.toolGrants).toEqual([
      "student.get_my_timetable",
    ]);
  });

  it("records an audit-write failure when the DB write throws", async () => {
    installSecurityPersistence();
    queryMock.mockRejectedValue(new Error("db down"));
    await registerExternalClient({
      name: "Fail App",
      ownerId: "22222222-2222-2222-2222-222222222222",
      redirectUris: ["https://fail.example.com/cb"],
      scopes: ["academic:read"],
      createdByRole: "sysadmin",
    });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.audit_write_failures_total).toBeGreaterThan(0);
  });
});

describe("audit persistence hook", () => {
  it("writes an audit record to external_mcp_audit with the hash chain", async () => {
    installSecurityPersistence();
    await appendAuditRecord({
      eventType: "mcp.tool.invoked",
      clientId: "c-1",
      userId: "u-1",
      tool: "academic.get_my_profile",
      resourceCategory: "academic",
      authorization: "allowed",
      recordsReturned: 1,
      durationMs: 10,
      correlationId: "corr-1",
    });

    const auditInsert = queryMock.mock.calls.find(
      (call) => typeof call[0] === "string" && call[0].includes("external_mcp_audit"),
    );
    expect(auditInsert).toBeDefined();
    const params = auditInsert![1] as unknown[];
    // The hash and previousHash are persisted (integrity).
    expect(params.some((p) => typeof p === "string" && (p as string).length === 64)).toBe(true);
  });

  it("records a failure when the audit DB write throws", async () => {
    installSecurityPersistence();
    queryMock.mockRejectedValue(new Error("db down"));
    await appendAuditRecord({
      eventType: "mcp.tool.invoked",
      clientId: "c-1",
      userId: "u-1",
      tool: "academic.get_my_profile",
      resourceCategory: "academic",
      authorization: "allowed",
      recordsReturned: 1,
      durationMs: 10,
      correlationId: "corr-2",
    });
    const snap = getSecurityMetricsSnapshot();
    expect(snap.audit_write_failures_total).toBeGreaterThan(0);
  });
});

describe("loadPersistedClients", () => {
  it("hydrates clients from DB rows into the registry", async () => {
    installSecurityPersistence();
    queryMock.mockResolvedValue({
      rows: [
        {
          client_id: "33333333-3333-3333-3333-333333333333",
          name: "Hydrated App",
          owner_id: "33333333-3333-3333-3333-333333333333",
          redirect_uris: ["https://hydrated.example.com/cb"],
          scopes: ["academic:read"],
          status: "active",
          created_at: "2026-01-01T00:00:00.000Z",
          expires_at: null,
          last_activity_at: null,
          secret_hash: "abc123hash",
          status_reason: null,
          status_changed_at: null,
          status_changed_by: null,
        },
      ],
    });

    const count = await loadPersistedClients();
    expect(count).toBe(1);
    const client = await getExternalClient("33333333-3333-3333-3333-333333333333");
    expect(client).not.toBeNull();
    expect(client!.name).toBe("Hydrated App");
    expect(client!.scopes).toEqual(["academic:read"]);
  });

  it("returns 0 when the DB is unreachable (best-effort)", async () => {
    installSecurityPersistence();
    queryMock.mockRejectedValue(new Error("db down"));
    const count = await loadPersistedClients();
    expect(count).toBe(0);
  });
});