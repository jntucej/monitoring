/**
 * tests/unit/agent-executions-launch-route.test.ts — execution launch endpoint.
 *
 * Locks the entry-point contract:
 *   - invalid body → 400 VALIDATION_FAILED,
 *   - admission denial is surfaced with its code + status (kill switch, role,
 *     unknown agent, depth),
 *   - a permitted launch returns 201 with the queued execution id,
 *   - the route is gated sysadmin+admin with step-up,
 *   - an unexpected error is a clean 500 (never a fake success).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockAdmit = vi.fn();
vi.mock("@/lib/agent/execution/admission", async () => {
  const actual = await vi.importActual<typeof import("@/lib/agent/execution/admission")>(
    "@/lib/agent/execution/admission",
  );
  return {
    ...actual,
    admitExecution: (...args: unknown[]) => mockAdmit(...args),
  };
});

const { withMutationGuardCalls } = vi.hoisted(() => ({ withMutationGuardCalls: [] as unknown[][] }));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutationGuardCalls.push([handler, opts]);
    return handler;
  },
}));

vi.mock("@/lib/log", () => ({
  log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { POST } from "@/app/api/sysadmin/agent-executions/launch/route";
import { AdmissionDeniedError } from "@/lib/agent/execution/admission";

function launchReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/sysadmin/agent-executions/launch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const ctx = { auth: { userId: "u-1", role: "sysadmin", department_id: null } } as never;

const VALID_BODY = {
  agentKey: "orchestrator",
  agentCategory: "role",
};

beforeEach(() => {
  mockAdmit.mockReset();
});

describe("POST /api/sysadmin/agent-executions/launch — validation", () => {
  it("rejects a missing agentKey", async () => {
    const res = await POST(launchReq({ agentCategory: "role" }), ctx);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(mockAdmit).not.toHaveBeenCalled();
  });

  it("rejects an invalid agentCategory", async () => {
    const res = await POST(launchReq({ agentKey: "orchestrator", agentCategory: "wizard" }), ctx);
    expect(res.status).toBe(400);
    expect(mockAdmit).not.toHaveBeenCalled();
  });

  it("rejects a non-UUID parentExecutionId", async () => {
    const res = await POST(
      launchReq({ ...VALID_BODY, parentExecutionId: "not-a-uuid" }),
      ctx,
    );
    expect(res.status).toBe(400);
  });

  it("rejects a non-positive token budget", async () => {
    const res = await POST(launchReq({ ...VALID_BODY, budget: { tokens: 0 } }), ctx);
    expect(res.status).toBe(400);
  });
});

describe("POST /api/sysadmin/agent-executions/launch — admission denial", () => {
  it("surfaces a kill-switch denial with its status", async () => {
    mockAdmit.mockRejectedValue(
      new AdmissionDeniedError("kill switch", "KILL_SWITCH_GLOBAL", 403),
    );
    const res = await POST(launchReq(VALID_BODY), ctx);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("surfaces a role denial", async () => {
    mockAdmit.mockRejectedValue(
      new AdmissionDeniedError("role", "ROLE_NOT_PERMITTED", 403),
    );
    const res = await POST(launchReq(VALID_BODY), ctx);
    expect(res.status).toBe(403);
  });

  it("surfaces an unknown-agent denial as 404", async () => {
    mockAdmit.mockRejectedValue(
      new AdmissionDeniedError("unknown", "AGENT_NOT_FOUND", 404),
    );
    const res = await POST(launchReq(VALID_BODY), ctx);
    expect(res.status).toBe(404);
  });
});

describe("POST /api/sysadmin/agent-executions/launch — happy path", () => {
  it("returns 201 with the queued execution id", async () => {
    mockAdmit.mockResolvedValue({
      execution: { id: "exec-1", agent_key: "orchestrator", observed_state: "queued" },
      delegated: false,
      delegationDepth: 0,
    });
    const res = await POST(launchReq(VALID_BODY), ctx);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.executionId).toBe("exec-1");
    expect(body.data.state).toBe("queued");
  });

  it("passes the authenticated identity into admission", async () => {
    mockAdmit.mockResolvedValue({
      execution: { id: "exec-1", agent_key: "orchestrator", observed_state: "queued" },
      delegated: false,
      delegationDepth: 0,
    });
    await POST(launchReq(VALID_BODY), ctx);
    const arg = mockAdmit.mock.calls[0][0] as { initiatedByUserId: string; initiatedByRole: string };
    expect(arg.initiatedByUserId).toBe("u-1");
    expect(arg.initiatedByRole).toBe("sysadmin");
  });
});

describe("POST /api/sysadmin/agent-executions/launch — error handling", () => {
  it("returns a clean 500 on an unexpected error (never a fake success)", async () => {
    mockAdmit.mockRejectedValue(new Error("boom"));
    const res = await POST(launchReq(VALID_BODY), ctx);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});

describe("POST /api/sysadmin/agent-executions/launch — guard configuration", () => {
  it("is gated sysadmin+admin with step-up", () => {
    const lastCall = withMutationGuardCalls[withMutationGuardCalls.length - 1];
    const opts = lastCall?.[1] as { requiredRole?: unknown; requiresStepUp?: boolean } | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts!.requiresStepUp).toBe(true);
  });
});