import { describe, it, expect } from "vitest";
import {
  ROLE_TO_LEADERSHIP_CATEGORY,
  groupRosterRows,
  filterRoster,
  annotateRosterRow,
  type RosterInputRow,
} from "@/lib/staff-roster";

/** Minimal valid input row (all nullable fields present). */
function row(overrides: Partial<RosterInputRow> & { user_id: string }): RosterInputRow {
  return {
    user_id: "u",
    name: "Person",
    email: "p@x.org",
    phone: null,
    role: "staff",
    status: "ACTIVE",
    designation: null,
    department_code: null,
    department_name: null,
    staff_category: null,
    first_in: null,
    last_out: null,
    last_activity_at: null,
    open_approvals: 0,
    open_watches: 0,
    ...overrides,
  };
}

describe("staff-roster: role → leadership-category mapping", () => {
  it("maps the academic & examination roles to academic_exam", () => {
    for (const r of ["faculty", "hod", "dean", "oie", "exam_branch", "principal", "vice_principal"]) {
      expect(ROLE_TO_LEADERSHIP_CATEGORY[r]).toBe("academic_exam");
    }
  });

  it("maps the admin / desk / office roles to admin_desk", () => {
    for (const r of ["admin", "sysadmin", "staff", "operator", "caretaker"]) {
      expect(ROLE_TO_LEADERSHIP_CATEGORY[r]).toBe("admin_desk");
    }
  });

  it("maps the hostel / estate / security roles to hostel_estate_security_library", () => {
    for (const r of ["chief_warden", "deputy_warden", "hostel_manager", "supervisor", "worker"]) {
      expect(ROLE_TO_LEADERSHIP_CATEGORY[r]).toBe("hostel_estate_security_library");
    }
  });

  it("leaves unknown roles uncategorized", () => {
    const a = annotateRosterRow(row({ role: "mystery_role" }));
    expect(a.leadership_category).toBe("uncategorized");
  });
});

describe("staff-roster: grouping + KPI aggregation", () => {
  it("groups rows by category and aggregates the KPI strip", () => {
    const inputs = [
      row({ user_id: "1", role: "faculty", open_approvals: 2 }),
      row({ user_id: "2", role: "faculty", status: "SUSPENDED" }),
      row({ user_id: "3", role: "staff", open_approvals: 1 }),
      row({ user_id: "4", role: "worker" }),
    ];
    const { groups, total, active, open_approvals } = groupRosterRows(inputs);
    expect(total).toBe(4);
    expect(active).toBe(3); // all except the SUSPENDED faculty
    expect(open_approvals).toBe(3);
    const byCat = new Map(groups.map((g) => [g.category, g]));
    expect(byCat.get("academic_exam")?.count).toBe(2);
    expect(byCat.get("academic_exam")?.active).toBe(1);
    expect(byCat.get("admin_desk")?.count).toBe(1);
    expect(byCat.get("hostel_estate_security_library")?.count).toBe(1);
    // Empty categories are omitted.
    expect(byCat.has("technical_lab")).toBe(false);
    expect(byCat.has("outsourced_contract")).toBe(false);
  });

  it("derives campus presence from first_in / last_out", () => {
    expect(annotateRosterRow(row({ first_in: "09:00", last_out: null })).current_status).toBe("IN");
    expect(annotateRosterRow(row({ first_in: "09:00", last_out: "17:00" })).current_status).toBe("OUT");
    expect(annotateRosterRow(row({ first_in: null, last_out: null })).current_status).toBe("UNKNOWN");
  });
});

describe("staff-roster: filters", () => {
  const inputs = [
    row({ user_id: "1", role: "faculty", name: "Dr. A", designation: "HOD", department_code: "CSE" }),
    row({ user_id: "2", role: "staff", name: "B Clerk", designation: "Accounts Clerk", department_code: "CO" }),
    row({ user_id: "3", role: "worker", name: "C Worker" }),
  ];
  const groups = groupRosterRows(inputs).groups;

  it("filters by category", () => {
    const filtered = filterRoster(groups, { category: "admin_desk" });
    expect(filtered.flatMap((g) => g.rows)).toHaveLength(1);
    expect(filtered[0].rows[0].user_id).toBe("2");
  });

  it("filters by role", () => {
    const filtered = filterRoster(groups, { role: "worker" });
    expect(filtered.flatMap((g) => g.rows)).toHaveLength(1);
    expect(filtered[0].rows[0].user_id).toBe("3");
  });

  it("filters by free-text search across name / designation / role", () => {
    expect(filterRoster(groups, { search: "clerk" }).flatMap((g) => g.rows).map((r) => r.user_id)).toEqual(["2"]);
    expect(filterRoster(groups, { search: "worker" }).flatMap((g) => g.rows).map((r) => r.user_id)).toEqual(["3"]);
    expect(filterRoster(groups, { search: "Dr" }).flatMap((g) => g.rows).map((r) => r.user_id)).toEqual(["1"]);
  });

  it("applies multiple filters conjunctively", () => {
    const filtered = filterRoster(groups, { category: "academic_exam", search: "HOD" });
    expect(filtered.flatMap((g) => g.rows).map((r) => r.user_id)).toEqual(["1"]);
  });

  it("drops empty groups after filtering", () => {
    const filtered = filterRoster(groups, { category: "academic_exam" });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].category).toBe("academic_exam");
  });
});
