import { describe, it, expect } from "vitest";
import { filterResponse, isDeniedField, filterBasicInfo } from "@/lib/mcp/response-filter";

describe("MCP Response Filter — Denied Fields", () => {
  it("strips password from response", () => {
    const result = filterResponse("test.tool", { name: "John", password: "secret123" });
    expect(result).not.toHaveProperty("password");
    expect(result).toHaveProperty("name", "John");
  });

  it("strips all denied fields", () => {
    const denied = ["password", "token", "api_key", "secret", "ssn", "cvv", "pin"];
    const input: Record<string, unknown> = { name: "Test" };
    for (const f of denied) input[f] = "sensitive";
    const result = filterResponse("test.tool", input) as Record<string, unknown>;
    for (const f of denied) {
      expect(result).not.toHaveProperty(f);
    }
    expect(result).toHaveProperty("name", "Test");
  });

  it("recursively filters nested objects", () => {
    const result = filterResponse("test.tool", {
      user: { name: "John", password: "secret", email: "j@t.com" },
    }) as Record<string, any>;
    expect(result.user).not.toHaveProperty("password");
    expect(result.user).toHaveProperty("name", "John");
  });

  it("filters arrays of objects", () => {
    const result = filterResponse("test.tool", [
      { name: "A", password: "x" },
      { name: "B", token: "y" },
    ]) as any[];
    expect(result[0]).not.toHaveProperty("password");
    expect(result[1]).not.toHaveProperty("token");
  });

  it("isDeniedField works correctly", () => {
    expect(isDeniedField("password")).toBe(true);
    expect(isDeniedField("PASSWORD")).toBe(true);
    expect(isDeniedField("name")).toBe(false);
  });

  it("handles null/undefined", () => {
    expect(filterResponse("test.tool", null)).toBeNull();
    expect(filterResponse("test.tool", undefined)).toBeUndefined();
  });
});

describe("MCP Response Filter — Basic Info Only (Higher-Privilege Roles)", () => {
  it("only returns basic fields for subordinate data", () => {
    const fullRecord = {
      id: "student-1",
      name: "John Doe",
      email: "john@test.com",
      roll_number: "2021001",
      section: "A",
      semester: 3,
      password: "secret",
      phone: "1234567890",
      address: "123 Main St",
      parent_phone: "9876543210",
      medical_info: "asthma",
      grades: [90, 85, 92],
    };
    const result = filterBasicInfo(fullRecord) as Record<string, unknown>;
    // Basic fields present
    expect(result).toHaveProperty("id", "student-1");
    expect(result).toHaveProperty("name", "John Doe");
    expect(result).toHaveProperty("email", "john@test.com");
    expect(result).toHaveProperty("roll_number", "2021001");
    expect(result).toHaveProperty("section", "A");
    expect(result).toHaveProperty("semester", 3);
    // Sensitive fields absent
    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("phone");
    expect(result).not.toHaveProperty("address");
    expect(result).not.toHaveProperty("parent_phone");
    expect(result).not.toHaveProperty("medical_info");
    expect(result).not.toHaveProperty("grades");
  });

  it("filters arrays of records", () => {
    const records = [
      { id: "s1", name: "Alice", password: "x", phone: "111" },
      { id: "s2", name: "Bob", password: "y", phone: "222" },
    ];
    const result = filterBasicInfo(records) as any[];
    expect(result).toHaveLength(2);
    expect(result[0]).not.toHaveProperty("password");
    expect(result[0]).not.toHaveProperty("phone");
    expect(result[1]).not.toHaveProperty("password");
  });

  it("handles nested objects", () => {
    const result = filterBasicInfo({
      student: { id: "s1", name: "Alice", password: "x", grades: [90] },
    }) as Record<string, any>;
    expect(result.student).toHaveProperty("id", "s1");
    expect(result.student).not.toHaveProperty("password");
    expect(result.student).not.toHaveProperty("grades");
  });

  it("handles null/undefined", () => {
    expect(filterBasicInfo(null)).toBeNull();
    expect(filterBasicInfo(undefined)).toBeUndefined();
  });
});

describe("MCP Response Filter — SAFE_FIELDS Allowlist", () => {
  it("applies allowlist for known tools", () => {
    const result = filterResponse("academic.get_my_profile", {
      id: "s1",
      name: "Alice",
      email: "a@t.com",
      department: "CS",
      semester: 3,
      section: "A",
      password: "secret",
      phone: "123",
      internal_notes: "private",
    }) as Record<string, unknown>;
    // Allowed fields present
    expect(result).toHaveProperty("id", "s1");
    expect(result).toHaveProperty("name", "Alice");
    expect(result).toHaveProperty("email", "a@t.com");
    // Denied + not-in-allowlist fields absent
    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("phone");
    expect(result).not.toHaveProperty("internal_notes");
  });

  it("passes through all fields for unknown tools (minus denied)", () => {
    const result = filterResponse("unknown.tool", {
      name: "Test",
      value: 42,
      password: "secret",
    }) as Record<string, unknown>;
    expect(result).toHaveProperty("name", "Test");
    expect(result).toHaveProperty("value", 42);
    expect(result).not.toHaveProperty("password");
  });
});