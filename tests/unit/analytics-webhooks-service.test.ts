import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { getWebhooksDataset } from "@/server/services/analytics/webhooks";

describe("getWebhooksDataset (real outbox-event service)", () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it("returns an empty dataset when the outbox has no events (honest empty state)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // countEventsByDay
      .mockResolvedValueOnce({ rows: [] }); // findDeadLetters
    const ds = await getWebhooksDataset(14);
    expect(ds.predictions).toHaveLength(14);
    expect(ds.predictions.every((p) => p.predicted_value === 0)).toBe(true);
    expect(ds.anomalies).toHaveLength(0);
  });

  it("maps DEAD_LETTER outbox events into the WebhooksDataset contract", async () => {
    const today = new Date().toISOString().slice(0, 10);
    mockQuery
      .mockResolvedValueOnce({ rows: [{ day: today, total: 5 }]})
      .mockResolvedValueOnce({
        rows: [
          { event_type: "autopilot.mission.failed", status: "DEAD_LETTER", created_at: "2026-12-10T09:00:00Z" },
        ],
      });
    const ds = await getWebhooksDataset(14);
    const dayRow = ds.predictions.find((p) => p.target === today)!;
    expect(dayRow.predicted_value).toBe(5);
    expect(ds.anomalies).toHaveLength(1);
    expect(ds.anomalies[0].metric).toBe("autopilot.mission.failed");
  });
});
