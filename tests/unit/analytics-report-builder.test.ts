/**
 * tests/unit/analytics-report-builder.test.ts — the advanced-analytics report
 * executor enforces a fixed dataset/field whitelist and parameterizes every
 * value. No arbitrary table/column names can reach the SQL string.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const queryMock = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import {
  executeReport,
  ReportSpecError,
  DATASETS,
  type ReportSpec,
} from "@/server/services/analytics/report-builder";

beforeEach(() => {
  queryMock.mockReset();
  queryMock.mockResolvedValue({ rows: [] });
});

const spec = (over: Partial<ReportSpec> = {}): ReportSpec => ({
  dataset: "gate_events",
  metrics: [{ field: "direction", agg: "count" }],
  ...over,
});

describe("dataset whitelist", () => {
  it("rejects a dataset that is not in the registry", async () => {
    await expect(executeReport(spec({ dataset: "secrets" })))
      .rejects.toThrowError(ReportSpecError);
    await expect(executeReport(spec({ dataset: "users" })))
      .rejects.toThrow("Unknown dataset");
  });

  it("exposes only known, real tables", () => {
    for (const ds of Object.values(DATASETS)) {
      expect(ds.table.startsWith("public.")).toBe(true);
      expect(Object.keys(ds.fields).length).toBeGreaterThan(0);
    }
  });
});

describe("field whitelist", () => {
  it("rejects a field the dataset does not expose", async () => {
    await expect(
      executeReport(spec({ metrics: [{ field: "password_hash", agg: "count" }] })),
    ).rejects.toThrow("is not available");
  });

  it("rejects filters and groupings on unknown fields", async () => {
    await expect(
      executeReport(spec({ filters: [{ field: "nope", op: "eq", value: "1" }] })),
    ).rejects.toThrow("is not available");
    await expect(
      executeReport(spec({ groupBy: ["nope"] })),
    ).rejects.toThrow("is not available");
  });
});

describe("aggregation rules", () => {
  it("rejects sum/avg on a non-numeric field", async () => {
    await expect(
      executeReport(spec({ metrics: [{ field: "direction", agg: "sum" }] })),
    ).rejects.toThrow("requires a numeric field");
  });

  it("rejects an unknown aggregation", async () => {
    await expect(
      executeReport(spec({ metrics: [{ field: "direction", agg: "median" as never }] })),
    ).rejects.toThrow("Unknown aggregation");
  });

  it("rejects an unknown date bucket", async () => {
    await expect(
      executeReport(spec({ groupBy: ["date:timestamp:decade"] })),
    ).rejects.toThrow("Unknown date bucket");
  });
});

describe("parameterization + caps", () => {
  it("builds one parameterized query: whitelist identifiers, $n values", async () => {
    await executeReport(
      spec({
        metrics: [{ field: "direction", agg: "count" }, { field: "timestamp", agg: "count" }],
        groupBy: ["direction", "date:timestamp:day"],
        filters: [{ field: "location_name", op: "contains", value: "main" }],
        rangeDays: 400, // over the 366 cap
        limit: 9999,    // over the 500 cap
      }),
    );
    const [sql, params] = queryMock.mock.calls[0] as [string, unknown[]];
    // Only whitelisted identifiers appear as bare tokens; no user text.
    expect(sql).toContain("public.movement_logs");
    expect(sql).toContain("location_name::text ILIKE");
    expect(sql).toContain("date_trunc('day', timestamp)");
    // rangeDays capped to 366, limit capped to 500.
    expect(params).toContain(366);
    expect(params).toContain(500);
    // The "contains" value is a parameter, not spliced into SQL.
    expect(params).toContain("%main%");
    expect(sql).not.toContain("main%");
    // LIMIT is parameterized.
    expect(sql).toMatch(/LIMIT \$\d+$/);
  });

  it("caps the range at 366 days even when smaller values are given", async () => {
    await executeReport(spec({ rangeDays: 1 }));
    const params = queryMock.mock.calls[0][1] as unknown[];
    expect(params[0]).toBe(1);
  });
});
