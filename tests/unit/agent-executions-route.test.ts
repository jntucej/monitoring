/**
 * tests/unit/agent-executions-route.test.ts — execution inspection API (§10).
 *
 * Locks the read-side contract:
 *   - list returns executions (redacted),
 *   - single inspection returns the execution + its ordered event log,
 *   - unknown id → 404, non-UUID id → 400,
 *   - payloads are redacted before they leave the server,
 *   - state/agent filters are applied,
 *   - the route is gated sysadmin+admin.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

// Capture the options passed to withAuthorization so we can assert the gate.
const { withAuthCalls } = vi.hoisted(() => ({ withAuthCalls: [] as unknown[][] }));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, opts: unknown) => {
    withAuthCalls.push([handler, opts]);
    return handler;
  },
}));

import { GET } from "@/app/api/sysadmin/agent-executions/route";

const EXEC_ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  agent_key: "orchestrator",
  agent_category: "role",
  observed_state: "completed",
  desired_state: "queued",
  initiated_by_role: "sysadmin",
  tool_calls_used: 0,
};

const EVENT_ROW = {
  seq: 1,
  event_type: "state_change",
  from_state: null,
  to_state: "queued",
  payload: { reason: "admission" },
  created_at: "2026-12-27T00:00:00Z",
};

function req(url: string): NextRequest {
  return new NextRequest(url);
}
const ctx = { auth: { userId: "u-1", role: "sysadmin" } } as never;

beforeEach(() => {
  mockQuery.mockReset();
});

describe("GET /api/sysadmin/agent-executions — list", () => {
  it("returns executions", async () => {
    mockQuery.mockResolvedValue({ rows: [EXEC_ROW], rowCount: 1 });
    const res = await GET(req("http://x/api/sysadmin/agent-executions"), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.count).toBe(1);
    expect(body.data.executions).toHaveLength(1);
  });

  it("applies a state filter", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    await GET(req("http://x/api/sysadmin/agent-executions?state=running"), ctx);
    const call = mockQuery.mock.calls.find((c) => /FROM public\.agent_executions/.test(String(c[0])));
    expect(String(call?.[0])).toMatch(/observed_state = \$2/);
    expect(call?.[1]).toContain("running");
  });

  it("applies an agent filter", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    await GET(req("http://x/api/sysadmin/agent-executions?agent=orchestrator"), ctx);
    const call = mockQuery.mock.calls.find((c) => /FROM public\.agent_executions/.test(String(c[0])));
    expect(String(call?.[0])).toMatch(/agent_key = \$2/);
  });
});

describe("GET /api/sysadmin/agent-executions — single inspection", () => {
  it("returns the execution and its ordered event log", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [EXEC_ROW], rowCount: 1 }) // execution
      .mockResolvedValueOnce({ rows: [EVENT_ROW], rowCount: 1 }); // events
    const res = await GET(
      req(`http://x/api/sysadmin/agent-executions?id=${EXEC_ROW.id}`),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.execution.id).toBe(EXEC_ROW.id);
    expect(body.data.events).toHaveLength(1);
    expect(body.data.events[0].event_type).toBe("state_change");
  });

  it("returns 404 for an unknown id", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const res = await GET(
      req("http://x/api/sysadmin/agent-executions?id=22222222-2222-4222-8222-222222222222"),
      ctx,
    );
    expect(res.status).toBe(404);
  });

  it("returns 400 for a non-UUID id", async () => {
    const res = await GET(req("http://x/api/sysadmin/agent-executions?id=not-a-uuid"), ctx);
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe("GET /api/sysadmin/agent-executions — redaction", () => {
  it("redacts secret-looking payload keys before returning", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [EXEC_ROW], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [{ ...EVENT_ROW, payload: { prompt: "secret prompt", response: "secret response", tool: "x" } }],
        rowCount: 1,
      });
    const res = await GET(
      req(`http://x/api/sysadmin/agent-executions?id=${EXEC_ROW.id}`),
      ctx,
    );
    const body = await res.json();
    const payload = body.data.events[0].payload;
    expect(payload.prompt).toBe("[redacted]");
    expect(payload.response).toBe("[redacted]");
    expect(payload.tool).toBe("x");
  });
});

describe("GET /api/sysadmin/agent-executions — access gate", () => {
  it("is gated to sysadmin + admin", () => {
    const lastCall = withAuthCalls[withAuthCalls.length - 1];
    const opts = lastCall?.[1] as { requiredRole?: unknown } | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin", "admin"]);
  });
});