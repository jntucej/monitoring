# CEJOS Student MCP Architecture

## Boundary
Student-only External MCP domain. Authenticated `student` role only, via `student_self` role family and `student:academic:read` scope. `academic:read` is not sufficient for `academic.get_my_*` or `student.*`.

## Transports
HTTP and STDIO share the registry, schemas, authorization policy, data handlers, response filtering, and DLP.

## Data flow
MCP client -> transport -> auth context -> external client validation -> request authorization -> read-only registry -> input validation -> student handler -> self-scoped SQL -> response filter -> DLP -> audit.

## New components
- `src/lib/agent/tools/student/student-mcp-tools.ts`
- `student.*` tool catalog in `register-external-tools.ts`
- Student-only policy overrides in `request-authorization.ts`

## Status
- Security architecture and mocked behavior implemented.
- Database integration remains UNVERIFIED (no server/DB used).