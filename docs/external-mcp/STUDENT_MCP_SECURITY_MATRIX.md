# CEJOS Student MCP Security Matrix

| Check | Student | Faculty | HOD | Guardian | Admin |
|---|---|---|---|---|---|
| `student:academic:read` scope | yes | no | no | no | no |
| `student.*` tools | allow | deny | deny | deny | deny |
| `academic.get_my_*` aliases | allow | deny | deny | deny | deny |
| Self-scoped data only | yes | n/a | n/a | n/a | n/a |

Confused deputy: caller-supplied IDs stripped; all data scoped to `auth.userId`. Per-client tool grants are enforced after scope checks; `NULL` means all scope-allowed tools, `[]` means none.