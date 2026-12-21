import { describe, it, expect } from "vitest";
import {
  MASTER_TEMPLATE_SCOPE,
  REGULATION_WORKLOAD_SCOPE,
  SECTION_TIMETABLE_SCOPE,
  buildChangeRequestBundle,
  computeWorkloadDiff,
  fallbackTimetableGovernance,
  resolveTimetableAuthority,
  scopeForAction,
} from "@/lib/kernel/timetable-governance";

const gov = fallbackTimetableGovernance();

describe("timetable governance — DB-driven Steward → Owner → Custodian", () => {
  it("maps actions to the three governance scopes", () => {
    expect(scopeForAction("master_template")).toBe(MASTER_TEMPLATE_SCOPE);
    expect(scopeForAction("template_publish")).toBe(MASTER_TEMPLATE_SCOPE);
    expect(scopeForAction("regulation_workload")).toBe(
      REGULATION_WORKLOAD_SCOPE,
    );
    expect(scopeForAction("workload_reconcile")).toBe(
      REGULATION_WORKLOAD_SCOPE,
    );
    expect(scopeForAction("allocate_subject")).toBe(SECTION_TIMETABLE_SCOPE);
  });

  it("resolves steward, owner and custodian roles for section timetables", () => {
    const steward = resolveTimetableAuthority(
      "admin",
      SECTION_TIMETABLE_SCOPE,
      gov,
    );
    expect(steward).toMatchObject({
      authority: "STEWARD",
      allowed: true,
      nextAuthority: null,
    });

    const owner = resolveTimetableAuthority(
      "hod",
      SECTION_TIMETABLE_SCOPE,
      gov,
    );
    expect(owner).toMatchObject({
      authority: "OWNER",
      allowed: true,
      nextAuthority: null,
    });

    const custodian = resolveTimetableAuthority(
      "sysadmin",
      SECTION_TIMETABLE_SCOPE,
      gov,
    );
    expect(custodian).toMatchObject({
      authority: "CUSTODIAN",
      allowed: true,
      nextAuthority: null,
    });
  });

  it("resolves owner for master template + regulation workload scopes", () => {
    for (const scope of [MASTER_TEMPLATE_SCOPE, REGULATION_WORKLOAD_SCOPE]) {
      expect(resolveTimetableAuthority("principal", scope, gov)).toMatchObject({
        authority: "OWNER",
        allowed: true,
      });
      expect(resolveTimetableAuthority("oie", scope, gov)).toMatchObject({
        authority: "OWNER",
        allowed: true,
      });
      // HOD owns section timetables, not master templates or regulation workload.
      expect(resolveTimetableAuthority("hod", scope, gov)).toMatchObject({
        authority: null,
        allowed: false,
      });
    }
  });

  it("never dead-ends a role without authority — forwards to the next tier with roles", () => {
    const res = resolveTimetableAuthority(
      "faculty",
      SECTION_TIMETABLE_SCOPE,
      gov,
    );
    expect(res.allowed).toBe(false);
    expect(res.authority).toBeNull();
    expect(res.nextAuthority).toBe("STEWARD");
    expect(res.escalateToRoles).toContain("admin");
    expect(res.chain).toEqual(["STEWARD", "OWNER", "CUSTODIAN"]);
  });

  it("uses roles from the passed DB governance rows, not hardcoded role names", () => {
    const custom = {
      tiers: [
        {
          scope: SECTION_TIMETABLE_SCOPE,
          steward_roles: ["custom_coordinator"],
          owner_roles: ["custom_owner"],
          custodian_roles: ["custom_custodian"],
        },
      ],
    };
    expect(
      resolveTimetableAuthority(
        "custom_coordinator",
        SECTION_TIMETABLE_SCOPE,
        custom,
      ).authority,
    ).toBe("STEWARD");
    expect(
      resolveTimetableAuthority("custom_owner", SECTION_TIMETABLE_SCOPE, custom)
        .authority,
    ).toBe("OWNER");
    expect(
      resolveTimetableAuthority("admin", SECTION_TIMETABLE_SCOPE, custom)
        .allowed,
    ).toBe(false);
  });

  it("escalates unknown scope / missing governance to STEWARD instead of failing closed", () => {
    const res = resolveTimetableAuthority("faculty", "UNKNOWN_SCOPE", null);
    expect(res.allowed).toBe(false);
    expect(res.nextAuthority).toBe("STEWARD");
    expect(res.chain).toEqual(["STEWARD", "OWNER", "CUSTODIAN"]);
  });

  it("computes workload diff with co-faculty counted for every instructor", () => {
    const diff = computeWorkloadDiff(
      [
        {
          id: "alloc-1",
          subjectCode: "CS201",
          subjectName: "Data Structures",
          targetPeriods: 4,
          facultyIds: ["f1", "f2"],
        },
        {
          id: "alloc-2",
          subjectCode: "CS202",
          subjectName: "Algorithms",
          targetPeriods: 3,
          facultyIds: ["f1"],
        },
      ],
      [
        { allocationId: "alloc-1", spanPeriods: 2 },
        { allocationId: "alloc-1", spanPeriods: 2 },
        { allocationId: "alloc-2", spanPeriods: 1 },
      ],
    );

    expect(diff.totals).toMatchObject({
      target_periods: 7,
      scheduled_periods: 5,
      delta: -2,
      deficit_allocations: 1,
      surplus_allocations: 0,
    });
    expect(diff.rows[0]).toMatchObject({
      allocation_id: "alloc-1",
      scheduled_periods: 4,
      delta: 0,
    });
    expect(diff.per_faculty).toEqual([
      { faculty_id: "f1", scheduled_periods: 5, allocations: 2 },
      { faculty_id: "f2", scheduled_periods: 4, allocations: 1 },
    ]);
  });

  it("packages the full context bundle for forwarding with identifiers", () => {
    const resolution = resolveTimetableAuthority(
      "faculty",
      SECTION_TIMETABLE_SCOPE,
      gov,
    );
    const linterReport = {
      valid: false,
      diagnostics: [{ code: "faculty_clash", severity: "error" }],
    };
    const workloadDiff = computeWorkloadDiff(
      [{ id: "alloc-1", targetPeriods: 4, facultyIds: ["f1"] }],
      [{ allocationId: "alloc-1", spanPeriods: 2 }],
    );
    const bundle = buildChangeRequestBundle({
      sectionId: "sec-cs-1",
      templateId: "tpl-1",
      policyVersion: "policy-v3",
      linterReport,
      workloadDiff,
      auditHistory: [{ action_key: "timetable.entry.upsert", actor_id: "u1" }],
      requestedBy: "u1",
      requestedRole: "faculty",
      reason: "Need room swap",
      scope: SECTION_TIMETABLE_SCOPE,
      resolution,
      now: new Date("2026-12-21T09:00:00.000Z"),
    });

    expect(bundle).toMatchObject({
      section_id: "sec-cs-1",
      template_id: "tpl-1",
      policy_version: "policy-v3",
      conflict_linter_report: linterReport,
      workload_diff: workloadDiff,
      audit_history: [{ action_key: "timetable.entry.upsert", actor_id: "u1" }],
      requested_by: "u1",
      requested_role: "faculty",
      reason: "Need room swap",
      scope: SECTION_TIMETABLE_SCOPE,
      authority: null,
      next_authority: "STEWARD",
      escalate_to_roles: ["timetable_coordinator", "admin"],
      requested_at: "2026-12-21T09:00:00.000Z",
    });
    expect(bundle.chain).toEqual(["STEWARD", "OWNER", "CUSTODIAN"]);
  });
});
