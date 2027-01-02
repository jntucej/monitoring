# External MCP Per-Client Tool Grants

## Semantics
`external_mcp_clients.tool_grants` (JSONB, nullable):
- `NULL` — legacy/default: all tools allowed by the client's scopes.
- `[]` — explicit deny: no tools.
- `["student.get_my_timetable"]` — only listed registered tool names.

Authorization order:
1. client status active
2. tool registered
3. role family
4. required scope
5. explicit tool grant (if not null)

A client cannot broaden access by adding a tool grant outside its scopes.

## Student role
`student.*` self-read tools and their `academic.get_my_*` aliases require the caller role `student` and the client scope `student:academic:read`. They are denied for `parent`, `guardian`, `faculty`, `hod`, `principal`, and other roles. `academic:read` is not accepted for these aliases. This is intentional: these tools use the authenticated student's own context (`get_my_*`), not a student id. Guardian/parent access would require separate explicit tools with a student id and its own scope.

## API
`PATCH /api/admin/external-mcp/clients`
```json
{ "clientId": "...", "action": "update_grants", "toolGrants": ["student.get_my_timetable"] }
```
Set `"toolGrants": null` to allow all scope-allowed tools, `[]` to deny all.

## Migration
`20290117000001_external_mcp_client_tool_grants.sql` adds `tool_grants JSONB` nullable.

## UI
`/admin/external-mcp` includes:
- create client with owner, redirect URIs, scopes, optional tool allowlist
- per-client grant editor
- revoke/suspend/reactivate
- real kill-switch state and toggle
- refresh after mutations