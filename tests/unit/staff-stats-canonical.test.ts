import { describe, it, expect } from "vitest";
import {
  PEOPLE_ROLE_GROUPS,
  ROLE_TO_PEOPLE_GROUP,
  isRestrictedStatus,
  summarizePeopleCounts,
  type PeopleStatusCountRow,
} from "@/lib/peopleCounts";

describe("canonical staff-role partition used by /api/staff/stats", () => {
  it("every non-student role maps to exactly one group, and `principal` is not double-counted", () => {
    // The STAFF_ROLES set is the complement of the students group.
    const staffRoles = Object.keys(ROLE_TO_PEOPLE_GROUP).filter(
      (role) => ROLE_TO_PEOPLE_GROUP[role] !== "students",
    );

    // `principal` must appear exactly once across ROLE_GROUPS.
    const principalOccurrences = (Object.values(PEOPLE_ROLE_GROUPS) as readonly string[][]).filter(
      (roles) => roles.includes("principal"),
    ).length;
    expect(principalOccurrences).toBe(1);
    expect(ROLE_TO_PEOPLE_GROUP.principal).toBe("staff");

    // Every staff role must be in exactly one bucket.
    const seen = new Map<string, string[]>();
    for (const [group, roles] of Object.entries(PEOPLE_ROLE_GROUPS)) {
      for (const role of roles) {
        const groups = seen.get(role) ?? [];
        groups.push(group);
        seen.set(role, groups);
      }
    }
    for (const role of staffRoles) {
      expect(seen.get(role)?.length, `role ${role} must be in exactly one bucket`).toBe(1);
    }
  });

  it("covers dean, controllers, and other canonical staff roles", () => {
    const expectedStaffRoles = [
      "dean",
      "chief_warden",
      "controller_examinations",
      "addl_controller_academic",
      "addl_controller_results",
      "addl_controller_automation",
      "exam_branch",
      "exam_superintendent",
      "oie",
      "mess_incharge",
      "emo",
      "hostel_manager",
      "supervisor",
      "operator",
      "caretaker",
      "deputy_warden",
    ];
    const staffRoleSet = new Set(
      Object.keys(ROLE_TO_PEOPLE_GROUP).filter((r) => ROLE_TO_PEOPLE_GROUP[r] !== "students"),
    );
    for (const role of expectedStaffRoles) {
      expect(staffRoleSet.has(role), `canonical role ${role} must be in staff set`).toBe(true);
    }
  });

  it("restricted bucket semantics match the /api/staff/stats `suspended` field", () => {
    // The stats endpoint's `suspended` field is the restricted count.
    const rows: PeopleStatusCountRow[] = [
      { role: "faculty", status: "ACTIVE", count: 10 },
      { role: "faculty", status: "SUSPENDED", count: 2 },
      { role: "faculty", status: "LOCKED", count: 1 },
      { role: "faculty", status: "DISABLED", count: 1 },
      { role: "worker", status: "DEPROVISIONED", count: 3 },
    ];
    const counts = summarizePeopleCounts(rows);
    expect(counts.restricted).toBe(4); // SUSPENDED + LOCKED + DISABLED
    expect(counts.deprovisioned).toBe(3);
    // isRestrictedStatus mirrors the route-level filter.
    expect(isRestrictedStatus("SUSPENDED")).toBe(true);
    expect(isRestrictedStatus("LOCKED")).toBe(true);
    expect(isRestrictedStatus("DISABLED")).toBe(true);
    expect(isRestrictedStatus("ACTIVE")).toBe(false);
    expect(isRestrictedStatus("DEPROVISIONED")).toBe(false);
  });
});
