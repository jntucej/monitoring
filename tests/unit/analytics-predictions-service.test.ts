import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { findAnomalyCandidates } from "@/server/repositories/predictions/findAnomalies";
import { generatePredictions } from "@/lib/predictive";

describe("findAnomalyCandidates (real movement_logs baseline)", () => {
  beforeEach(() => mockQuery.mockReset());

  it("queries movement_logs instead of returning hardcoded fake metrics", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ day: "2026-12-18", actual: 420, expected: 150, std_dev: 40 }],
    });

    const candidates = await findAnomalyCandidates();

    expect(mockQuery).toHaveBeenCalledTimes(1);
    const sql = String(mockQuery.mock.calls[0][0]);
    expect(sql).toContain("movement_logs");
    expect(candidates).toEqual([
      { metric: "Daily gate scans (2026-12-18)", actual: 420, expected: 150, stdDev: 40 },
    ]);
  });

  it("returns an empty list (not fabricated anomalies) when there is no source data", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await expect(findAnomalyCandidates()).resolves.toEqual([]);
  });
});

describe("generatePredictions (honest baseline)", () => {
  beforeEach(() => mockQuery.mockReset());

  it("returns no predictions when movement_logs has no recent rows", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const predictions = await generatePredictions();

    expect(predictions).toEqual([]);
    // Only the read query ran — no insert of invented predictions.
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("derives predictions from real hourly counts and persists them", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          { bucket: "2026-12-18T10:00:00Z", count: 10 },
          { bucket: "2026-12-18T11:00:00Z", count: 14 },
          { bucket: "2026-12-18T12:00:00Z", count: 12 },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const predictions = await generatePredictions();

    expect(predictions).toHaveLength(6);
    expect(predictions.every((p) => p.model_version === "v1.2-exp-smooth")).toBe(true);
    expect(predictions.every((p) => p.type === "traffic")).toBe(true);
    // Values come from the observed level (~12), never the old 120+ fallback.
    expect(predictions[0].predicted_value).toBeLessThan(30);
    expect(mockQuery).toHaveBeenCalledTimes(2);
    const insertSql = String(mockQuery.mock.calls[1][0]);
    expect(insertSql).toContain("INSERT INTO predictions");
    // No synthetic attendance/pass_volume rows are appended.
    expect(predictions.some((p) => p.type !== "traffic")).toBe(false);
  });
});
