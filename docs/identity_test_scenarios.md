# Identity & Workspace Architecture — Test Scenarios (Phase F)

1. User with 0 active assignments → `/api/me/workspaces` returns state NO_ACCESS; switcher hidden.
2. User with 1 assignment → state SINGLE; switcher hidden; dashboard direct.
3. User with N assignments → state MULTIPLE; switcher visible; default workspace selected.
4. Default workspace invalidated (revoked assignment) → falls back to first eligible workspace.
5. Workspace switch attempt to non-eligible workspace → 403 from `/api/me/active-context` PATCH.
6. Workspace switch attempt by sysadmin → allowed only for own eligible workspaces.
7. Assignment creation by non-sysadmin → 403.
8. Assignment revocation by non-sysadmin → 403.
9. Backfill idempotency: re-running migration adds no duplicates.
10. Assignment lifecycle: pending → active → revoked state transitions recorded.
11. Validity window: future-dated assignment not eligible until valid_from.
12. Expired assignment (valid_until passed) excluded from resolver.
13. Teaching assignment collapse: faculty across departments → single Faculty workspace.
14. HOD scoped per department: two HOD assignments → two distinct workspaces.
15. Workspace preference persistence across sessions.
16. Keycloak subject resolution: roles come from DB, never from claims.
17. Multi-role user (users.role + user_roles) → all assignments created.
18. Audit trail: every assignment create/revoke logged.
19. RLS: gate_app can read/write assignment tables.
20. Rollback: dropping tables restores users.role as sole source.
