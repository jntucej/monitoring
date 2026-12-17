# User Onboarding — VERIFIED

**Status:** VERIFIED. Role guides + a first-login flow + provisioning states + completion-tracking fields all exist in-repo. "Role-based journey" is realized through per-role capability matrices + composed role dashboards (not a single linear journey object), and completion is tracked via `personal_goals.is_completed` / assignment / achievement status enums.

## Role guides (found, concrete)
- `docs/roles/` — 30 role playbooks: admin, caretaker, chief_warden, dean, deputy_warden, emo, exam_branch, exam_superintendent, faculty, guardian, hod, hostel_manager, mess_incharge, oie, operator, parent, principal, staff, student, supervisor, sysadmin, vice_principal, visitor, worker + `_overview.md`, `cross-role-dependency.md`, `customization.md`, `_subrole-prompts.md`.
  - source: `ls docs/roles`; confidence HIGH.
- Per-role context: `docs/feature-context-by-role.md`, `docs/page-context-by-role.md`.
  - confidence HIGH.
- Capability matrix: `RBAC.md` — capability.id / label / kind / when-predicate per role.
  - confidence HIGH.

## First-login flow
- `docs/identity/server-setup/7-first-login-flow.md` — SSO first-login (Google/Keycloak → `external_identities` account linking).
  - **Status: MOCK/PROTOTYPE** (AUTH_MODE=mock; module does not establish a real session). confidence HIGH.
- Login-failure onboarding/triage: `RUNBOOK.md` "Login Failure Runbook" (5 phases + `why-login-failed.sh`).
  - confidence HIGH.

## Provisioning journey states (concrete)
- Admin user-create lands in `provisioned`; pending-approval queue + single/bulk activation.
  - source: `docs/identity/README.md` §1; confidence MEDIUM.
- `import_batches.status` → `STAGED|VALIDATED|COMMITTED|PARTIAL_FAILED`; `external_identities.status` → `linked|unlinked|conflict|pending_approval`.
  - source: migrations; confidence HIGH.

## Completion tracking fields (concrete — what the module asks for)
- `personal_goals.is_completed` + `personal_goals.completed_at` — goal completion.
  - source: `public.personal_goals`; confidence HIGH.
- `assignments.status` → `OPEN|CLOSED|GRADED|CANCELLED` + `assignment_submissions` — task completion.
  - source: `20270116000001`; confidence HIGH.
- `user_achievements` + `achievement_definitions/templates` — badge/achievement completion.
  - source: `src/app/api/campus/achievements/route.ts`; confidence HIGH.

## Role-based journeys
- Realized as composed role home dashboards (Phase 5.1–5.4 "Level B role dashboard composition": sysadmin, admin, student, parent, guardian, principal, VP, hod, oie, emo, staff, caretaker, deputy-warden, hostel-manager, faculty, supervisor, operator).
  - source: `CHANGES.md` Level B section; confidence HIGH.
- A single linear "journey object with % progress" is NOT the model — journey = role home + completion fields above. Recorded as a modeling note, not a gap.

## Scope limitation
- No dedicated guided "first-run tour" UI with a persisted % -complete field beyond the completion enums above. Recorded in `12-gaps/open-questions.md`.
