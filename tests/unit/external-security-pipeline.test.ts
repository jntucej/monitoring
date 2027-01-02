/**
 * tests/unit/external-security-pipeline.test.ts — Integration of the six
 * security layers into the external MCP gateway request path.
 *
 * Requirement: every external request passes through the full pipeline in
 * order — kill switch → client identity → client status → user status →
 * tool registration → role family → scope → DLP → handler → audit →
 * telemetry. A denied request produces NO business-state mutation and NO
 * tool handler invocation. Every request (allowed or denied) produces an
 * audit record and telemetry events with a shared correlation id.
 *
 * RED-first: written against src/lib/mcp/security/security-pipeline.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import "@/lib/mcp/register-external-tools";

import {
  runExternalSecurityPipeline,
  resetPipelineStateForTests,
  type PipelineRequest,
} from "@/lib/mcp/security/security-pipeline";
import { getSecurityMetricsSnapshot } from "@/lib/mcp/security/telemetry";
import { getAuditRecords } from "@/lib/mcp/security/audit-trail";
import { isExternalMcpDisabled, setExternalMcpDisabled, __resetClientRegistryForTests } from "@/lib/mcp/security/client-registry";

function baseRequest(overrides: Partial<PipelineRequest> = {}): PipelineRequest {
  return {
    clientId: "c-1",
    userId: "u-1",
    role: "student",
    roles: ["student"],
    clientScopes: ["student:academic:read"],
    clientStatus: "active",
    userStatus: "ACTIVE",
    toolName: "academic.get_my_profile",
    resourceCategory: "academic",
    args: {},
    handler: vi.fn(async () => ({ name: "Alice" })),
    ...overrides,
  };
}

beforeEach(() => {
  __resetClientRegistryForTests();
  resetPipelineStateForTests();
  vi.clearAllMocks();
});

describe("happy path", () => {
  it("allows a valid request and invokes the handler exactly once", async () => {
    const result = await runExternalSecurityPipeline(baseRequest());
    expect(result.allowed).toBe(true);
    expect(result.handlerInvoked).toBe(true);
    expect(result.data).toEqual({ name: "Alice" });
  });

  it("produces an audit record and telemetry for an allowed request", async () => {
    await runExternalSecurityPipeline(baseRequest());
    const audits = await getAuditRecords();
    expect(audits.length).toBeGreaterThan(0);
    const last = audits[audits.length - 1];
    expect(last.eventType).toBe("mcp.tool.invoked");
    expect(last.authorization).toBe("allowed");

    const snap = getSecurityMetricsSnapshot();
    expect(snap.tool_invocations_total).toBe(1);
    expect(snap.requests_total).toBe(1);
  });

  it("shares one correlation id across audit and telemetry", async () => {
    const result = await runExternalSecurityPipeline(baseRequest());
    const audits = await getAuditRecords();
    const last = audits[audits.length - 1];
    expect(last.correlationId).toBe(result.correlationId);
    expect(result.correlationId).toBeTruthy();
  });
});

describe("denied requests produce no mutation and no handler call", () => {
  it("kill switch denies before the handler runs", async () => {
    setExternalMcpDisabled(true, "incident", "sysadmin");
    const result = await runExternalSecurityPipeline(baseRequest());
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("external_mcp_disabled");
    expect(result.handlerInvoked).toBe(false);
    expect(isExternalMcpDisabled()).toBe(true);
  });

  it("missing scope denies and never invokes the handler", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({ clientScopes: ["faculty:read"] }),
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("missing_scope");
    expect(result.handlerInvoked).toBe(false);
  });

  it("unregistered tool denies and never invokes the handler", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({ toolName: "academic.drop_table" }),
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("unregistered_tool");
    expect(result.handlerInvoked).toBe(false);
  });

  it("suspended client denies", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({ clientStatus: "suspended" }),
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("client_suspended");
    expect(result.handlerInvoked).toBe(false);
  });

  it("denials are audited and counted in telemetry", async () => {
    await runExternalSecurityPipeline(
      baseRequest({ clientScopes: ["faculty:read"] }),
    );
    const audits = await getAuditRecords();
    const denial = audits.find((a) => a.authorization === "denied");
    expect(denial).toBeDefined();

    const snap = getSecurityMetricsSnapshot();
    expect(snap.authorization_denials_total).toBe(1);
    expect(snap.tool_invocations_total).toBe(0);
  });

  it("every denial carries a correlation id", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({ toolName: "academic.drop_table" }),
    );
    expect(result.correlationId).toBeTruthy();
  });
});

describe("role-family enforcement in the pipeline", () => {
  it("denies a staff caller invoking a faculty tool despite having the scope", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({
        role: "staff",
        roles: ["staff"],
        toolName: "faculty.get_my_profile",
        clientScopes: ["faculty:read"],
      }),
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("role_not_in_tool_family");
    expect(result.handlerInvoked).toBe(false);
  });
});

describe("handler errors are contained", () => {
  it("a throwing handler produces an error result, not an unhandled rejection", async () => {
    const result = await runExternalSecurityPipeline(
      baseRequest({
        handler: vi.fn(async () => {
          throw new Error("db down");
        }),
      }),
    );
    expect(result.allowed).toBe(true); // authorization passed
    expect(result.handlerInvoked).toBe(true);
    expect(result.error).toBe("db down");
  });
});