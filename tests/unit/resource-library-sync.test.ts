import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (cb: (c: any) => unknown) => cb({ query: mockQuery }),
}));

import { syncResourceSpaces, listSpaces } from "@/lib/resource-library/sync";

describe("Academic Resource Library - sync idempotency", () => {
  beforeEach(() => mockQuery.mockReset());

  it("inserts spaces from faculty assignments and is idempotent", async () => {
    // discoverLinks returns 2 rows
    mockQuery
      .mockResolvedValueOnce({ rows: [{ class_id: "c1", subject_code: "CS101", department_id: "D1" }, { class_id: "c2", subject_code: "MA201", department_id: "D2" }] })
      // first insert returns id
      .mockResolvedValueOnce({ rows: [{ id: "s1" }] })
      .mockResolvedValueOnce({ rows: [] }) // audit insert
      .mockResolvedValueOnce({ rows: [{ id: "s2" }] })
      .mockResolvedValueOnce({ rows: [] });

    const r = await syncResourceSpaces();
    expect(r.created).toBe(2);
    expect(r.total).toBe(2);

    // Second run: both ON CONFLICT DO NOTHING → 0 created
    mockQuery
      .mockResolvedValueOnce({ rows: [{ class_id: "c1", subject_code: "CS101", department_id: "D1" }, { class_id: "c2", subject_code: "MA201", department_id: "D2" }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const r2 = await syncResourceSpaces();
    expect(r2.created).toBe(0);
    expect(r2.existing).toBe(2);
  });
});
