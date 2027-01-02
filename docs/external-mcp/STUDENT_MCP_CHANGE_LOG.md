# CEJOS Student MCP Change Log

- Added `student/*` tool catalog and student-only authorization boundary.
- Added `student-mcp-tools.ts` safe DTO implementations.
- Updated `register-external-tools.ts` with strict per-tool schemas.
- Updated `request-authorization.ts` to enforce `student_self` for student and academic aliases.
- Updated attendance handler for bounded date ranges and timetable day support.
- Added academic calendar, audience-scoped announcements, and 7-day upcoming classes.
- Updated authorization test and wiring test for the new student tools.
- Added per-client `tool_grants` (NULL = all scope-allowed, [] = none, array = allowlist).
- Added admin API action `update_grants`; registration accepts initial grants.
- Updated admin UI with client creation, scope/tool allowlists, real kill-switch state, refresh, and grant editor.
- Updated authorization test to new scope.