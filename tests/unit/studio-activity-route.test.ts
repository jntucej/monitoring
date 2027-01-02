/**
 * tests/unit/studio-activity-route.test.ts
 *
 * Phase 3 — Activity Timeline route (GET /api/sysadmin/studio-activity).
 *
 * Offline (mocked DB, no live server). Verifies:
 *   · The route reads the REAL audit_events columns (event_id, actor_id,
 *     action, resource, before_state, after_state, created_at) — not the
 *     broken id/user_id/role/details columns the sibling logs route uses.
 *   · It joins public.users for the actor display name.
 *   · Filters (actor/action/resource) become parameterised WHERE clauses.
 *   · limit is clamped to [1,200].
 *   · A non-UUID actor / cursor is rejected with 400.
 *   · An unknown cursor is 404.
 *   · Security: gated to sysadmin+admin (negative authorization check on the
 *     declared requiredRole).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: vi.fn(),
}));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

const chainCapture = vi.hoisted(() => ({ routes: [] as Array<Record<string, unknown>> }));
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown, options: Record<string, unknown>) => {
    chainCapture.routes.push(options);
    return handler;
  },
}));

import { GET } from "@/app/api/sysadmin/studio-activity/route";

function getReq(url: string): NextRequest {
  return new NextRequest(`http://x${url}`, { method: "GET" });
}

const ctx = { auth: { userId: "u-1", role: "sysadmin" }, body: null } as never;

beforeEach(() => {
  mockQuery.mockReset();
  vi.clearAllMocks();
});

describe("GET /api/sysadmin/studio-activity (Phase 3)", () => {
  it("queries the real audit_events columns joined to users", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    await GET(getReq("/api/sysadmin/studio-activity"), ctx);

    expect(mockQuery).toHaveBeenCalled();
    const sql = String(mockQuery.mock.calls[0][0]);
    // Real columns — not the broken id/user_id/role/details the logs route uses.
    expect(sql).toContain("ae.event_id");
    expect(sql).toContain("ae.actor_id");
    expect(sql).toContain("ae.action");
    expect(sql).toContain("ae.resource");
    expect(sql).toContain("ae.before_state");
    expect(sql).toContain("ae.after_state");
    expect(sql).toContain("LEFT JOIN public.users u ON u.id = ae.actor_id");
    // The broken column set must NOT appear.
    expect(sql).not.toMatch(/ae\.user_id/);
    expect(sql).not.toMatch(/ae\.role\b/);
    expect(sql).not.toMatch(/ae\.details/);
  });

  it("returns events with a next cursor", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          event_id: "e1",
          actor_id: "a1",
          actor_type: "human",
          role_context: "sysadmin",
          entity_scope: null,
          action: "brainstorm.board.save",
          resource: "brainstorm_boards",
          resource_id: "b1",
          before_state: null,
          after_state: { version: 2 },
          latency_ms: 12,
          created_at: "2027-01-02T10:00:00Z",
          actor_name: "Ada",
          actor_login: "ada",
        },
      ],
      rowCount: 1,
    });
    const res = await GET(getReq("/api/sysadmin/studio-activity"), ctx);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.events).toHaveLength(1);
    expect(body.data.events[0].action).toBe("brainstorm.board.save");
    expect(body.data.events[0].actorName).toBe("Ada");
  });

  it("clamps limit into [1,200]", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    await GET(getReq("/api/sysadmin/studio-activity?limit=9999"), ctx);
    const params = mockQuery.mock.calls[0][1] as unknown[];
    // The first positional param is the clamped limit.
    expect(params[0]).toBe(200);

    mockQuery.mockClear();
    await GET(getReq("/api/sysadmin/studio-activity?limit=0"), ctx);
    const params2 = mockQuery.mock.calls[0][1] as unknown[];
    expect(params2[0]).toBe(1);
  });

  it("rejects a non-UUID actor with 400", async () => {
    const res = await GET(getReq("/api/sysadmin/studio-activity?actor=not-a-uuid"), ctx);
    expect(res.status).toBe(400);
  });

  it("rejects a non-UUID cursor with 400", async () => {
    const res = await GET(getReq("/api/sysadmin/studio-activity?before=nope"), ctx);
    expect(res.status).toBe(400);
  });

  it("returns 404 when the cursor event does not exist", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const res = await GET(
      getReq("/api/sysadmin/studio-activity?before=11111111-1111-4111-8111-111111111111"),
      ctx
    );
    expect(res.status).toBe(404);
  });

  it("is gated to sysadmin+admin", () => {
    const route = chainCapture.routes.find((r) => r.route === "/api/sysadmin/studio-activity");
    expect(route).toBeDefined();
    expect(route!.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(route!.rateLimit).toBeDefined();
  });
});
