/**
 * tests/unit/sysadmin-memory-graph-route.test.ts — the institutional memory
 * reader that backs the sysadmin Memory Graph.
 *
 * The old Knowledge Graph page rendered 95+ hardcoded nodes with zero backend.
 * This route reads the REAL institutional memory:
 *   - confirmed_knowledge  — confirmed Q&A the agents actually use
 *   - campus_knowledge_docs — published knowledge documents
 *   - agent_abstentions    — open knowledge gaps (what the system does NOT know)
 *   - agent_traces         — recent agent activity (7d)
 *
 * Contract:
 *   - every section comes from a live query; unknown/empty → empty arrays,
 *   - a failing section degrades to [] with an error flag (never fabricated),
 *   - gated sysadmin+admin,
 *   - payloads are size-capped (graph hydration, not a data dump).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

const { withAuthCalls } = vi.hoisted(() => ({ withAuthCalls: [] as unknown[] }));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, opts: unknown) => {
    withAuthCalls.push(opts);
    return handler;
  },
}));

import { GET } from "@/app/api/sysadmin/memory-graph/route";

const ctx = { auth: { userId: "u-1", role: "sysadmin" } } as never;
function req(url = "http://x/api/sysadmin/memory-graph"): NextRequest {
  return new NextRequest(url);
}

/** Route the mock by table name so each section can fail independently. */
function mockSections(opts: {
  confirmed?: { rows: unknown[] } | Error;
  docs?: { rows: unknown[] } | Error;
  gaps?: { rows: unknown[] } | Error;
  traces?: { rows: unknown[] } | Error;
}) {
  mockQuery.mockImplementation((sql: string) => {
    const s = String(sql);
    const pick = (v: { rows: unknown[] } | Error | undefined) => {
      if (v === undefined) return Promise.resolve({ rows: [], rowCount: 0 });
      if (v instanceof Error) return Promise.reject(v);
      return Promise.resolve({ rows: v.rows, rowCount: v.rows.length });
    };
    if (/confirmed_knowledge/i.test(s)) return pick(opts.confirmed);
    if (/campus_knowledge_docs/i.test(s)) return pick(opts.docs);
    if (/agent_abstentions/i.test(s)) return pick(opts.gaps);
    if (/agent_traces/i.test(s)) return pick(opts.traces);
    return Promise.resolve({ rows: [], rowCount: 0 });
  });
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("GET /api/sysadmin/memory-graph", () => {
  it("returns all four memory sections from live queries", async () => {
    mockSections({
      confirmed: { rows: [{ id: "k1", topic: "academic", question_pattern: "exam schedule", answer_text: "..." }] },
      docs: { rows: [{ id: "d1", title: "Fee circular", category: "general" }] },
      gaps: { rows: [{ id: "g1", normalized_query: " hostel wifi ", status: "OPEN" }] },
      traces: { rows: [{ lane: "chat", tool_name: "get_documents", tool_status: "ok", created_at: "2026-12-27T00:00:00Z" }] },
    });
    const res = await GET(req(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.knowledge).toHaveLength(1);
    expect(body.data.documents).toHaveLength(1);
    expect(body.data.gaps).toHaveLength(1);
    expect(body.data.activity).toHaveLength(1);
    expect(body.data.meta).toBeTruthy();
  });

  it("trims whitespace on gap queries (normalised display)", async () => {
    mockSections({ gaps: { rows: [{ id: "g1", normalized_query: "  hostel wifi  ", status: "OPEN" }] } });
    const res = await GET(req(), ctx);
    const body = await res.json();
    expect(body.data.gaps[0].query).toBe("hostel wifi");
  });

  it("degrades a failing section to [] with an error flag (never fabricated)", async () => {
    mockSections({
      confirmed: { rows: [{ id: "k1" }] },
      docs: new Error("db timeout"),
      gaps: { rows: [] },
      traces: { rows: [] },
    });
    const res = await GET(req(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.documents).toEqual([]);
    expect(body.data.meta.errors.documents).toMatch(/db timeout/);
    expect(body.data.knowledge).toHaveLength(1);
  });

  it("caps the activity section at a bounded size", async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      lane: "chat",
      tool_name: `t${i}`,
      tool_status: "ok",
      created_at: "2026-12-27T00:00:00Z",
    }));
    mockSections({ traces: { rows: many } });
    const res = await GET(req(), ctx);
    const body = await res.json();
    expect(body.data.activity.length).toBeLessThanOrEqual(200);
  });

  it("returns empty sections when the database has no memory yet (honest empty)", async () => {
    mockSections({});
    const res = await GET(req(), ctx);
    const body = await res.json();
    expect(body.data.knowledge).toEqual([]);
    expect(body.data.documents).toEqual([]);
    expect(body.data.gaps).toEqual([]);
    expect(body.data.activity).toEqual([]);
  });

  it("is gated to sysadmin+admin", () => {
    const opts = withAuthCalls[withAuthCalls.length - 1] as { requiredRole?: unknown } | undefined;
    expect(opts).toBeTruthy();
    expect(opts!.requiredRole).toEqual(["sysadmin", "admin"]);
  });
});