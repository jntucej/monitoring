/**
 * tests/unit/external-security-pipeline-integration.test.ts — proves the
 * security pipeline is wired into the ACTUAL MCP tool dispatch path
 * (server-factory.ts), not just tested in isolation.
 *
 * NON-VACUOUS: this test asserts BOTH directions —
 *   - with a valid client context the request is ALLOWED and the handler runs;
 *   - with a null/revoked client context the request is DENIED and the handler
 *     does NOT run (fail-closed).
 * A test that only accepts "denied" as a valid outcome would pass even if every
 * request were denied, so both directions are required.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import "@/lib/mcp/register-external-tools";
import { createExternalMcpServer, type ExternalMcpClientContext } from "@/lib/mcp/server-factory";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";
import { getAuditRecords, resetAuditTrailForTests } from "@/lib/mcp/security/audit-trail";
import { getSecurityMetricsSnapshot, resetSecurityMetricsForTests } from "@/lib/mcp/security/telemetry";
import { resetDlpStateForTests } from "@/lib/mcp/security/dlp";
import type { AuthContext } from "@/lib/authContext";

function testAuth(): AuthContext {
  return {
    authUserId: "u-1",
    userId: "u-1",
    role: "student",
    roles: ["student"],
    status: "ACTIVE",
    email: "student@cej.in",
    isAuthenticated: true,
    isActive: true,
    twoFactorEnabled: false,
    passwordMustChange: false,
  };
}

// A valid client context for a student invoking an academic self-read tool.
const VALID_CLIENT: ExternalMcpClientContext = {
  clientId: "11111111-1111-1111-1111-111111111111",
  clientScopes: ["student:academic:read"],
  clientStatus: "active",
};

async function invokeTool(
  server: ReturnType<typeof createExternalMcpServer>,
  toolName: string,
  args: Record<string, unknown> = {},
): Promise<{ content: Array<{ type: string; text: string }>; isError?: boolean }> {
  const reg = (server as unknown as {
    _registeredTools: Record<
      string,
      { handler: (args: unknown, extra?: unknown) => Promise<unknown> }
    >;
  })._registeredTools;
  const entry = reg[toolName];
  if (!entry) throw new Error(`Tool ${toolName} not registered`);
  return (await entry.handler(args, {})) as {
    content: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
}

beforeEach(() => {
  resetSecurityMetricsForTests();
  resetAuditTrailForTests();
  resetDlpStateForTests();
  vi.clearAllMocks();
});

describe("server-factory wires the security pipeline into tool dispatch", () => {
  it("ALLOWED: a valid client context reaches the handler and is audited", async () => {
    const server = createExternalMcpServer(testAuth(), VALID_CLIENT);
    const tools = getExternalReadOnlyTools();
    // Pick an academic self-read tool the student role family can invoke.
    const tool = tools.find((t) => t.name === "academic.get_my_profile");
    expect(tool).toBeDefined();

    const result = await invokeTool(server, tool!.name, {});

    // The handler must have run (not denied).
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0].text);
    // The real handler returns the student context; it must not be a denial.
    expect(payload.error).toBeUndefined();

    // An audit record for an ALLOWED invocation must exist.
    const audits = await getAuditRecords();
    const allowed = audits.filter(
      (a) => a.tool === tool!.name && a.authorization === "allowed",
    );
    expect(allowed.length).toBeGreaterThan(0);

    // Telemetry must have counted the tool invocation.
    const snap = getSecurityMetricsSnapshot();
    expect(snap.tool_invocations_total).toBeGreaterThan(0);
  });

  it("DENIED (fail-closed): a null client context denies and never reaches the handler", async () => {
    // No client context => clientId null => pipeline must deny.
    const server = createExternalMcpServer(testAuth(), null);
    const tools = getExternalReadOnlyTools();
    const tool = tools.find((t) => t.name === "academic.get_my_profile");
    expect(tool).toBeDefined();

    const result = await invokeTool(server, tool!.name, {});

    expect(result.isError).toBe(true);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.error).toContain("missing_client_identity");

    // The audit record must be a DENIAL, and no tool invocation counted.
    const audits = await getAuditRecords();
    const denied = audits.filter(
      (a) => a.tool === tool!.name && a.authorization === "denied",
    );
    expect(denied.length).toBeGreaterThan(0);
    const snap = getSecurityMetricsSnapshot();
    expect(snap.tool_invocations_total).toBe(0);
  });

  it("denies a role outside the tool family even with valid scopes", async () => {
    const denied = createExternalMcpServer(testAuth(), {
      ...VALID_CLIENT,
      clientScopes: ["faculty:read"],
    });
    const reg = (denied as unknown as { _registeredTools: Record<string, { enabled: boolean }> })._registeredTools;
    expect(reg["student.get_my_profile"]?.enabled).toBe(false);
    expect(reg["academic.get_my_profile"]?.enabled).toBe(false);
  });

  it("registers eligible tools enabled and ineligible tools disabled", async () => {
    const server = createExternalMcpServer(testAuth(), VALID_CLIENT);
    const reg = (server as unknown as { _registeredTools: Record<string, { enabled: boolean }> })._registeredTools;
    expect(reg["academic.get_my_profile"]?.enabled).toBe(true);
    expect(reg["student.get_my_profile"]?.enabled).toBe(true);
    expect(reg["faculty.get_my_profile"]?.enabled).toBe(false);
  });

  it("DENIED: a revoked client context denies even with valid scopes", async () => {
    const server = createExternalMcpServer(testAuth(), {
      ...VALID_CLIENT,
      clientStatus: "revoked",
    });
    const tools = getExternalReadOnlyTools();
    const tool = tools.find((t) => t.name === "academic.get_my_profile");

    const result = await invokeTool(server, tool!.name, {});

    expect(result.isError).toBe(true);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.error).toContain("client_revoked");
  });

  it("DENIED: a role outside the tool family denies even with valid scopes", async () => {
    // A staff caller invoking a faculty tool: scope present but family mismatch.
    const staffAuth: AuthContext = { ...testAuth(), role: "staff", roles: ["staff"] };
    const server = createExternalMcpServer(staffAuth, {
      clientId: VALID_CLIENT.clientId,
      clientScopes: ["faculty:read"],
      clientStatus: "active",
    });
    const tool = getExternalReadOnlyTools().find((t) => t.name === "faculty.get_my_profile");

    const result = await invokeTool(server, tool!.name, {});

    expect(result.isError).toBe(true);
    const payload = JSON.parse(result.content[0].text);
    expect(payload.error).toContain("role_not_in_tool_family");
  });
});