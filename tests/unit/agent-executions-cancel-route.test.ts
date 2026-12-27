/**
 * tests/unit/agent-executions-cancel-route.test.ts — execution cancellation.
 *
 * Locks the honesty contract (§5): cancelling sets the control-plane intent
 * (desired → cancelling) and never claims the execution has stopped. It is
 * gated sysadmin+admin with step-up, audited, and idempotent.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockRequestCancellation = vi.fn();
vi.mock("@/lib/agent/execution/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/agent/execution/repository")>(
    "@/lib/agent/execution/repository",
  );
  return {
    ...actual,
    requestCancellation: (...args: unknown[]) => mockRequestCancellation(...args),
  };
});

const mockAddAudit = vi.fn();
vi.mock("@/lib/db", () => ({ addAudit: (...args: unknown[]) => mockAddAudit(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

const { withMutationCalls } = vi.hoisted(() => ({ withMutationCalls: [] as unknown[][] }));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutationCalls.push(opts);
    return handler;
  },
}));

import { POST } from "@/app/api/sysadmin/agent-executions/[id]/cancel/route";
import { ExecutionRepositoryError } from "@/lib/agent/execution/repository";

const EXEC_ID = "11111111-1111-4111-8111-111111111111";
const SYSADMIN = "22222222-2222-4222-8222-222222222222";
const ctx = { auth: { userId: SYSADMIN, role: "sysadmin" } } as never;

function cancelReq(body: unknown = {}): NextRequest {
  return new NextRequest(`http://localhost/api/sysadmin/agent-executions/${EXEC_ID}/cancel`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const params = Promise.resolve({ id: EXEC_ID });

beforeEach(() => {
  mockRequestCancellation.mockReset();
  mockAddAudit.mockReset();
  mockAddAudit.mockResolvedValue(undefined);
});

describe("POST /api/sysadmin/agent-executions/[id]/cancel", () => {
  it("rejects a non-UUID id", async () => {
    const res = await POST(cancelReq(), { auth: ctx.auth } as never, Promise.resolve({ id: "not-a-uuid" }));
    expect(res.status).toBe(400);
    expect(mockRequestCancellation).not.toHaveBeenCalled();
  });

  it("requests cancellation and reports intent, not a false stop", async () => {
    mockRequestCancellation.mockResolvedValue({
      id: EXEC_ID,
      desired_state: "cancelling",
      observed_state: "running",
    });
    const res = await POST(cancelReq({ reason: "runaway" }), ctx, params);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.desiredState).toBe("cancelling");
    expect(body.data.observedState).toBe("running");
    expect(body.data.cancellationRequested).toBe(true);
    // Must NOT claim the execution has stopped.
    expect(body.data.note).toMatch(/confirmed only when the execution plane observes it/i);
  });

  it("is idempotent for an already-cancelled execution", async () => {
    mockRequestCancellation.mockResolvedValue({
      id: EXEC_ID,
      desired_state: "cancelling",
      observed_state: "cancelled",
    });
    const res = await POST(cancelReq(), ctx, params);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.note).toMatch(/already cancelled/i);
  });

  it("returns 404 for an unknown execution", async () => {
    mockRequestCancellation.mockResolvedValue(null);
    const res = await POST(cancelReq(), ctx, params);
    expect(res.status).toBe(404);
  });

  it("returns 409 when cancellation from a terminal state is impossible", async () => {
    mockRequestCancellation.mockRejectedValue(
      new ExecutionRepositoryError("terminal", "INVALID_STATE"),
    );
    const res = await POST(cancelReq(), ctx, params);
    expect(res.status).toBe(409);
  });

  it("audits the cancellation with the initiating admin", async () => {
    mockRequestCancellation.mockResolvedValue({
      id: EXEC_ID,
      desired_state: "cancelling",
      observed_state: "running",
    });
    await POST(cancelReq({ reason: "runaway" }), ctx, params);
    expect(mockAddAudit).toHaveBeenCalledTimes(1);
    const audit = mockAddAudit.mock.calls[0][0] as { userId: string; action: string; details: { reason: string } };
    expect(audit.userId).toBe(SYSADMIN);
    expect(audit.action).toContain("cancel");
    expect(audit.details.reason).toBe("runaway");
  });

  it("returns a clean 500 on an unexpected error", async () => {
    mockRequestCancellation.mockRejectedValue(new Error("boom"));
    const res = await POST(cancelReq(), ctx, params);
    expect(res.status).toBe(500);
  });
});

describe("cancel route — guard configuration", () => {
  it("is gated sysadmin+admin with step-up", () => {
    const opts = withMutationCalls[withMutationCalls.length - 1] as
      | { requiredRole?: unknown; requiresStepUp?: boolean }
      | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts!.requiresStepUp).toBe(true);
  });
});