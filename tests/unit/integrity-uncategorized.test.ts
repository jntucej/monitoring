import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import { listUncategorized, UNCATEGORIZED_RULES } from "@/lib/integrity/uncategorized";
import type { AuthContext } from "@/lib/authContext";

const auth = (role: string, userId = "u-1"): AuthContext =>
  ({ role, userId, sessionVersion: 1 }) as unknown as AuthContext;

beforeEach(() => mockQuery.mockReset());

describe("listUncategorized (the shared side-bucket)", () => {
  it("groups one person's multiple open required-link issues into missing_fields", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            user_id: "s-1",
            name: "S1",
            role: "student",
            missing_rules: ["I-01-student-without-details", "I-03-missing-current-enrollment"],
            first_detected: "2026-12-01T00:00:00Z",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ n: 1 }] });

    const r = await listUncategorized({ auth: auth("admin"), limit: 10, page: 1 });
    expect(r.people).toHaveLength(1);
    expect(r.people[0].userId).toBe("s-1");
    expect(r.people[0].missingFields).toEqual([
      "I-01-student-without-details",
      "I-03-missing-current-enrollment",
    ]);
    expect(r.total).toBe(1);
    expect(r.scoped).toBe(false);
  });

  it("admin sees the institution view (no scope conditions, 2 queries total)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ n: 0 }] });
    const r = await listUncategorized({ auth: auth("admin") });
    expect(r.people).toEqual([]);
    // No dept-lookup query for privileged roles.
    const firstSql = String(mockQuery.mock.calls[0][0]);
    expect(firstSql).not.toContain("owner_scope");
  });

  it("HOD with no department is scoped to nothing (no leakage)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ uuid: null, code: null }] }); // dept lookup → none
    const r = await listUncategorized({ auth: auth("hod") });
    expect(r.people).toEqual([]);
    expect(r.scoped).toBe(true);
    // Only the dept lookup ran — no institution-wide read.
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("HOD is scoped to their department (code as owner_scope)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ code: "CSE" }] }) // dept lookup (code only, D-022)
      .mockResolvedValueOnce({ rows: [] }) // people (scoped)
      .mockResolvedValueOnce({ rows: [{ n: 0 }] }); // total (scoped)
    await listUncategorized({ auth: auth("hod") });
    const peopleSql = String(mockQuery.mock.calls[1][0]);
    const peopleParams = mockQuery.mock.calls[1][1];
    expect(peopleSql).toContain("owner_scope = ANY(ARRAY[$1]::text[])");
    expect(peopleParams).toEqual(["CSE", 50, 0]);
  });

  it("ownerScopeIn narrows a privileged view to a department (roster side-bucket case)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // people
      .mockResolvedValueOnce({ rows: [{ n: 0 }] }); // total
    await listUncategorized({
      auth: auth("admin"),
      ownerScopeIn: ["dept-uuid", "CSE"],
    });
    const peopleSql = String(mockQuery.mock.calls[0][0]);
    const peopleParams = mockQuery.mock.calls[0][1];
    expect(peopleSql).toContain("owner_scope = ANY(ARRAY[$1,$2]::text[])");
    // ownerScopeIn params come first, then limit/offset.
    expect(peopleParams).toEqual(["dept-uuid", "CSE", 50, 0]);
  });

  it("faculty see only their own entity (their unwired links)", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // people
      .mockResolvedValueOnce({ rows: [{ n: 0 }] }); // total
    await listUncategorized({ auth: auth("faculty", "f-1") });
    const sql = String(mockQuery.mock.calls[0][0]);
    expect(sql).toContain("entity_id = $1::uuid");
    expect(mockQuery.mock.calls[0][1]).toContain("f-1");
  });

  it("only required-relationship rules feed the bucket", () => {
    expect(UNCATEGORIZED_RULES).toEqual(
      expect.arrayContaining(["I-01-student-without-details", "I-03-missing-current-enrollment"]),
    );
    // I-06 (roster drift) is NOT a required link — it must not feed the bucket.
    expect(UNCATEGORIZED_RULES).not.toContain("I-06-class-roster-drift");
  });
});
