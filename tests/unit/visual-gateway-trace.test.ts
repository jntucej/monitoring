/**
 * tests/unit/visual-gateway-trace.test.ts — P0 defect: visualGateway trace insert.
 *
 * The pre-fix code inserted into public.agent_traces using columns that no
 * migration defines (agent_name, prompt, response, metadata), which:
 *   1. fails at runtime (schema mismatch), and
 *   2. would store raw prompts/responses in a sysadmin-readable table if the
 *      columns ever existed (prompt/response leakage).
 *
 * These tests pin the corrected contract against the REAL agent_traces schema
 * (migration 20270131000043_agent_traces.sql):
 *   - the INSERT uses only real columns,
 *   - no raw prompt / response / extracted-fact payload is persisted,
 *   - a correlation request_id is produced,
 *   - trace failures are surfaced (logged), not silently swallowed.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

const mockLogError = vi.fn();
vi.mock("@/lib/log", () => ({
  log: { error: (...args: unknown[]) => mockLogError(...args), info: vi.fn(), warn: vi.fn() },
}));

// The gateway routes its trace through the canonical agent_traces writer
// (src/lib/agent/tracer.ts → recordAgentTrace). We spy on that writer so this
// test pins the GATEWAY's contract (real columns, no leakage, correlation,
// surfaced failures) independently of the writer's own SQL. The writer's SQL
// is locked to the real schema by a separate conformance test below.
const mockRecordAgentTrace = vi.fn();
vi.mock("@/lib/agent/tracer", () => ({
  recordAgentTrace: (...args: unknown[]) => mockRecordAgentTrace(...args),
}));

import { executeVisualGateway, deriveVisualIntent } from "@/server/services/autonomous/vision/visualGateway";
import { recordAgentTrace } from "@/lib/agent/tracer";

/** Columns the real agent_traces table actually defines (migration 20270131000043). */
const REAL_COLUMNS = [
  "id",
  "request_id",
  "session_id",
  "user_id",
  "actor_role",
  "lane",
  "tool_name",
  "tool_status",
  "knowledge_match_type",
  "draft_emitted",
  "latency_ms",
  "created_at",
];

beforeEach(() => {
  mockQuery.mockReset();
  mockLogError.mockReset();
  mockRecordAgentTrace.mockReset();
  mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  mockRecordAgentTrace.mockResolvedValue(undefined);
});

describe("visualGateway trace insert (P0 — schema-correct, no leakage)", () => {
  it("routes its trace through the canonical recordAgentTrace writer", async () => {
    await executeVisualGateway(deriveVisualIntent("show me the error"), "img");
    expect(mockRecordAgentTrace, "gateway must use the canonical trace writer").toHaveBeenCalledTimes(1);
  });

  it("does not write raw agent_traces SQL with phantom columns", async () => {
    await executeVisualGateway(deriveVisualIntent("show me the error"), "img");
    // The gateway must NOT issue its own INSERT into agent_traces any more.
    const directInsert = mockQuery.mock.calls.find((c) =>
      typeof c[0] === "string" && /INSERT INTO public\.agent_traces/i.test(c[0] as string),
    );
    expect(directInsert, "gateway must not INSERT into agent_traces directly").toBeUndefined();
  });

  it("persists no raw prompt or response content", async () => {
    await executeVisualGateway(deriveVisualIntent("there is an error on localhost:3000"), "img");
    expect(mockRecordAgentTrace).toHaveBeenCalledTimes(1);
    const entry = mockRecordAgentTrace.mock.calls[0][0] as Record<string, unknown>;
    const serialized = JSON.stringify(entry);
    // Neither the prompt (intent) nor the extracted facts (response) is stored.
    expect(serialized).not.toContain("debug_error");
    expect(serialized).not.toContain("ERR_CONNECTION_REFUSED");
    expect(serialized).not.toContain("localhost:3000");
    // Only safe telemetry fields are present.
    expect(entry.lane).toBe("tool");
    expect(entry.toolName).toBe("visual-gateway");
    expect(typeof entry.requestId).toBe("string");
    expect((entry.requestId as string).length).toBeGreaterThan(0);
  });

  it("uses a valid lane and tool_status from the real schema CHECK constraints", async () => {
    await executeVisualGateway(deriveVisualIntent("show me the error"), "img");
    const entry = mockRecordAgentTrace.mock.calls[0][0] as Record<string, unknown>;
    expect(["chat", "tool", "ocr", "classifier", "bot"]).toContain(entry.lane);
    expect([null, "ok", "denied", "empty", "error"]).toContain(entry.toolStatus ?? null);
  });

  it("surfaces trace failures instead of silently swallowing them", async () => {
    mockRecordAgentTrace.mockRejectedValue(new Error("db down"));
    // The gateway must still return its context (trace is best-effort) but the
    // failure must be logged, not swallowed.
    const result = await executeVisualGateway(deriveVisualIntent("show me the error"), "img");
    expect(result).toBeTruthy();
    expect(mockLogError, "trace failure must be logged, not swallowed").toHaveBeenCalled();
  });
});

describe("recordAgentTrace writer SQL conforms to the real agent_traces schema", () => {
  it("inserts only real columns and never raw prompt/response", async () => {
    // recordAgentTrace is the canonical writer every agent lane depends on.
    // Lock its SQL to the real agent_traces schema so a future refactor cannot
    // reintroduce phantom columns or raw prompt/response storage.
    const { recordAgentTrace: realRecordAgentTrace } = await vi.importActual<typeof import("@/lib/agent/tracer")>(
      "@/lib/agent/tracer",
    );

    await realRecordAgentTrace({
      requestId: "req-1",
      actorRole: "system",
      lane: "tool",
      toolName: "visual-gateway",
      toolStatus: "ok",
      knowledgeMatchType: "none",
      draftEmitted: false,
      latencyMs: 5,
    });

    const call = mockQuery.mock.calls.find((c) =>
      typeof c[0] === "string" && /INSERT INTO public\.agent_traces/i.test(c[0] as string),
    );
    expect(call, "tracer must INSERT into agent_traces").toBeTruthy();
    const sql = call![0] as string;
    const m = sql.match(/INSERT\s+INTO\s+public\.agent_traces\s*\(([^)]+)\)/i);
    expect(m).toBeTruthy();
    const cols = m![1].split(",").map((s) => s.trim().toLowerCase());
    for (const col of cols) {
      expect(REAL_COLUMNS, `column '${col}' must exist in agent_traces`).toContain(col);
    }
    const lower = sql.toLowerCase();
    expect(lower).not.toContain("prompt");
    expect(lower).not.toContain("response");
    expect(lower).not.toContain("agent_name");
    expect(lower).not.toContain("metadata");
  });
});