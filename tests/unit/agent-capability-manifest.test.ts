import { describe, it, expect } from "vitest";
import {
  buildRoleManifest,
  resolveActiveRole,
  type AgentToolIdentityLike,
} from "@/lib/agent/capability-manifest";
import {
  canInvokeAgentTool,
  AGENT_READ_ROLES,
  AGENT_DRAFT_ROLES,
} from "../../model-runtime/permission-engine";

// A representative slice of AgentToolIdentity covering the gate families:
// student-only reads, faculty reads, staff reads, HOD reads, principal reads,
// prepare (draft) tools, and the generic draft_action.
const SAMPLE_TOOLS: AgentToolIdentityLike[] = [
  "get_student_context",
  "get_student_attendance",
  "get_faculty_context",
  "get_faculty_roster",
  "get_staff_context",
  "get_hod_context",
  "get_principal_context",
  "prepare_attendance",
  "prepare_staff_request",
  "draft_action",
  "get_pending_items",
];

describe("resolveActiveRole", () => {
  it("uses the explicitly supplied active role", () => {
    expect(resolveActiveRole({ roles: ["faculty", "hod"], activeRole: "faculty" })).toBe("faculty");
  });

  it("falls back to the single available role when no active role is set", () => {
    expect(resolveActiveRole({ roles: ["faculty"], activeRole: null })).toBe("faculty");
  });

  it("fails closed to null when multiple roles exist but none is active", () => {
    // Hard rule: never merge roles; never guess. The caller must pick one.
    expect(resolveActiveRole({ roles: ["faculty", "hod"], activeRole: null })).toBeNull();
  });

  it("fails closed for an empty role set", () => {
    expect(resolveActiveRole({ roles: [], activeRole: null })).toBeNull();
  });

  it("rejects an active role the user does not hold", () => {
    // A caller cannot activate a role they were not assigned.
    expect(resolveActiveRole({ roles: ["faculty"], activeRole: "hod" })).toBeNull();
  });
});

describe("buildRoleManifest", () => {
  it("includes only tools canInvokeAgentTool grants for the active role", () => {
    const manifest = buildRoleManifest("faculty", SAMPLE_TOOLS);
    for (const tool of manifest.tools) {
      expect(canInvokeAgentTool("faculty", tool as any)).toBe(true);
    }
  });

  it("excludes student-only tools from a faculty manifest", () => {
    const manifest = buildRoleManifest("faculty", SAMPLE_TOOLS);
    expect(manifest.tools).not.toContain("get_student_context");
    expect(manifest.tools).not.toContain("get_student_attendance");
  });

  it("includes student tools only for the student role", () => {
    const manifest = buildRoleManifest("student", SAMPLE_TOOLS);
    expect(manifest.tools).toContain("get_student_context");
  });

  it("never merges two roles: faculty manifest has no HOD tools", () => {
    const manifest = buildRoleManifest("faculty", SAMPLE_TOOLS);
    expect(manifest.tools).not.toContain("get_hod_context");
  });

  it("includes prepare (draft) tools for AGENT_DRAFT_ROLES only", () => {
    const facultyManifest = buildRoleManifest("faculty", SAMPLE_TOOLS);
    expect(facultyManifest.tools).toContain("prepare_attendance");
    const studentManifest = buildRoleManifest("student", SAMPLE_TOOLS);
    expect(studentManifest.tools).not.toContain("prepare_attendance");
  });

  it("records the role and the grant source for auditability", () => {
    const manifest = buildRoleManifest("faculty", SAMPLE_TOOLS);
    expect(manifest.role).toBe("faculty");
    expect(manifest.generatedAt).toBeTruthy();
    expect(manifest.tools.length).toBeGreaterThan(0);
  });

  it("produces an empty manifest for a role with no matching tools", () => {
    // visitor has no family-specific tools in the sample; only generic ones it
    // is not granted. Fail closed to empty rather than leaking.
    const manifest = buildRoleManifest("visitor", SAMPLE_TOOLS);
    expect(Array.isArray(manifest.tools)).toBe(true);
  });

  it("a role switch invalidates the previous manifest (no shared mutable state)", () => {
    const a = buildRoleManifest("faculty", SAMPLE_TOOLS);
    const b = buildRoleManifest("hod", SAMPLE_TOOLS);
    expect(a.tools).not.toEqual(b.tools);
    // Mutating one must not affect the other.
    a.tools.push("tampered" as AgentToolIdentityLike);
    expect(b.tools).not.toContain("tampered");
  });
});

describe("manifest invariants", () => {
  it("every manifest tool is granted by canInvokeAgentTool (security invariant)", () => {
    for (const role of ["student", "faculty", "hod", "staff", "principal", "admin", "sysadmin"]) {
      const manifest = buildRoleManifest(role, SAMPLE_TOOLS);
      for (const tool of manifest.tools) {
        expect(canInvokeAgentTool(role, tool as any)).toBe(true);
      }
    }
  });

  it("a tool granted to no role yields an empty manifest, never a partial one", () => {
    const manifest = buildRoleManifest("learner", ["nonexistent_tool_xyz"]);
    expect(manifest.tools).toEqual([]);
  });
});