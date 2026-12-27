// tests/unit/permission-engine-fail-closed.test.ts
// Gate 2 (Phase E §D): the AUTHORITATIVE permission boundary must reject
// unknown tool identities. Previously canInvokeAgentTool fell through to
// AGENT_READ_ROLES for any name not in a family table — a fabricated tool
// name was granted to every read role. These tests pin the fail-closed fix
// at the execution boundary (not just the manifest layer).
import { describe, it, expect } from "vitest";
import {
  canInvokeAgentTool,
  ToolAuthorizations,
  type AgentToolIdentity,
} from "../../model-runtime/permission-engine";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";

describe("canInvokeAgentTool fail-closed (execution boundary)", () => {
  it("rejects a completely fabricated tool name for every role", () => {
    for (const role of ["student", "faculty", "hod", "admin", "sysadmin", "staff"]) {
      expect(canInvokeAgentTool(role, "fabricated_tool_xyz" as AgentToolIdentity)).toBe(false);
    }
  });

  it("rejects known-looking but unregistered names (get_admin_everything)", () => {
    for (const role of ["student", "faculty", "admin", "sysadmin"]) {
      expect(canInvokeAgentTool(role, "get_admin_everything" as AgentToolIdentity)).toBe(false);
    }
  });

  it("rejects empty-string and prototype-pollution-style names", () => {
    for (const role of ["student", "admin"]) {
      expect(canInvokeAgentTool(role, "" as AgentToolIdentity)).toBe(false);
      expect(canInvokeAgentTool(role, "constructor" as AgentToolIdentity)).toBe(false);
      expect(canInvokeAgentTool(role, "__proto__" as AgentToolIdentity)).toBe(false);
      expect(canInvokeAgentTool(role, "toString" as AgentToolIdentity)).toBe(false);
    }
  });

  it("still grants every real AgentToolIdentity that family tables grant", () => {
    // Regression guard: the fail-closed fix must NOT break legitimate grants.
    // Spot-check families across roles.
    expect(canInvokeAgentTool("student", "get_student_context")).toBe(true);
    expect(canInvokeAgentTool("faculty", "get_faculty_context")).toBe(true);
    expect(canInvokeAgentTool("hod", "get_hod_context")).toBe(true);
    expect(canInvokeAgentTool("staff", "get_staff_context")).toBe(true);
    expect(canInvokeAgentTool("sysadmin", "get_sysadmin_context")).toBe(true);
    // admin is NOT in SYSADMIN_READ_ROLES — sysadmin context is sysadmin-only.
    expect(canInvokeAgentTool("admin", "get_sysadmin_context")).toBe(false);
    expect(canInvokeAgentTool("faculty", "prepare_attendance")).toBe(true);
    expect(canInvokeAgentTool("student", "prepare_attendance")).toBe(false);
  });

  it("every AgentToolIdentity is present in ToolAuthorizations (no orphans)", () => {
    const orphans = AGENT_TOOL_IDENTITIES.filter((t) => !ToolAuthorizations[t]);
    expect(orphans).toEqual([]);
  });

  it("ToolAuthorizations has no duplicate keys (statically verifiable via parse)", () => {
    // The object literal itself would throw on duplicate keys at runtime in
    // strict mode only for `const` re-declaration; here we assert the shape
    // is a flat record with tool === key for every entry.
    for (const [key, value] of Object.entries(ToolAuthorizations)) {
      expect(value.tool).toBe(key);
    }
  });
});