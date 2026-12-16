import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the postgres layer so the service runs against canned rows.
const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { getTrafficDataset } from "@/server/services/analytics/traffic";

describe("getTrafficDataset (real gate-traffic service)", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("returns an empty dataset when there are no gate exceptions (honest empty state, no fabricated data)", async () => {
    // countEventsByDay -> empty day list after fill means the underlying
    // query returned no rows; findAnomalies -> no rows.
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // countEventsByDay
      .mockResolvedValueOnce({ rows: [] }); // findAnomalies

    const ds = await getTrafficDataset(14);
    // 14 days are always present (filled with 0 totals) but mean=0, band=0.
    expect(ds.predictions).toHaveLength(14);
    expect(ds.predictions.every((p) => p.predicted_value === 0)).toBe(true);
    expect(ds.anomalies).toHaveLength(0);
  });

  it("maps real gate_exceptions rows into the TrafficDataset contract", async () => {
    const today = new Date().toISOString().slice(0, 10);
    mockQuery
      .mockResolvedValueOnce({ rows: [{ day: today, total: 7 }]}) // countEventsByDay
      .mockResolvedValueOnce({
        rows: [
          {
            event_type: "late_exit",
            gate_id: "g-1",
            severity: "critical",
            created_at: "2026-12-10T09:00:00Z",
          },
          {
            event_type: "no_pass",
            gate_id: "g-2",
            severity: "high",
            created_at: "2026-12-09T08:00:00Z",
          },
        ],
      }); // findAnomalies

    const ds = await getTrafficDataset(14);
    // One real day with 7 events.
    const dayRow = ds.predictions.find((p) => p.target === today)!;
    expect(dayRow.predicted_value).toBe(7);
    // Both anomalies mapped, critical first (severity ordering by z_score).
    expect(ds.anomalies).toHaveLength(2);
    expect(ds.anomalies[0].severity).toBe("critical");
    expect(ds.anomalies[0].metric).toBe("late_exit");
    expect(ds.anomalies[1].metric).toBe("no_pass");
  });

  it("fills missing days with zero so the chart series stays continuous", async () => {
    // Query returns only 1 of the requested 14 days; the other 13 are 0.
    // (Relative date: a hardcoded day rots out of the 14-day window.)
    const recentDay = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    mockQuery
      .mockResolvedValueOnce({ rows: [{ day: recentDay, total: 3 }]})
      .mockResolvedValueOnce({ rows: [] });
    const ds = await getTrafficDataset(14);
    expect(ds.predictions).toHaveLength(14);
    expect(ds.predictions.filter((p) => p.predicted_value === 0)).toHaveLength(13);
    expect(ds.predictions.filter((p) => p.predicted_value === 3)).toHaveLength(1);
  });
});
