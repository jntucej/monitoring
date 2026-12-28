// tests/unit/phase-g-context-compression.test.ts
// Phase G §7/§8/§10: user-context reference, result compression, token
// estimates, and profile-based discovery that NEVER expands authority.
import { describe, it, expect } from "vitest";
import {
  buildUserContextRef,
  compactResult,
  estimateTokens,
  rankedWorkflows,
  type UserTaskProfile,
} from "@/lib/agent/context-compression";
import type { ResourceScope } from "@/lib/agent/scope-resolver";

const scope: ResourceScope = {
  institutionId: "inst-1",
  departmentIds: ["d-1"],
  classIds: ["c-1"],
  subjectIds: ["s-1"],
};

describe("G7: compact user-context reference", () => {
  it("exposes an opaque reference, not the profile/permission matrix", () => {
    const ref = buildUserContextRef({ userId: "u-1", activeRole: "faculty", scope });
    expect(ref).toEqual({
      userRef: "u-1",
      activeRole: "faculty",
      institutionRef: "inst-1",
      contextVersion: 1,
    });
    // No full scope lists are embedded in the reference (stays server-side).
    expect((ref as any).classIds).toBeUndefined();
    expect((ref as any).permissions).toBeUndefined();
  });
});

describe("G8: tool-result compression", () => {
  it("collapses long lists to a count + bounded sample (no raw dump)", () => {
    const raw = { students: new Array(500).fill(0), total: 500 };
    const compact = compactResult(raw, { maxItems: 5 });
    expect((compact.students as any).count).toBe(500);
    expect((compact.students as any).sample).toHaveLength(5);
    expect(compact.total).toBe(500);
  });

  it("keeps short lists intact", () => {
    const raw = { students: [1, 2, 3] };
    const compact = compactResult(raw, { maxItems: 5 });
    expect(compact.students).toEqual([1, 2, 3]);
  });

  it("nested long lists inside an object are ALSO collapsed (no raw dump leak)", () => {
    // Adversarial fix: { key: { students: [500] } } must not pass 500 rows.
    const raw = { roster: { students: new Array(500).fill(0) }, meta: { x: 1 } };
    const compact = compactResult(raw, { maxItems: 5 });
    expect((compact.roster as any).students.count).toBe(500);
    expect((compact.roster as any).students.sample).toHaveLength(5);
  });
});

describe("G8: token estimation (labelled estimate)", () => {
  it("estimates ~4 chars per token", () => {
    expect(estimateTokens("abcdabcd")).toBe(2);
  });
});

describe("G10: user task profiles never expand authority", () => {
  const profile: UserTaskProfile = {
    userId: "u-1",
    preferredWorkflows: ["attendance.class_summary", "timetable.user_schedule", "admin.secret_workflow"],
    recentDomains: ["attendance"],
    lastUsedEntityRefs: [],
    profileVersion: 1,
  };

  it("ranks only workflows the user is authorized for (drops unauthorized)", () => {
    const ranked = rankedWorkflows(
      profile,
      ["attendance.class_summary", "timetable.user_schedule"], // NOT admin.secret_workflow
      5,
    );
    expect(ranked).toEqual(["attendance.class_summary", "timetable.user_schedule"]);
    expect(ranked).not.toContain("admin.secret_workflow");
  });

  it("preferred workflows are ranked first, within the authorized set", () => {
    const ranked = rankedWorkflows(
      profile,
      ["attendance.class_summary", "timetable.user_schedule", "students.authorized_class_overview"],
      5,
    );
    expect(ranked[0]).toBe("attendance.class_summary");
    expect(ranked[1]).toBe("timetable.user_schedule");
  });

  it("usage history grants nothing: an unauthorized workflow stays excluded even if 'preferred'", () => {
    const ranked = rankedWorkflows(profile, ["students.authorized_class_overview"], 5);
    expect(ranked).toEqual(["students.authorized_class_overview"]);
  });
});
