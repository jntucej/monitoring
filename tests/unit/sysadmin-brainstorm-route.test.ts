/**
 * tests/unit/sysadmin-brainstorm-route.test.ts — server persistence for the
 * CEJ Studio Brainstorm Canvas and its board-grounded assistant.
 *
 * Contract under test:
 *   - GET /api/sysadmin/brainstorm returns the saved board or `null` (honest
 *     empty), and surfaces a DB failure as 503 instead of an empty board.
 *   - PUT /api/sysadmin/brainstorm upserts the single studio board row with
 *     bounded JSON, records an audit event, and is gated + validated.
 *   - POST /api/sysadmin/brainstorm/assistant answers deterministically from
 *     board data and labels `mode: "deterministic"` when no LLM key is set;
 *     uses streamCompletion with the board as context when a key exists; and
 *     returns an error response on transport failure (never a fabricated
 *     answer).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: vi.fn(),
}));
vi.mock("@/lib/log", () => ({
  log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
const mockAudit = vi.fn();
vi.mock("@/middleware/entityAuthorization", () => ({
  recordMutationAudit: (...args: unknown[]) => mockAudit(...args),
}));

const chainCapture = vi.hoisted(() => ({
  routes: [] as Array<Record<string, unknown>>,
}));
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown, options: Record<string, unknown>) => {
    chainCapture.routes.push(options);
    return handler;
  },
}));

const mockRag = vi.hoisted(() => ({
  llm: { key: "", model: "test-model", url: "http://llm.local/v1/chat/completions" },
}));
vi.mock("@/lib/rag/config", () => ({ RAG: mockRag }));

const mockStream = vi.fn();
vi.mock("@/lib/rag/llm", () => ({
  streamCompletion: (...args: unknown[]) => mockStream(...args),
}));

import { GET, PUT } from "@/app/api/sysadmin/brainstorm/route";
import { POST as POST_ASSISTANT } from "@/app/api/sysadmin/brainstorm/assistant/route";

const ctx = {
  auth: { userId: "u-1", role: "sysadmin" },
  body: {},
} as never;

function req(url: string, method: string, body?: unknown) {
  return new NextRequest(`http://x${url}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRag.llm.key = "";
  mockRag.llm.model = "test-model";
});

describe("GET /api/sysadmin/brainstorm", () => {
  it("returns the saved board when one exists", async () => {
    mockQuery.mockResolvedValue({
      rows: [
        {
          board_key: "cejos-studio-default",
          title: "CEJ Studio Board",
          nodes: [{ id: "n1", type: "cube", position: { x: 1, y: 2 }, data: { label: "API" } }],
          edges: [{ id: "e1", source: "n1", target: "n1" }],
          activity: [{ id: "a1", time: "10:00", text: "Added API" }],
          updated_by: "u-1",
          updated_at: "2027-01-02T00:00:00Z",
        },
      ],
      rowCount: 1,
    });

    const res = await GET(req("/api/sysadmin/brainstorm", "GET"), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.board.boardKey).toBe("cejos-studio-default");
    expect(body.data.board.nodes).toHaveLength(1);
    expect(body.data.board.edges).toHaveLength(1);
    expect(body.data.board.activity[0].text).toBe("Added API");
  });

  it("returns null (not a starter board) when nothing is saved", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const res = await GET(req("/api/sysadmin/brainstorm", "GET"), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.board).toBeNull();
  });

  it("surfaces a DB failure as 503 instead of silently returning an empty board", async () => {
    mockQuery.mockRejectedValue(new Error("db connection lost"));
    const res = await GET(req("/api/sysadmin/brainstorm", "GET"), ctx);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("BOARD_UNAVAILABLE");
  });

  it("is gated to sysadmin + admin", () => {
    const opts = chainCapture.routes.find((r) => r.route === "/api/sysadmin/brainstorm");
    expect(opts?.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts?.auth).toBe("user");
  });
});

describe("PUT /api/sysadmin/brainstorm", () => {
  it("upserts the studio board and records an audit event", async () => {
    const nodes = [
      { id: "n1", type: "cube", position: { x: 10, y: 20 }, data: { label: "API" } },
    ];
    const edges = [{ id: "e1", source: "n1", target: "n1" }];
    const activity = [{ id: "a1", time: "10:00", text: "Added API" }];
    mockQuery.mockResolvedValue({
      rows: [
        {
          board_key: "cejos-studio-default",
          title: "CEJ Studio Board",
          version: 1,
          nodes,
          edges,
          activity,
          updated_by: "u-1",
          updated_at: "2027-01-02T00:00:00Z",
        },
      ],
      rowCount: 1,
    });

    const res = await PUT(
      req("/api/sysadmin/brainstorm", "PUT", {
        nodes,
        edges,
        activity,
        expectedVersion: 0,
      }),
      {
        auth: { userId: "u-1", role: "sysadmin" },
        body: { nodes, edges, activity, expectedVersion: 0 },
      } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.board.nodes).toHaveLength(1);
    expect(body.data.board.version).toBe(1);

    const [sql, params] = mockQuery.mock.calls[0] as [string, unknown[]];
    expect(sql).toMatch(/INSERT INTO public\.brainstorm_boards/);
    expect(sql).toMatch(/ON CONFLICT \(board_key\) DO UPDATE/);
    expect(sql).toMatch(/version\s*=\s*public\.brainstorm_boards\.version \+ 1/);
    // The optimistic-concurrency WHERE guard: (force) OR (version = $expected)
    expect(sql).toMatch(/WHERE \(\$7::boolean\) OR \(public\.brainstorm_boards\.version = \$8::int\)/);
    expect(params[0]).toBe("cejos-studio-default");
    expect(params[1]).toBe("CEJ Studio Board");
    expect(params[2]).toBe(JSON.stringify(nodes));
    expect(params[3]).toBe(JSON.stringify(edges));
    expect(params[4]).toBe(JSON.stringify(activity));
    expect(params[5]).toBe("u-1");
    expect(params[6]).toBe(false); // force = false
    expect(params[7]).toBe(0); // expectedVersion

    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "u-1",
        action: "brainstorm.board.save",
        resource: "brainstorm_boards",
        resourceId: "cejos-studio-default",
      })
    );
  });

  it("rejects a stale-version write with 409 BOARD_CONFLICT and reports the server version", async () => {
    // First query (the upsert) matches zero rows → stale. Second query reads the current version.
    mockQuery.mockImplementation((sql: string) => {
      if (/INSERT INTO public\.brainstorm_boards/i.test(sql)) {
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      // The BOARD_SELECT fallback read.
      return Promise.resolve({
        rows: [
          {
            board_key: "cejos-studio-default",
            title: "CEJ Studio Board",
            version: 15,
            nodes: [],
            edges: [],
            activity: [],
            updated_by: "u-2",
            updated_at: "2027-01-02T01:00:00Z",
          },
        ],
        rowCount: 1,
      });
    });

    const res = await PUT(
      req("/api/sysadmin/brainstorm", "PUT", {
        nodes: [],
        edges: [],
        expectedVersion: 14,
      }),
      {
        auth: { userId: "u-1", role: "sysadmin" },
        body: { nodes: [], edges: [], expectedVersion: 14 },
      } as never
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("BOARD_CONFLICT");
    expect(body.details).toEqual({ serverVersion: 15 });
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("honours the force-overwrite sentinel (expectedVersion = -1) on a stale write", async () => {
    mockQuery.mockImplementation((sql: string) => {
      if (/INSERT INTO public\.brainstorm_boards/i.test(sql)) {
        return Promise.resolve({
          rows: [
            {
              board_key: "cejos-studio-default",
              title: "CEJ Studio Board",
              version: 16,
              nodes: [],
              edges: [],
              activity: [],
              updated_by: "u-1",
              updated_at: "2027-01-02T01:30:00Z",
            },
          ],
          rowCount: 1,
        });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });

    const res = await PUT(
      req("/api/sysadmin/brainstorm", "PUT", {
        nodes: [],
        edges: [],
        expectedVersion: -1,
      }),
      {
        auth: { userId: "u-1", role: "sysadmin" },
        body: { nodes: [], edges: [], expectedVersion: -1 },
      } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.board.version).toBe(16);
    // Force is recorded in the audit afterState.
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        afterState: expect.objectContaining({ forced: true }),
      })
    );
  });

  it("returns 503 on save failure without claiming success", async () => {
    mockQuery.mockRejectedValue(new Error("deadlock detected"));
    const res = await PUT(
      req("/api/sysadmin/brainstorm", "PUT", { nodes: [], edges: [] }),
      { auth: { userId: "u-1", role: "sysadmin" }, body: { nodes: [], edges: [] } } as never
    );
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("BOARD_SAVE_FAILED");
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("declares PUT validation, CSRF, role gate and rate limit", () => {
    const puts = chainCapture.routes.filter(
      (r) => r.route === "/api/sysadmin/brainstorm" && r.bodySchema
    );
    expect(puts).toHaveLength(1);
    expect(puts[0].requiredRole).toEqual(["sysadmin", "admin"]);
    expect(puts[0].csrf).not.toBe(false);
    expect(puts[0].rateLimit).toBeTruthy();
    expect(puts[0].maxBodyBytes).toBeGreaterThan(0);
  });
});

describe("POST /api/sysadmin/brainstorm/assistant", () => {
  const boardBody = {
    question: "Give me a summary of the board",
    nodes: [
      {
        id: "n1",
        label: "Gate API",
        type: "Service",
        layer: "cloud",
        description: "Handles gate checks",
      },
    ],
    edges: [],
    selectedNodeId: null,
  };

  it("answers deterministically from board data and labels the mode when no LLM key is configured", async () => {
    const res = await POST_ASSISTANT(
      req("/api/sysadmin/brainstorm/assistant", "POST", boardBody),
      { auth: { userId: "u-1", role: "sysadmin" }, body: boardBody } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.mode).toBe("deterministic");
    expect(body.data.model).toBeNull();
    expect(body.data.answer).toContain("Gate API");
    expect(body.data.answer).toContain("1 components");
    expect(body.data.note).toMatch(/not configured/i);
    expect(mockStream).not.toHaveBeenCalled();
  });

  it("uses the configured LLM with the board serialized into the prompt", async () => {
    mockRag.llm.key = "test-key";
    mockStream.mockImplementation(async function* () {
      yield "Gate ";
      yield "API is on the cloud layer.";
    });

    const res = await POST_ASSISTANT(
      req("/api/sysadmin/brainstorm/assistant", "POST", boardBody),
      { auth: { userId: "u-1", role: "sysadmin" }, body: boardBody } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.mode).toBe("llm");
    expect(body.data.model).toBe("test-model");
    expect(body.data.answer).toBe("Gate API is on the cloud layer.");

    const sentMessages = mockStream.mock.calls[0][0] as Array<{
      role: string;
      content: string;
    }>;
    expect(sentMessages[0].role).toBe("system");
    expect(sentMessages[0].content).toContain("Gate API");
    expect(sentMessages[sentMessages.length - 1]).toEqual({
      role: "user",
      content: boardBody.question,
    });
  });

  it("returns 502 when the LLM transport fails instead of fabricating an answer", async () => {
    mockRag.llm.key = "test-key";
    mockStream.mockImplementation(async function* () {
      throw new Error("upstream 503");
    });
    const res = await POST_ASSISTANT(
      req("/api/sysadmin/brainstorm/assistant", "POST", boardBody),
      { auth: { userId: "u-1", role: "sysadmin" }, body: boardBody } as never
    );
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("ASSISTANT_UNAVAILABLE");
  });

  it("returns 502 when the LLM returns an empty answer", async () => {
    mockRag.llm.key = "test-key";
    mockStream.mockImplementation(async function* () {
      yield "   ";
    });
    const res = await POST_ASSISTANT(
      req("/api/sysadmin/brainstorm/assistant", "POST", boardBody),
      { auth: { userId: "u-1", role: "sysadmin" }, body: boardBody } as never
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("ASSISTANT_EMPTY");
  });

  it("declares validation, role gate, CSRF and rate limit on the assistant route", () => {
    const opts = chainCapture.routes.find(
      (r) => r.route === "/api/sysadmin/brainstorm/assistant"
    );
    expect(opts?.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts?.bodySchema).toBeTruthy();
    expect(opts?.csrf).not.toBe(false);
    expect(opts?.rateLimit).toBeTruthy();
  });
});
