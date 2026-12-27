/**
 * tests/unit/agent-executions-kill-switch-route.test.ts — kill-switch API.
 *
 * Locks the route contract:
 *   - GET returns status + honest termination report,
 *   - POST validates scope/agent/reason,
 *   - engaging is audited with the initiating sysadmin,
 *   - the route is gated sysadmin-only with step-up,
 *   - service errors are surfaced, unexpected errors are clean 500s.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetStatus = vi.fn();
const mockSetSwitch = vi.fn();
const mockReport = vi.fn();
vi.mock("@/lib/agent/execution/kill-switch", async () => {
  const actual = await vi.importActual<typeof import("@/lib/agent/execution/kill-switch")>(
    "@/lib/agent/execution/kill-switch",
  );
  return {
    ...actual,
    getKillSwitchStatus: (...args: unknown[]) => mockGetStatus(...args),
    setKillSwitch: (...args: unknown[]) => mockSetSwitch(...args),
    getTerminationReport: (...args: unknown[]) => mockReport(...args),
  };
});

const mockAddAudit = vi.fn();
vi.mock("@/lib/db", () => ({ addAudit: (...args: unknown[]) => mockAddAudit(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

const { withAuthCalls, withMutationCalls } = vi.hoisted(() => ({
  withAuthCalls: [] as unknown[][],
  withMutationCalls: [] as unknown[][],
}));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, opts: unknown) => {
    withAuthCalls.push(opts);
    return handler;
  },
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutationCalls.push(opts);
    return handler;
  },
}));

import { GET, POST } from "@/app/api/sysadmin/agent-executions/kill-switch/route";

const SYSADMIN = "11111111-1111-4111-8111-111111111111";
const ctx = { auth: { userId: SYSADMIN, role: "sysadmin" } } as never;

function getReq(query = ""): NextRequest {
  return new NextRequest(`http://localhost/api/sysadmin/agent-executions/kill-switch${query}`);
}
function postReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/sysadmin/agent-executions/kill-switch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mockGetStatus.mockReset();
  mockSetSwitch.mockReset();
  mockReport.mockReset();
  mockAddAudit.mockReset();
  mockAddAudit.mockResolvedValue(undefined);
});

describe("GET /api/sysadmin/agent-executions/kill-switch", () => {
  it("returns status + termination report", async () => {
    mockGetStatus.mockResolvedValue({ scope: "global", engaged: true, reason: "incident" });
    mockReport.mockResolvedValue({
      cancellationRequested: 3,
      terminationConfirmed: 1,
      unresolved: 2,
      unresolvedExecutions: [],
    });
    const res = await GET(getReq(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status.engaged).toBe(true);
    expect(body.data.report.unresolved).toBe(2);
  });

  it("rejects an invalid scope", async () => {
    const res = await GET(getReq("?scope=bogus"), ctx);
    expect(res.status).toBe(400);
  });
});

describe("POST /api/sysadmin/agent-executions/kill-switch", () => {
  it("rejects a missing reason", async () => {
    const res = await POST(postReq({ scope: "global", engaged: true }), ctx);
    expect(res.status).toBe(400);
    expect(mockSetSwitch).not.toHaveBeenCalled();
  });

  it("rejects scope=agent without an agent key", async () => {
    const res = await POST(postReq({ scope: "agent", engaged: true, reason: "incident" }), ctx);
    expect(res.status).toBe(400);
  });

  it("engages the switch and audits the action", async () => {
    mockSetSwitch.mockResolvedValue({
      status: { scope: "global", engaged: true, reason: "incident" },
      cancellationRequested: 3,
    });
    const res = await POST(
      postReq({ scope: "global", engaged: true, reason: "incident response" }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.cancellationRequested).toBe(3);
    expect(mockAddAudit).toHaveBeenCalledTimes(1);
    const audit = mockAddAudit.mock.calls[0][0] as { userId: string; action: string };
    expect(audit.userId).toBe(SYSADMIN);
    expect(audit.action).toContain("engage");
  });

  it("surfaces a service error", async () => {
    const { KillSwitchError } = await import("@/lib/agent/execution/kill-switch");
    mockSetSwitch.mockRejectedValue(new KillSwitchError("bad", "DB_ERROR"));
    const res = await POST(
      postReq({ scope: "global", engaged: true, reason: "incident response" }),
      ctx,
    );
    expect(res.status).toBe(400);
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockSetSwitch.mockRejectedValue(new Error("boom"));
    const res = await POST(
      postReq({ scope: "global", engaged: true, reason: "incident response" }),
      ctx,
    );
    expect(res.status).toBe(500);
  });
});

describe("kill-switch route — guard configuration", () => {
  it("POST is gated sysadmin-only with step-up", () => {
    const opts = withMutationCalls[withMutationCalls.length - 1] as
      | { requiredRole?: unknown; requiresStepUp?: boolean }
      | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin"]);
    expect(opts!.requiresStepUp).toBe(true);
  });

  it("GET is gated sysadmin-only", () => {
    const opts = withAuthCalls[withAuthCalls.length - 1] as { requiredRole?: unknown } | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin"]);
  });
});