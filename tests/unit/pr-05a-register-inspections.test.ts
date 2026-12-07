import { describe, expect, it } from "vitest";
import {
  buildGateInspection,
  buildHostelInspection,
  buildDepartmentInspection,
  buildDelegationInspection,
  buildExamInspection,
  buildAuditInspection,
} from "@/lib/principal/registerInspections";
import {
  buildStaffRosterRowInspection,
  type StaffRosterRowRecord,
} from "@/app/(approver)/principal/_shared/entityInspectionModels";

describe("register inspection builders (PR-05A)", () => {
  it("staff roster row → earth-level overview + assignment + gate activity + full-record CTA", () => {
    const row: StaffRosterRowRecord = {
      user_id: "u-1",
      name: "A. Clerk",
      role: "staff",
      status: "ACTIVE",
      designation: "Accounts Clerk",
      department_name: "Central Office",
      department_code: "CO",
      leadership_category: "admin_desk",
      first_in: "2026-12-07T06:00:00Z",
      last_out: "2026-12-07T14:30:00Z",
      current_status: "OUT",
      open_approvals: 2,
      open_watches: 0,
      last_activity_at: "2026-12-07T14:30:00Z",
    };
    const i = buildStaffRosterRowInspection(row);
    expect(i.kind).toBe("staff_row");
    expect(i.title).toBe("A. Clerk");
    expect(i.sections[0].title).toBe("Overview");
    // The long "gate activity" section must be collapsible (pinned hierarchy rule).
    expect(
      i.sections.find((s) => /gate/i.test(s.title))?.collapsible,
    ).toBe(true);
    // Deepest layer: full person record CTA with the row's id.
    expect(i.detailHref).toContain("person=u-1");
    // SLA load surfaced in the status badge when open approvals > 0.
    // `badge()` returns a React element; the text lives in its props.
    expect(JSON.stringify(i.status)).toContain("2 OPEN");
  });

  it("gate row → overview + gate-detail action", () => {
    const i = buildGateInspection({ id: "g1", name: "Main Gate", code: "G1", status: "ACTIVE" });
    expect(i.kind).toBe("gate");
    expect(i.title).toBe("Main Gate");
    expect(i.detailHref).toContain("/principal/operations/gates");
    expect(i.sections[0].title).toBe("Overview");
  });

  it("hostel row → overview + hostel-activity action", () => {
    const i = buildHostelInspection({ name: "Hostel A", capacity: 120, occupied: 95 });
    expect(i.kind).toBe("hostel");
    expect(i.sections.some((s) => s.title === "Overview")).toBe(true);
    expect(i.detailHref).toContain("/principal/operations/hostel");
  });

  it("department row → faculty/student/attendance + pending-matters action", () => {
    const i = buildDepartmentInspection({
      code: "CSE",
      name: "Computer Science",
      hodName: "Dr. X",
      faculty: 12,
      students: 300,
      ratio: 25,
      attendancePct: 84,
    });
    expect(i.kind).toBe("department");
    expect(i.detailHref).toContain("/principal/people/departments");
  });

  it("delegation row → scope/expiry + review action", () => {
    const i = buildDelegationInspection({
      id: "d1",
      delegate_role: "exams",
      scope: "full",
      status: "ACTIVE",
      expires_at: null,
    });
    expect(i.kind).toBe("delegation");
    expect(i.detailHref).toContain("/principal/governance/delegations");
    expect(i.subtitle).toBe("full");
  });

  it("exam exception row → student/reason + case-review action", () => {
    const i = buildExamInspection({ id: "e1", ticket_number: "T-9", student_name: "Ravi", reason: "Clearance", status: "PENDING" });
    expect(i.kind).toBe("exam_case");
    expect(i.title).toContain("Ravi");
    expect(i.detailHref).toContain("/principal/examinations");
  });

  it("audit event row → actor/role/details", () => {
    const i = buildAuditInspection({ id: "a1", action: "approval", user_name: "Dr. P", user_role: "PRINCIPAL", timestamp: "2026-11-23T10:00:00Z" });
    expect(i.kind).toBe("audit_event");
    expect(i.sections.some((s) => s.title === "Details")).toBe(true);
  });
});
