/**
 * tests/unit/studio-context-route.test.ts
 *
 * Workstream B — Studio Context Engine route (POST /api/sysadmin/studio-context).
 *
 * Offline (mocked DB, no LLM key, no live server). Verifies:
 *   · The read-only engine assembles a permission-aware context bundle and
 *     returns a grounded answer with citations + evidence + the explicit list
 *     of unavailable sources (never inventing missing data).
 *   · When a source query fails, that source is surfaced as `unavailable`
 *     rather than silently treated as empty / zero.
 *   · When the LLM is not configured, the response is labelled
 *     `mode: "deterministic"` (never claims an LLM answered).
 *   · Security: the route is gated to sysadmin+admin (a non-sysadmin role
 *     must not be able to reach the context — negative authorization check
 *     on the declared requiredRole).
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

// No LLM key configured → deterministic mode only.
vi.mock("@/lib/rag/config", () => ({
  RAG: { llm: { key: "", url: "", model: "test" } },
}));
const mockStream = vi.fn();
vi.mock("@/lib/rag/llm", () => ({
  streamCompletion: (...args: unknown[]) => mockStream(...args),
}));

import { POST } from "@/app/api/sysadmin/studio-context/route";

const ctx = { auth: { userId: "u-1", role: "sysadmin" }, body: null } as never;

function postReq(url: string, body: unknown): NextRequest {
  return new NextRequest(`http://x${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Route the mock by the table named in each query. */
function mockByTable(rows: Record<string, unknown[]>) {
  mockQuery.mockImplementation((sql: string) => {
    const s = String(sql);
    for (const [table, r] of Object.entries(rows)) {
      if (s.includes(table)) return Promise.resolve({ rows: r, rowCount: r.length });
    }
    return Promise.resolve({ rows: [], rowCount: 0 });
  });
}

beforeEach(() => {
  mockQuery.mockReset();
  mockStream.mockReset();
  vi.clearAllMocks();
});

describe("POST /api/sysadmin/studio-context (Workstream B)", () => {
  it("returns a deterministic, grounded answer with citations + evidence when no LLM key is set", async () => {
    mockByTable({
      agent_manifests: [{ agent_key: "gate-checker", division: "ops", status: "ACTIVE" }],
      policy_verification_runs: [{ id: "r1", verdict: "FAIL", policy_table: "policies", started_at: "2027-01-02T09:00:00Z" }],
    });
    (ctx as { body: unknown }).body = {
      workspace: "control",
      question: "why did policy verification fail for gate-checker",
      selectedEntity: "gate-checker",
    };

    const res = await POST(postReq("http://x/api/sysadmin/studio-context", {}), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.mode).toBe("deterministic");
    expect(body.data.model).toBeNull();
    expect(body.data.citations.length).toBeGreaterThan(0);
    expect(body.data.context.workspace).toBe("control");
    expect(body.data.context.selectedEntity).toBe("gate-checker");
    // Evidence is attached per source.
    expect(Array.isArray(body.data.evidence)).toBe(true);
    expect(body.data.evidence.length).toBeGreaterThan(0);
    // No LLM was called.
    expect(mockStream).not.toHaveBeenCalled();
  });

  it("surfaces an unavailable source instead of treating it as empty", async () => {
    // agent_manifests query throws → must become `unavailable`, not zero.
    mockQuery.mockImplementation((sql: string) => {
      if (/agent_manifests/i.test(String(sql))) return Promise.reject(new Error("db down"));
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    (ctx as { body: unknown }).body = {
      workspace: "control",
      question: "show agent manifests",
    };

    const res = await POST(postReq("http://x/api/sysadmin/studio-context", {}), ctx);
    const body = await res.json();
    expect(body.data.context.unavailable).toContain("agent_manifests");
    const src = body.data.context.sources.find((s: { source: string }) => s.source === "agent_manifests");
    expect(src.status).toBe("unavailable");
    expect(src.data).toBeNull();
  });

  it("returns an honest deterministic fallback (not a fabricated answer) when the LLM transport fails", async () => {
    // Simulate LLM configured but failing at runtime.
    const cfgMock = await vi.importMock("@/lib/rag/config");
    (cfgMock.RAG.llm as { key: string }).key = "test-key";
    mockStream.mockImplementation(async function* () {
      throw new Error("upstream 503");
    });
    mockByTable({
      agent_manifests: [{ agent_key: "x" }],
    });
    (ctx as { body: unknown }).body = { workspace: "control", question: "hello" };

    const res = await POST(postReq("http://x/api/sysadmin/studio-context", {}), ctx);
    const body = await res.json();
    // Fallback still returns 200 but is explicitly labelled non-LLM.
    expect(body.data.mode).toBe("deterministic");
    expect(body.data.note).toMatch(/LLM transport failed|did not return/i);
  }, 20000);

  it("is gated to sysadmin+admin (a lower role cannot read the context)", () => {
    const opts = chainCapture.routes.find((r) => r.route === "/api/sysadmin/studio-context");
    expect(opts?.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts?.auth).toBe("user");
    // CSRF is not disabled for this POST (mutation-equivalent surface).
    expect(opts?.csrf).not.toBe(false);
  });
});
