/**
 * tests/unit/model-gateway-usage-ledger.test.ts — token/cost accounting writer.
 *
 * The omniroute_usage_ledger table existed but nothing wrote it. This locks the
 * writer contract:
 *   - only real, non-negative measurements are recorded,
 *   - invalid usage is rejected (never fabricated),
 *   - a 0-row write is surfaced, not swallowed,
 *   - aggregation returns honest zeros only when there are genuinely no rows.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import { recordUsage, aggregateUsage, UsageLedgerError } from "@/lib/model-gateway/usage-ledger";

beforeEach(() => {
  mockQuery.mockReset();
});

describe("recordUsage — validation (no fabrication)", () => {
  it("rejects a missing providerKey", async () => {
    await expect(
      recordUsage({ providerKey: "", model: "m", inputTokens: 0, outputTokens: 0 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("rejects a missing model", async () => {
    await expect(
      recordUsage({ providerKey: "p", model: "", inputTokens: 0, outputTokens: 0 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
  });

  it("rejects negative input tokens", async () => {
    await expect(
      recordUsage({ providerKey: "p", model: "m", inputTokens: -1, outputTokens: 0 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
  });

  it("rejects non-integer tokens", async () => {
    await expect(
      recordUsage({ providerKey: "p", model: "m", inputTokens: 1.5, outputTokens: 0 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
  });

  it("rejects negative cost", async () => {
    await expect(
      recordUsage({ providerKey: "p", model: "m", inputTokens: 0, outputTokens: 0, costCents: -5 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
  });
});

describe("recordUsage — happy path", () => {
  it("records a real measurement and returns the row id", async () => {
    mockQuery.mockResolvedValue({ rows: [{ id: "u-1" }], rowCount: 1 });
    const id = await recordUsage({
      agentKey: "orchestrator",
      providerKey: "ollama-local",
      model: "qwen3:1.7b",
      inputTokens: 120,
      outputTokens: 45,
      costCents: 0,
    });
    expect(id).toBe("u-1");
    const call = mockQuery.mock.calls[0];
    expect(String(call[0])).toMatch(/INSERT INTO public\.omniroute_usage_ledger/);
    // The real values are bound, not fabricated.
    expect(call[1]).toContain(120);
    expect(call[1]).toContain(45);
  });

  it("defaults unknown cost to 0 (honest unknown, not fabricated)", async () => {
    mockQuery.mockResolvedValue({ rows: [{ id: "u-2" }], rowCount: 1 });
    await recordUsage({ providerKey: "p", model: "m", inputTokens: 10, outputTokens: 5 });
    const params = mockQuery.mock.calls[0][1] as unknown[];
    // costCents is the 7th bound value (index 6).
    expect(params[6]).toBe(0);
  });

  it("surfaces a 0-row write instead of swallowing it", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(
      recordUsage({ providerKey: "p", model: "m", inputTokens: 0, outputTokens: 0 }),
    ).rejects.toBeInstanceOf(UsageLedgerError);
  });
});

describe("aggregateUsage — honest aggregation", () => {
  it("sums real usage", async () => {
    mockQuery.mockResolvedValue({
      rows: [{ rows: "3", input_tokens: "300", output_tokens: "150", cost_cents: "12" }],
      rowCount: 1,
    });
    const agg = await aggregateUsage({ agentKey: "orchestrator" });
    expect(agg.rows).toBe(3);
    expect(agg.inputTokens).toBe(300);
    expect(agg.outputTokens).toBe(150);
    expect(agg.costCents).toBe(12);
  });

  it("returns zeros only when there are genuinely no rows", async () => {
    mockQuery.mockResolvedValue({
      rows: [{ rows: "0", input_tokens: "0", output_tokens: "0", cost_cents: "0" }],
      rowCount: 1,
    });
    const agg = await aggregateUsage({});
    expect(agg.rows).toBe(0);
    expect(agg.inputTokens).toBe(0);
  });

  it("applies the agent + since filters", async () => {
    mockQuery.mockResolvedValue({
      rows: [{ rows: "0", input_tokens: "0", output_tokens: "0", cost_cents: "0" }],
      rowCount: 1,
    });
    await aggregateUsage({ agentKey: "a", since: "2026-12-01T00:00:00Z" });
    const call = mockQuery.mock.calls[0];
    expect(String(call[0])).toMatch(/agent_key = \$1/);
    expect(String(call[0])).toMatch(/created_at >= \$2/);
    expect(call[1]).toEqual(["a", "2026-12-01T00:00:00Z"]);
  });
});