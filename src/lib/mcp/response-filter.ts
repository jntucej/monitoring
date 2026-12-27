// src/lib/mcp/response-filter.ts
// Field-level response filtering for external MCP tools.
// Ensures data minimization — only safe, authorized fields are returned.

// Fields that must NEVER be returned to external MCP clients
const DENIED_FIELDS = new Set([
  "password", "password_hash", "secret", "token", "api_key",
  "private_key", "session_id", "internal_id", "stack_trace",
  "sql_query", "connection_string", "credentials", "ssn",
  "aadhaar", "pan_number", "bank_account", "cvv", "pin",
]);

// Fields that are safe to return (allowlist approach for sensitive domains)
// EXTERNAL MCP: Only BASIC information is exposed, never full records.
// Higher-privilege roles (principal, VP, admin) can read subordinate data
// but only receive basic fields — never sensitive/personal details.
const SAFE_FIELDS: Record<string, string[]> = {
  // Student (own data — full basic profile)
  "academic.get_my_profile": ["id", "name", "email", "department", "semester", "section", "roll_number"],
  "academic.get_my_attendance": ["subject", "total_classes", "attended", "percentage", "date"],
  "academic.get_my_results": ["subject", "marks", "grade", "semester", "exam_type"],
  "academic.get_my_assignments": ["id", "title", "description", "due_date", "status", "course"],
  "academic.get_my_timetable": ["day", "time", "subject", "room", "faculty"],
  // Faculty (own data)
  "faculty.get_my_profile": ["id", "name", "email", "department", "designation"],
  "faculty.get_my_classes": ["id", "name", "subject", "section", "semester"],
  "faculty.get_my_students": ["id", "name", "roll_number", "section", "semester"],
  // Generic role context (basic only for external)
  "operator.get_context": ["role", "name", "department", "status"],
  "admin.get_context": ["role", "name", "department", "status"],
  "sysadmin.get_context": ["role", "name", "department", "status"],
  "hod.get_context": ["role", "name", "department", "status"],
  "principal.get_context": ["role", "name", "department", "status"],
  "vice_principal.get_context": ["role", "name", "department", "status"],
  "dean.get_context": ["role", "name", "department", "status"],
  "chief_warden.get_context": ["role", "name", "department", "status"],
  "controller_examinations.get_context": ["role", "name", "department", "status"],
};

// Fields that are BASIC-ONLY for subordinate data access by higher roles.
// When a principal/VP/admin reads another user's data, only these fields
// are returned — never full records, sensitive info, or personal details.
const BASIC_INFO_FIELDS = new Set([
  "id", "name", "role", "department", "designation", "status",
  "email", "roll_number", "section", "semester",
]);

/**
 * For higher-privilege roles reading subordinate data, apply basic-info-only filter.
 * This ensures principals/VPs/admins can see who exists but not sensitive details.
 */
export function filterBasicInfo(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (Array.isArray(data)) {
    return data.map((item) => filterBasicInfo(item));
  }
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (BASIC_INFO_FIELDS.has(key.toLowerCase())) {
        result[key] = filterBasicInfo(value);
      } else if (typeof value === "object" && value !== null && !Array.isArray(value)) {
        // Recurse into nested objects to filter their fields too
        const nested = filterBasicInfo(value) as Record<string, unknown>;
        if (Object.keys(nested).length > 0) {
          result[key] = nested;
        }
      }
      // Skip all other fields for basic info
    }
    return result;
  }
  return data;
}

/**
 * Filter a response object to remove denied fields and apply domain-specific allowlists.
 */
export function filterResponse(toolName: string, data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (Array.isArray(data)) {
    return data.map((item) => filterResponse(toolName, item));
  }
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    const allowedFields = SAFE_FIELDS[toolName];

    for (const [key, value] of Object.entries(obj)) {
      // Skip denied fields
      if (DENIED_FIELDS.has(key.toLowerCase())) continue;

      // If allowlist exists, only include allowed fields
      if (allowedFields && !allowedFields.includes(key)) continue;

      // Recursively filter nested objects
      result[key] = filterResponse(toolName, value);
    }
    return result;
  }
  return data;
}

/**
 * Check if a field name is in the denied list.
 */
export function isDeniedField(fieldName: string): boolean {
  return DENIED_FIELDS.has(fieldName.toLowerCase());
}