import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import {
  PEOPLE_ROLE_GROUPS,
  ROLE_TO_PEOPLE_GROUP,
  summarizePeopleCounts,
  getPeopleCounts,
  isRestrictedStatus,
  type PeopleStatusCountRow,
} from "@/lib/peopleCounts";

describe("peopleCounts (canonical Postgres people counts)", () => {
  beforeEach(() => mockQuery.mockReset());

  it("assigns every known role to exactly one group (no principal double-count)", () => {
    const seen = new Map<string, string>();
    for (const [group, roles] of Object.entries(PEOPLE_ROLE_GROUPS)) {
      for (const role of roles) {
        expect(seen.has(role), `role ${role} appears in ${seen.get(role)} and ${group}`).toBe(false);
        seen.set(role, group);
      }
    }
    expect(ROLE_TO_PEOPLE_GROUP.principal).toBe("staff");
    expect(ROLE_TO_PEOPLE_GROUP.faculty).toBe("faculty");
    expect(ROLE_TO_PEOPLE_GROUP.worker).toBe("workers");
    expect(ROLE_TO_PEOPLE_GROUP.supervisor).toBe("security");
  });

  it("summarizes statuses explicitly: restricted = SUSPENDED + LOCKED + DISABLED, deprovisioned separate", () => {
    const rows: PeopleStatusCountRow[] = [
      { role: "student", status: "ACTIVE", count: 10 },
      { role: "student", status: "SUSPENDED", count: 2 },
      { role: "student", status: "LOCKED", count: 1 },
      { role: "student", status: "DISABLED", count: 1 },
      { role: "student", status: "DEPROVISIONED", count: 3 },
      { role: "faculty", status: "ACTIVE", count: 4 },
      { role: "faculty", status: "SUSPENDED", count: 1 },
      { role: "principal", status: "ACTIVE", count: 1 },
    ];

    const counts = summarizePeopleCounts(rows);

    expect(counts.total).toBe(23);
    expect(counts.active).toBe(15);
    expect(counts.suspended).toBe(3);
    expect(counts.locked).toBe(1);
    expect(counts.disabled).toBe(1);
    expect(counts.deprovisioned).toBe(3);
    // Restricted deliberately excludes DEPROVISIONED (a terminal state).
    expect(counts.restricted).toBe(5);
    expect(counts.activePct).toBe(Math.round((15 / 23) * 100));

    expect(counts.byGroup.students.total).toBe(17);
    expect(counts.byGroup.students.active).toBe(10);
    expect(counts.byGroup.students.restricted).toBe(4);
    expect(counts.byGroup.students.deprovisioned).toBe(3);
    expect(counts.byGroup.students.byRole.student).toBe(17);

    // principal counted once, in staff only
    expect(counts.byGroup.staff.total).toBe(1);
    expect(counts.byGroup.faculty.total).toBe(5);
    expect(counts.byGroup.faculty.active).toBe(4);
    expect(counts.byGroup.faculty.suspended).toBe(1);

    // group totals partition the whole users table
    const groupTotal = Object.values(counts.byGroup).reduce((s, g) => s + g.total, 0);
    expect(groupTotal).toBe(counts.total);
  });

  it("puts unknown roles and lowercase statuses into honest buckets", () => {
    const counts = summarizePeopleCounts([
      { role: "warden", status: "ACTIVE", count: 2 },
      { role: "student", status: "active", count: 1 },
    ]);

    expect(counts.byGroup.other.total).toBe(2);
    expect(counts.byGroup.other.byRole.warden).toBe(2);
    expect(counts.byGroup.students.active).toBe(1);
    expect(counts.active).toBe(3);
  });

  it("marks only SUSPENDED/LOCKED/DISABLED as restricted (not ACTIVE/DEPROVISIONED)", () => {
    expect(isRestrictedStatus("SUSPENDED")).toBe(true);
    expect(isRestrictedStatus("LOCKED")).toBe(true);
    expect(isRestrictedStatus("DISABLED")).toBe(true);
    expect(isRestrictedStatus("ACTIVE")).toBe(false);
    expect(isRestrictedStatus("DEPROVISIONED")).toBe(false);
  });

  it("getPeopleCounts reads grouped rows from Postgres users and never fabricated constants", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        { role: "student", status: "ACTIVE", count: 6 },
        { role: "worker", status: "ACTIVE", count: 2 },
      ],
    });

    const counts = await getPeopleCounts();

    expect(mockQuery).toHaveBeenCalledTimes(1);
    const sql = String(mockQuery.mock.calls[0][0]);
    expect(sql).toMatch(/FROM\s+(public\.)?users/i);
    expect(sql).toMatch(/GROUP BY\s+role,\s*status/i);
    expect(counts.total).toBe(8);
    expect(counts.byGroup.students.active).toBe(6);
    expect(counts.byGroup.workers.total).toBe(2);
  });
});
