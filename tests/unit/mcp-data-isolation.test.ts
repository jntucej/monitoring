import { describe, it, expect } from "vitest";
import { stripForbiddenFields, isAuthContextValid, createScopedAuth } from "@/lib/mcp/data-isolation";

describe("MCP Data Isolation — Forbidden Field Stripping", () => {
  it("strips userId from client args", () => {
    const result = stripForbiddenFields({ userId: "other-user", search: "test" });
    expect(result).not.toHaveProperty("userId");
    expect(result).toHaveProperty("search", "test");
  });

  it("strips all identity/role/resource fields", () => {
    const forbidden = {
      userId: "x", user_id: "y", uid: "z",
      roleId: "r", role: "admin",
      departmentId: "d", studentId: "s", facultyId: "f",
      classId: "c", subjectId: "sub", resourceId: "res",
      clientId: "cl", authToken: "tok", session: "sess",
    };
    const result = stripForbiddenFields(forbidden);
    expect(Object.keys(result)).toHaveLength(0);
  });

  it("preserves safe query params", () => {
    const result = stripForbiddenFields({ search: "hello", limit: 10, offset: 0, page: 2 });
    expect(result).toEqual({ search: "hello", limit: 10, offset: 0, page: 2 });
  });

  it("handles null/undefined/non-object gracefully", () => {
    expect(stripForbiddenFields(null)).toEqual({});
    expect(stripForbiddenFields(undefined)).toEqual({});
    expect(stripForbiddenFields("string")).toEqual({});
    expect(stripForbiddenFields(42)).toEqual({});
  });

  it("handles arrays gracefully", () => {
    expect(stripForbiddenFields([1, 2, 3])).toEqual({});
  });
});

describe("MCP Data Isolation — Auth Context Validation", () => {
  it("validates a proper auth context", () => {
    expect(isAuthContextValid({ id: "user-1", roles: ["student"] })).toBe(true);
  });

  it("rejects null/undefined", () => {
    expect(isAuthContextValid(null)).toBe(false);
    expect(isAuthContextValid(undefined)).toBe(false);
  });

  it("rejects context without ID", () => {
    expect(isAuthContextValid({ roles: ["student"] })).toBe(false);
  });

  it("rejects client-supplied context", () => {
    expect(isAuthContextValid({ id: "user-1", _clientSupplied: true })).toBe(false);
  });
});

describe("MCP Data Isolation — Scoped Auth", () => {
  it("only copies allowed fields", () => {
    const auth = {
      id: "user-1",
      email: "test@test.com",
      roles: ["student"],
      password: "secret123",
      internalToken: "tok",
      _clientSupplied: true,
    };
    const scoped = createScopedAuth(auth);
    expect(scoped).toHaveProperty("id", "user-1");
    expect(scoped).toHaveProperty("email", "test@test.com");
    expect(scoped).toHaveProperty("roles", ["student"]);
    expect(scoped).not.toHaveProperty("password");
    expect(scoped).not.toHaveProperty("internalToken");
    expect(scoped).not.toHaveProperty("_clientSupplied");
  });

  it("handles empty/null gracefully", () => {
    expect(createScopedAuth(null)).toEqual({});
    expect(createScopedAuth(undefined)).toEqual({});
  });
});