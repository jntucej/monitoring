/**
 * tests/unit/studio-events-route.test.ts
 *
 * Phase 3 — Studio events SSE route (GET /api/sysadmin/studio-events).
 *
 * Offline. Verifies the poll SQL references the monotonic `id` column that
 * migration 20290118000000_studio_events_monotonic_id.sql adds — the Phase 2
 * bug was a poll against a non-existent `id` column on a table keyed by
 * `event_id UUID`. Also verifies the route is gated to sysadmin+admin and
 * rate-limited.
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

// Stub the SSE ring/registry so the route body runs without a live stream.
vi.mock("@/lib/sse-ring-buffer", () => ({
  recordSseEvent: vi.fn(() => 1),
  replaySince: vi.fn(() => []),
  highestSseId: vi.fn(() => 0),
  sseWire: vi.fn(() => ""),
}));
vi.mock("@/lib/sse-registry", () => ({
  registerSse: vi.fn(),
  unregisterSse: vi.fn(),
  SseCapacityError: class extends Error {},
}));

import { GET } from "@/app/api/sysadmin/studio-events/route";

function getReq(): NextRequest {
  return new NextRequest("http://x/api/sysadmin/studio-events", { method: "GET" });
}

const ctx = { auth: { userId: "u-1", role: "sysadmin" }, body: null } as never;

beforeEach(() => {
  mockQuery.mockReset();
  vi.clearAllMocks();
});

describe("GET /api/sysadmin/studio-events (Phase 3)", () => {
  it("polls studio_events using the monotonic id column", async () => {
    vi.useFakeTimers();
    try {
      // First call is the initial watermark MAX(id); then the poll tick.
      mockQuery.mockResolvedValue({ rows: [{ max_id: 0 }], rowCount: 1 });
      const res = await GET(getReq(), ctx);
      // The route returns an SSE Response; we only care about the SQL it ran.
      expect(res.headers.get("content-type")).toContain("text/event-stream");

      // Let the 5s poll interval fire so the poll SQL is issued.
      await vi.advanceTimersByTimeAsync(5_000);

      const sqls = mockQuery.mock.calls.map((c) => String(c[0]));
      const pollSql = sqls.find((s) => s.includes("WHERE id >"));
      expect(pollSql).toBeDefined();
      // The poll must key on the monotonic `id`, not the UUID event_id.
      expect(pollSql).toContain("ORDER BY id");
      expect(pollSql).not.toContain("MAX(event_id)");
      expect(pollSql).not.toContain("WHERE event_id >");
    } finally {
      vi.useRealTimers();
    }
  });

  it("is gated to sysadmin+admin and rate-limited", () => {
    const route = chainCapture.routes.find((r) => r.route === "/api/sysadmin/studio-events");
    expect(route).toBeDefined();
    expect(route!.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(route!.rateLimit).toBeDefined();
  });
});
