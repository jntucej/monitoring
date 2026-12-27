// tests/unit/gateway-scope-enforcement.test.ts
// Phase E follow-up, verifier CRITICAL-1: scope enforcement must live at the
// GATEWAY (executeAgentTool), which every production route already calls — not
// only in the (currently unwired) agent-service. These tests prove the gateway
// itself denies out-of-scope resource claims, using a mocked scope resolver.
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the scope resolver's postgres reader so the gateway's scope check is
// deterministic offline. The gateway lazily imports scope-resolver; we mock the
// module's postgresScopeReader via @/lib/agent/scope-resolver.
const mockResolve = vi.fn();
vi.mock("@/lib/agent/scope-resolver", async () => {
  const actual = await vi.importActual<object>("@/lib/agent/scope-resolver");
  return {
    ...actual,
    resolveResourceScope: (...args: unknown[]) => mockResolve(...args),
  };
});

// Mock postgres so any direct query inside the gateway path is contained.
vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

import { executeAgentTool } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

const facultyAuth = { userId: "u-faculty", role: "faculty" } as AuthContext;

beforeEach(() => {
  mockResolve.mockReset();
});

describe("gateway scope enforcement (executeAgentTool)", () => {
  it("DENIES a tool call with an out-of-scope classId before executing", async () => {
    // Scope resolver says the faculty is NOT assigned class-other.
    mockResolve.mockResolvedValue({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: ["class-it-2y"],
      subjectIds: [],
    });
    const result = await executeAgentTool(
      facultyAuth,
      "get_faculty_attendance",
      { classId: "class-other" },
    );
    expect(result.ok).toBe(false);
    expect((result.data as { error?: string }).error).toBe("SCOPE_DENIED");
  });

  it("ALLOWS a tool call whose classId is within scope (gateway proceeds past scope)", async () => {
    mockResolve.mockResolvedValue({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: ["class-it-2y"],
      subjectIds: [],
    });
    const result = await executeAgentTool(
      facultyAuth,
      "get_faculty_attendance",
      { classId: "class-it-2y" },
    );
    // Scope passed; the tool then runs (may return empty data offline, but NOT
    // a SCOPE_DENIED).
    expect((result.data as { error?: string }).error).not.toBe("SCOPE_DENIED");
  });

  it("FAILS CLOSED when the scope resolver throws", async () => {
    mockResolve.mockRejectedValue(new Error("resolver down"));
    const result = await executeAgentTool(
      facultyAuth,
      "get_faculty_attendance",
      { classId: "class-it-2y" },
    );
    expect(result.ok).toBe(false);
    expect((result.data as { error?: string }).error).toBe("SCOPE_DENIED");
  });

  it("DENIES a fabricated department (singular `department` key, HOD tools)", async () => {
    mockResolve.mockResolvedValue({
      institutionId: "inst-1",
      departmentIds: ["dept-cse"],
      classIds: [],
      subjectIds: [],
    });
    const result = await executeAgentTool(
      facultyAuth,
      "get_faculty_context",
      { department: "dept-fake" },
    );
    expect(result.ok).toBe(false);
    expect((result.data as { error?: string }).error).toBe("SCOPE_DENIED");
  });

  it("still enforces the role gate BEFORE scope (canInvokeAgentTool first)", async () => {
    // A student invoking a faculty tool is denied by the role gate, never
    // reaching the scope resolver.
    mockResolve.mockResolvedValue({
      institutionId: "inst-1",
      departmentIds: [],
      classIds: [],
      subjectIds: [],
    });
    const result = await executeAgentTool(
      { userId: "u-student", role: "student" } as AuthContext,
      "get_faculty_attendance",
      { classId: "class-it-2y" },
    );
    expect(result.ok).toBe(false);
    expect((result.data as { error?: string }).error).toBe("FORBIDDEN");
    expect(mockResolve).not.toHaveBeenCalled();
  });
});