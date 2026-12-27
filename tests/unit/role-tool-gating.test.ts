/**
 * tests/unit/role-tool-gating.test.ts — regression suite for the role-specific
 * tightening of the agent read tools that previously fell through to the broad
 * AGENT_READ_ROLES gate (all 40 roles).
 *
 * Before: get_faculty_missions / get_pending_actions / get_scheduled_sessions /
 * get_change_set and get_staff_context / get_staff_responsibility_summary were
 * in NO role-specific list, so any authenticated role could invoke them (they
 * returned empty for non-owners, but never a clean denial).
 *
 * After:
 *   - the 4 faculty mission/change-set tools are in FACULTY_READ_TOOLS
 *     (gate: faculty, hod, dean, vice_principal, principal, admin, sysadmin,
 *     controller_examinations, addl_controller_*).
 *   - the 2 staff read tools are in a new STAFF_READ_TOOLS
 *     (gate: staff, admin, sysadmin).
 *   - get_pending_items / get_unnoted_circulars remain deliberately generic
 *     (campus-wide circular data) on the AGENT_READ_ROLES fallback.
 *
 * What this suite proves: the gate decision for each tightened tool, for an
 * allowed role and a denied role, via canInvokeAgentTool (the real gate).
 */
import { describe, it, expect } from "vitest";

import {
  canInvokeAgentTool,
  FACULTY_READ_TOOLS,
  STAFF_READ_TOOLS,
} from "../../model-runtime/permission-engine";

const FACULTY_TOOLS = [
  "get_faculty_missions",
  "get_pending_actions",
  "get_scheduled_sessions",
  "get_change_set",
] as const;

const STAFF_TOOLS = ["get_staff_context", "get_staff_responsibility_summary"] as const;

describe("faculty mission/change-set tools are gated to the faculty family", () => {
  it.each(FACULTY_TOOLS)("%s is in FACULTY_READ_TOOLS", (tool) => {
    expect(FACULTY_READ_TOOLS as readonly string[]).toContain(tool);
  });

  it.each([
    ["faculty", true],
    ["hod", true],
    ["dean", true],
    ["vice_principal", true],
    ["principal", true],
    ["admin", true],
    ["sysadmin", true],
  ] as const)("allows %s", (role, expected) => {
    for (const tool of FACULTY_TOOLS) {
      expect(canInvokeAgentTool(role, tool), `${role} ${tool}`).toBe(expected);
    }
  });

  it.each(["student", "staff", "operator", "guardian", "parent", "worker", "visitor"])(
    "denies %s",
    (role) => {
      for (const tool of FACULTY_TOOLS) {
        expect(canInvokeAgentTool(role, tool), `${role} ${tool}`).toBe(false);
      }
    },
  );
});

describe("staff read tools are gated to the staff family", () => {
  it.each(STAFF_TOOLS)("%s is in STAFF_READ_TOOLS", (tool) => {
    expect(STAFF_READ_TOOLS as readonly string[]).toContain(tool);
  });

  it.each([
    ["staff", true],
    ["admin", true],
    ["sysadmin", true],
  ] as const)("allows %s", (role, expected) => {
    for (const tool of STAFF_TOOLS) {
      expect(canInvokeAgentTool(role, tool), `${role} ${tool}`).toBe(expected);
    }
  });

  it.each(["student", "faculty", "hod", "operator", "guardian", "parent", "worker"])(
    "denies %s",
    (role) => {
      for (const tool of STAFF_TOOLS) {
        expect(canInvokeAgentTool(role, tool), `${role} ${tool}`).toBe(false);
      }
    },
  );
});

describe("generic circular tools remain on the broad read gate", () => {
  // get_pending_items / get_unnoted_circulars return campus-wide circular data
  // and are intentionally NOT role-specific. They must stay invocable by the
  // broad AGENT_READ_ROLES set (e.g. a student), and must NOT have been pulled
  // into the faculty or staff lists.
  it.each(["get_pending_items", "get_unnoted_circulars"])(
    "%s is not in any role-specific read list",
    (tool) => {
      expect(FACULTY_READ_TOOLS as readonly string[]).not.toContain(tool);
      expect(STAFF_READ_TOOLS as readonly string[]).not.toContain(tool);
    },
  );

  it("a student can still invoke the generic circular tools", () => {
    expect(canInvokeAgentTool("student", "get_pending_items")).toBe(true);
    expect(canInvokeAgentTool("student", "get_unnoted_circulars")).toBe(true);
  });
});