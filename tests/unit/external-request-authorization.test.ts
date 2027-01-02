/**
 * tests/unit/external-request-authorization.test.ts — Phase 2: Granular
 * per-request authorization for the external MCP gateway.
 *
 * Requirement: Access = f(User, Client, Role, Assignment, Resource, Scope,
 * Policy). Every request is authorized against the authenticated context —
 * client-provided identity/role/scope values are never trusted. Role-only
 * grants are insufficient; resource-level and field-level checks apply.
 *
 * RED-first: written against src/lib/mcp/security/request-authorization.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

// Import the registration module so the external read-only registry is
// populated before authorization tests run (default-deny depends on it).
import "@/lib/mcp/register-external-tools";

import {
  authorizeExternalRequest,
  resolveExternalScopes,
  externalToolsForRole,
  allowedScopesForRole,
  type ExternalRequestContext,
} from "@/lib/mcp/security/request-authorization";

function ctx(overrides: Partial<ExternalRequestContext> = {}): ExternalRequestContext {
  return {
    userId: "u-1",
    role: "student",
    roles: ["student"],
    departmentId: "dept-cse",
    clientId: "c-1",
    clientScopes: ["profile:read"],
    toolName: "academic.get_my_profile",
    resourceCategory: "profile",
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("scope resolution", () => {
  it("maps a tool to its required scope via the tool registry", () => {
    const scopes = resolveExternalScopes("academic.get_my_profile");
    expect(scopes).toContain("student:academic:read");
  });

  it("returns an empty scope list for an unregistered tool (deny)", () => {
    const scopes = resolveExternalScopes("evil.write_something");
    expect(scopes).toEqual([]);
  });

  it("maps the new calendar, announcement, and upcoming-class tools to the student scope", () => {
    for (const toolName of [
      "student.get_my_academic_calendar",
      "student.get_my_announcements",
      "student.get_my_upcoming_classes",
    ]) {
      expect(resolveExternalScopes(toolName)).toContain(
        "student:academic:read",
      );
    }
  });
});

describe("authorizeExternalRequest", () => {
  it("allows when the client holds the tool's required scope", () => {
    const decision = authorizeExternalRequest(
      ctx({ clientScopes: ["student:academic:read"] }),
    );
    expect(decision.allowed).toBe(true);
    expect(decision.reason).toBeNull();
  });

  it("denies when the client lacks the required scope", () => {
    const decision = authorizeExternalRequest(
      ctx({ clientScopes: ["faculty:read"] }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("missing_scope");
  });

  it("denies an unregistered tool even with a valid scope (default deny)", () => {
    const decision = authorizeExternalRequest(
      ctx({ toolName: "academic.drop_table", clientScopes: ["profile:read"] }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("unregistered_tool");
  });

  it("denies a self-scoped tool invoked by a role that lacks the family", () => {
    // faculty.get_my_profile requires the faculty family; a staff caller
    // with the scope must still be denied at the role-family layer.
    const decision = authorizeExternalRequest(
      ctx({
        role: "staff",
        roles: ["staff"],
        toolName: "faculty.get_my_profile",
        clientScopes: ["faculty:read"],
      }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("role_not_in_tool_family");
  });

  it("restricts student self tools to the student role only", () => {
    for (const role of ["parent", "guardian", "faculty", "hod", "principal"]) {
      const decision = authorizeExternalRequest(
        ctx({
          role,
          roles: [role],
          clientScopes: ["student:academic:read"],
        }),
      );
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe("role_not_in_tool_family");
    }
  });

  it("exposes only authorized tools and scopes for the role", () => {
    const studentTools = externalToolsForRole("student");
    expect(studentTools).toContain("student.get_my_attendance");
    expect(studentTools).not.toContain("faculty.get_my_students");
    expect(allowedScopesForRole("student")).toContain("student:academic:read");

    const facultyTools = externalToolsForRole("faculty");
    expect(facultyTools).toContain("faculty.get_my_classes");
    expect(facultyTools).not.toContain("student.get_my_profile");
  });

  it("allows a self-scoped tool for a member of the tool's role family", () => {
    const decision = authorizeExternalRequest(
      ctx({
        role: "faculty",
        roles: ["faculty"],
        toolName: "faculty.get_my_profile",
        clientScopes: ["faculty:read"],
      }),
    );
    expect(decision.allowed).toBe(true);
  });

  it("denies faculty for the new student calendar/announcement/upcoming tools", () => {
    for (const toolName of [
      "student.get_my_academic_calendar",
      "student.get_my_announcements",
      "student.get_my_upcoming_classes",
    ]) {
      const decision = authorizeExternalRequest(
        ctx({
          role: "faculty",
          roles: ["faculty"],
          toolName,
          clientScopes: ["student:academic:read"],
        }),
      );
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe("role_not_in_tool_family");
    }
  });

  it("allows a student with the student scope for the new student tools", () => {
    for (const toolName of [
      "student.get_my_academic_calendar",
      "student.get_my_announcements",
      "student.get_my_upcoming_classes",
    ]) {
      const decision = authorizeExternalRequest(
        ctx({
          toolName,
          clientScopes: ["student:academic:read"],
        }),
      );
      expect(decision.allowed).toBe(true);
    }
  });

  it("denies a tool outside an explicit client allowlist", () => {
    const decision = authorizeExternalRequest(
      ctx({
        toolName: "student.get_my_profile",
        clientScopes: ["student:academic:read"],
        clientToolGrants: ["student.get_my_timetable"],
      }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("tool_not_granted");
  });

  it("allows a tool inside an explicit client allowlist", () => {
    const decision = authorizeExternalRequest(
      ctx({
        toolName: "student.get_my_timetable",
        clientScopes: ["student:academic:read"],
        clientToolGrants: ["student.get_my_timetable"],
      }),
    );
    expect(decision.allowed).toBe(true);
  });

  it("denies a suspended client", () => {
    const decision = authorizeExternalRequest(
      ctx({ clientStatus: "suspended" }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("client_suspended");
  });

  it("denies a revoked client", () => {
    const decision = authorizeExternalRequest(
      ctx({ clientStatus: "revoked" }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("client_revoked");
  });

  it("denies when the global external MCP kill switch is engaged", () => {
    const decision = authorizeExternalRequest(
      ctx({ externalMcpDisabled: true }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("external_mcp_disabled");
  });

  it("denies an inactive user account", () => {
    const decision = authorizeExternalRequest(
      ctx({ userStatus: "SUSPENDED" }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("user_not_active");
  });

  it("checks kill switch BEFORE scope (fail-closed ordering)", () => {
    // Even with a valid scope, the kill switch must win.
    const decision = authorizeExternalRequest(
      ctx({ clientScopes: ["profile:read"], externalMcpDisabled: true }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("external_mcp_disabled");
  });

  it("denies when no client identity is present", () => {
    const decision = authorizeExternalRequest(
      ctx({ clientId: null, clientScopes: [] }),
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("missing_client_identity");
  });

  it("never trusts client-supplied role overrides — uses resolved role only", () => {
    // The context carries the AUTHORITATIVE role. A client cannot inject a
    // role via arguments; the API only accepts resolved fields.
    const decision = authorizeExternalRequest(
      ctx({
        role: "student",
        roles: ["student"],
        toolName: "faculty.get_my_profile",
        clientScopes: ["faculty:read"],
      }),
    );
    // student is not in the faculty tool family → denied despite scope.
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("role_not_in_tool_family");
  });
});