// src/lib/mcp/data-isolation.ts
// Data isolation enforcement for external MCP tools.
//
// Ensures that:
// 1. Client-supplied identity/role/resource IDs are NEVER trusted
// 2. All data access is scoped to the authenticated user's context
// 3. No cross-user, cross-department, or cross-client data leakage

// Fields that must NEVER be accepted from external MCP clients
// These are always resolved server-side from the authenticated identity
const FORBIDDEN_CLIENT_FIELDS = new Set([
  "userId", "user_id", "uid",
  "roleId", "role_id", "role",
  "departmentId", "department_id", "dept",
  "studentId", "student_id",
  "facultyId", "faculty_id",
  "hostelId", "hostel_id",
  "classId", "class_id",
  "sectionId", "section_id",
  "subjectId", "subject_id",
  "academicYearId", "academic_year_id",
  "assignmentId", "assignment_id",
  "resourceId", "resource_id",
  "clientId", "client_id",
  "authToken", "token", "session",
]);

/**
 * Strip any client-supplied identity/role/resource fields from args.
 * These must always be resolved server-side from the authenticated context.
 */
export function stripForbiddenFields(args: unknown): Record<string, unknown> {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
    if (FORBIDDEN_CLIENT_FIELDS.has(key)) {
      // Log security event
      console.warn(
        JSON.stringify({
          type: "mcp_security_event",
          event: "forbidden_field_stripped",
          field: key,
          severity: "high",
        }),
      );
      continue; // Skip this field entirely
    }
    result[key] = value;
  }
  return result;
}

/**
 * Verify that the authenticated context is valid and not tampered.
 * Returns true if the context is trustworthy.
 */
export function isAuthContextValid(auth: unknown): boolean {
  if (!auth || typeof auth !== "object") return false;
  const ctx = auth as Record<string, unknown>;
  // Must have at least an ID (resolved server-side)
  if (!ctx.id && !ctx.userId && !ctx.user_id) return false;
  // Must not have been supplied by client (check for client-origin markers)
  if (ctx._clientSupplied === true) return false;
  return true;
}

/**
 * Create a scoped auth context that only contains server-resolved identity.
 * This ensures handlers never receive client-tampered context.
 */
export function createScopedAuth(auth: unknown): Record<string, unknown> {
  if (!auth || typeof auth !== "object") return {};
  const ctx = auth as Record<string, unknown>;
  // Only copy server-resolved fields (whitelist approach)
  const scoped: Record<string, unknown> = {};
  const ALLOWED_AUTH_FIELDS = [
    "id", "userId", "user_id", "email", "name",
    "roles", "activeRoles", "assignments",
    "department", "departmentId", "department_id",
    "permissions", "scopes",
  ];
  for (const field of ALLOWED_AUTH_FIELDS) {
    if (field in ctx) {
      scoped[field] = ctx[field];
    }
  }
  return scoped;
}