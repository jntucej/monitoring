import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Auth-boundary integration tests for the Academic Resource Library permission
 * resolution engine. Exercises the real `resolveResourcePermissions` logic with
 * stubbed postgres so authorization decisions are verifiable without a live DB.
 */

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (cb: (c: any) => unknown) => cb({ query: mockQuery }),
}));

import { resolveResourcePermissions } from "@/lib/resource-library/permissions";
import type { AuthContext } from "@/lib/authContext";

function ctx(overrides: Partial<AuthContext> & { userId: string; role: AuthContext["role"] }): AuthContext {
  return {
    authUserId: overrides.userId,
    userId: overrides.userId,
    role: overrides.role,
    status: "ACTIVE",
    email: "u@example.com",
    isAuthenticated: true,
    isActive: true,
    twoFactorEnabled: false,
    passwordMustChange: false,
    departmentId: undefined,
    ...overrides,
  } as AuthContext;
}

describe("Resource library permission resolution (auth boundaries)", () => {
  beforeEach(() => mockQuery.mockReset());

  it("admin has full permissions on any space", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const r = await resolveResourcePermissions(ctx({ userId: "admin1", role: "admin" }), {
      classId: "class1", spaceId: "space1", operation: "delete",
    });
    expect(r.grantedBy).toBe("admin");
  });

  it("student NOT in class cannot upload or delete", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (upload)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // class membership (upload)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (delete)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // class membership (delete)
    const upload = await resolveResourcePermissions(ctx({ userId: "student1", role: "student" }), {
      classId: "class1", spaceId: "space1", operation: "upload",
    });
    expect(upload.grantedBy).toBe("none");
    const del = await resolveResourcePermissions(ctx({ userId: "student1", role: "student" }), {
      classId: "class1", spaceId: "space1", operation: "delete",
    });
    expect(del.grantedBy).toBe("none");
  });

  it("student in class can upload but not delete", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (upload)
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "student1" }] }); // class membership (upload)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (delete)
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "student1" }] }); // class membership (delete)
    const upload = await resolveResourcePermissions(ctx({ userId: "student1", role: "student" }), {
      classId: "class1", spaceId: "space1", operation: "upload",
    });
    expect(upload.grantedBy).toBe("membership");
    const del = await resolveResourcePermissions(ctx({ userId: "student1", role: "student" }), {
      classId: "class1", spaceId: "space1", operation: "delete",
    });
    expect(del.grantedBy).toBe("none");
  });

  it("faculty assigned to subject can upload but not delete", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (upload)
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: "faculty1" }] }); // faculty assignments (upload)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // overrides (delete)
    mockQuery.mockResolvedValueOnce({ rows: [{ faculty_id: "faculty1" }] }); // faculty assignments (delete)
    const upload = await resolveResourcePermissions(ctx({ userId: "faculty1", role: "faculty" }), {
      classId: "class1", spaceId: "space1", operation: "upload",
    });
    expect(upload.grantedBy).toBe("faculty");
    const del = await resolveResourcePermissions(ctx({ userId: "faculty1", role: "faculty" }), {
      classId: "class1", spaceId: "space1", operation: "delete",
    });
    expect(del.grantedBy).toBe("none");
  });

  it("individual override wins over lower scopes for delete", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ scope_type: "user", scope_id: "space1", user_id: "student1", can_view: true, can_upload: true, can_edit: true, can_move: true, can_delete: true, can_manage_structure: false }],
    }); // overrides (delete)
    mockQuery.mockResolvedValueOnce({ rows: [] }); // faculty (delete)
    mockQuery.mockResolvedValueOnce({ rows: [{ id: "student1" }] }); // class membership (delete)
    const del = await resolveResourcePermissions(ctx({ userId: "student1", role: "student" }), {
      classId: "class1", spaceId: "space1", operation: "delete",
    });
    expect(del.grantedBy).toBe("individual");
  });

  it("HOD scoped to department cannot manage structure by default", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const r = await resolveResourcePermissions(ctx({ userId: "hod1", role: "hod", departmentId: "dept1" }), {
      classId: "class1", spaceId: "space1", operation: "manage_structure",
    });
    expect(r.grantedBy).toBe("none");
  });
});
