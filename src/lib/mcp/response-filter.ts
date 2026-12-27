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
const SAFE_FIELDS: Record<string, string[]> = {
  "academic.get_my_profile": ["id", "name", "email", "department", "semester", "section"],
  "academic.get_my_attendance": ["subject", "total_classes", "attended", "percentage", "date"],
  "academic.get_my_results": ["subject", "marks", "grade", "semester", "exam_type"],
  "academic.get_my_assignments": ["id", "title", "description", "due_date", "status", "course"],
  "academic.get_my_timetable": ["day", "time", "subject", "room", "faculty"],
};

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