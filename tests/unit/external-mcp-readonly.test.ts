import { describe, it, expect } from "vitest";
import {
  registerExternalReadOnlyTool,
  getExternalReadOnlyTools,
  isExternalReadOnlyTool,
  isDeniedExternalToolName,
  classifyToolCapability,
} from "../../src/lib/mcp/external-read-only-registry";

describe("External MCP Read-Only Registry", () => {
  it("denies write-prefixed tool names", () => {
    const denied = [
      "create_user", "update_record", "delete_item", "submit_form",
      "approve_request", "reject_claim", "send_notification",
      "notify_user", "execute_workflow", "trigger_job", "upload_file",
      "assign_role", "change_role_admin", "manage_permission_x",
      "run_sql", "execute_query", "invoke_internal_tool",
      "prepare_attendance", "validate_marks", "confirm_submission",
    ];
    for (const name of denied) {
      expect(isDeniedExternalToolName(name)).toBe(true);
      expect(classifyToolCapability(name)).toBe("write");
    }
  });

  it("classifies unknown tools as unknown (deny by default)", () => {
    expect(classifyToolCapability("some_random_tool")).toBe("unknown");
    expect(isExternalReadOnlyTool("some_random_tool")).toBe(false);
  });

  it("registers only read-only tools with correct naming", () => {
    registerExternalReadOnlyTool({
      name: "academic.get_my_profile",
      title: "Get My Profile",
      description: "Read-only: retrieve authenticated user's profile",
      inputSchema: (require("zod").z as any).object({}),
      risk: "read",
      handler: async () => ({ name: "test" }),
    });
    expect(isExternalReadOnlyTool("academic.get_my_profile")).toBe(true);
    expect(getExternalReadOnlyTools().length).toBeGreaterThan(0);
  });

  it("rejects invalid tool names", () => {
    expect(() =>
      registerExternalReadOnlyTool({
        name: "create_user",
        title: "Bad",
        description: "Should fail",
        inputSchema: (require("zod").z as any).object({}),
        risk: "read",
        handler: async () => ({}),
      }),
    ).toThrow();
  });

  it("rejects duplicate registration", () => {
    expect(() =>
      registerExternalReadOnlyTool({
        name: "academic.get_my_profile",
        title: "Dup",
        description: "Should fail",
        inputSchema: (require("zod").z as any).object({}),
        risk: "read",
        handler: async () => ({}),
      }),
    ).toThrow();
  });
});