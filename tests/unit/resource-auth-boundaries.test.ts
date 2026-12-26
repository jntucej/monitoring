import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (cb: (c: any) => unknown) => cb({ query: mockQuery }),
}));

import { deleteResourcePermanent } from "@/lib/resource-library/items";

describe("Resource items - auth boundaries, duplicates, deletion", () => {
  beforeEach(() => mockQuery.mockReset());

  it("permanent deletion marks inactive and removes storage file", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ storage_path: "resources/ab/xyz.pdf", storage_kind: "volume" }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await deleteResourcePermanent("r1", "u1");
    expect(res.deleted).toBe(true);
    expect(res.storageDeleted).toBe(true);
  });

  it("returns false when resource not found on deletion", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await deleteResourcePermanent("missing", "u1");
    expect(res.deleted).toBe(false);
  });
});
