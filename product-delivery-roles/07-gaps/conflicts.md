# Conflicts / inconsistencies in role & permission evidence
# Updated 2026-12-17 with two corrections found in the fill pass.

1. **Role count drift: 19 vs 28 vs 29.**
   - `RBAC.md` title says "Full 19-Role" but documents more; `docs/roles/_overview.md` says "29 role keys (governing 28 active + legacy hostel)"; `src/lib/roles.ts` defines 29 keys.
   - resolution: 29 keys total; 28 active institutional + 1 legacy `hostel`. The "19-role" in the RBAC.md title is stale (it counts only the roles with explicit capability arrays + a few). CONFLICT — use 29/28+1.
   - source: `RBAC.md` title vs `docs/roles/_overview.md` §1 vs `src/lib/roles.ts`.

2. **`warden` removed but `hostel`/`chief_warden` retained — RESOLVED (warden is not a role).**
   - `src/lib/roles.ts` comment: WARDEN removed 2026-11, consolidated into PRINCIPAL; deputy_warden/hostel_manager kept; legacy `hostel` still recognized.
   - `config_roles_registry` (20261010000000) seeds a `warden` row, BUT `database/migrations/20261125000001_warden_principal_consolidation.sql` immediately sets it `is_active = FALSE` + drops it from the `users.role` CHECK, and re-points the live warden account to `principal`/`hostel_manager`.
   - resolution: `warden` is **not** a valid role value anymore (inactive registry row is the correct state). The hostel-warden authority now lives on `principal` (`chief_warden` role context) + `hostel_manager` + `deputy_warden` (all live). No further migration needed to retire the row — it is already inactive.
   - `hostel` (legacy, still active) is a *different* thing: a re-export of hostel_manager kept for approver-surface compatibility.
   - source: `src/lib/roles.ts`, `20261010000000_role_registry.sql`, `20261125000001_warden_principal_consolidation.sql`.

3. **Exam-branch split status — CORRECTED in 2026-12-17 fill pass.**
   - `docs/JNTUH_CEJ_ROLE_HIERARCHY.md` "Implementation status (live as of commit 7094367c)" marks exam_branch split + two-person DEBARRED + hostel leave chain as SHIPPED ✅.
   - `docs/roles/_overview.md` said the 4 split desk roles are "DB-only role; no dedicated console."
   - **CORRECTION:** that is out of date. `src/app/exam-branch/*` (13 pages, AuthGuard exam_branch|principal|admin|sysadmin) and `src/app/superintendent/*` (6 pages) ARE dedicated consoles. Only the 3 `addl_controller_*` desks + `controller_examinations` still have no dedicated console.
   - resolution: data model + API enforcement + a console for exam_superintendent/oie/exam_branch are shipped; the 3 addl_controller desks + controller_examinations remain API-only.

4. **T0 committee status — CORRECTED in 2026-12-17 fill pass.**
   - `src/lib/roles.ts` comment: "registered so they can be assigned + referenced … No API route lists them yet … Per-API RBAC + ladder + quorum wiring lands in a follow-up."
   - **CORRECTION:** they ARE wired. `POST /api/admin/users/[id]/roles` (ALL_ROLES includes all 10 committee keys — `src/app/api/admin/users/[id]/roles/route.ts:10-22`) + `governance_matrix` two-person quorum gate (`20270206000002`) + `escalation_contacts` ladder. Only a bespoke committee console UI is absent.
   - resolution: PARTIAL (wired for grant/revoke + governance quorum; no dedicated committee console), not UNKNOWN.

5. **parent vs guardian.**
   - `RBAC.md`: "Parent reuses GUARDIAN_CONFIG capabilities verbatim; presentation overrides only."
   - `src/lib/roles.ts` keeps PARENT and GUARDIAN as separate keys.
   - resolution: both keys exist; parent is a presentation-override of guardian caps. Not a conflict — a reuse relationship.

6. **Privilege flags.**
   - `PRIVILEGED_ROLES = [sysadmin, admin]`; `SUPER_ADMIN_ROLES = [sysadmin]`.
   - `config_roles_registry` seeds `is_privileged`/`is_super` flags consistent with the above.
   - No conflict; recorded for completeness.

7. **SSO group → role mapping (new in fill pass).**
   - `keycloak_user_index` maps `users.id ↔ kc_username ↔ kc_user_id` (identity → account).
   - The app resolves roles from its own DB after auth (`docs/identity/keycloak-institutional-onboarding.md` A5), never from IdP claims.
   - There is NO "IdP realm-role / Google OIDC group → which of the 29 app role keys" table in the repo.
   - resolution: identity→account mapping = concrete; IdP-group→role-key = plan-only. Not a conflict, a recorded boundary.
