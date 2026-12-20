# Phase 2 — Live UI & Negative-Authorization Verification Plan

**Status: NOT PERFORMED.** This is the deferred verification checklist.
Phase 1 (this repo's `docs/user-manuals/` tree) is repo-derived and text-only;
it captured **no** screenshots, ran **no** live workflow, started **no**
service, and made **no** claim that any end-to-end workflow passed. Do not
report Phase 2 results until every item below is executed with controlled
accounts.

## Scope & preconditions
- Requires a target where the app is **running** (currently production-only;
  no staging — see IMPLEMENTATION-GAPS #8).
- Use **controlled test accounts + generated test data** (never production
  PII). One account per lifecycle under test; isolate from seed accounts.
- SSO is currently `MOCK` (`AUTH_MODE=*** live OIDC verification is
  blocked on the security decision (DECISIONS-REQUIRED #1/#7).

## Per active user-facing role
For each of: `student, parent, guardian, visitor, faculty, staff, worker,
hod, dean, exam_superintendent, oie, principal, vice_principal,
hostel_manager, deputy_warden, mess_incharge, caretaker, operator,
supervisor, emo, learner, admin, sysadmin` — verify:
1. **Reachable pages:** load every page in the role's route group; confirm
   the page renders and the correct sections appear/disappear.
2. **Positive action:** perform one primary write action the role is
   authorized for; confirm success + audit entry.
3. **Data visibility:** confirm the role sees only its scoped records
   (own / department / assigned-hostel / assigned-gate / own-visit, per
   `ROLE-LIFECYCLE-AND-ALIAS-MAP.md`).
4. **Manual update:** record pass/fail into the matching `docs/roles/*`
   playbook + this register's `evidence_status` (promote `UNVERIFIED` →
   `VERIFIED` only on observed success).

## Negative-authorization cases (run for every protected endpoint)
- **IDOR / guessed object-id:** request another user's resource id (student
  marks, parent's other-family child, HOD's non-department student) → expect
  `403` / `NOT_YOUR_CHILD` / scoped-empty, and **no** record disclosure.
- **Cross-scope:** HOD of dept A hitting dept B data; gate operator of gate
  X hitting gate Y; hostel manager of hostel M hitting hostel N.
- **Privilege escalation:** non-privileged role calling `POST
  /api/admin/users/[id]/roles`; `sysadmin`-only surface from `admin`;
  attempting to self-activate the `chief_warden` context (must be
  server-authorized, not self-selectable).
- **Expired / revoked delegation:** vice_principal acting for principal
  after delegation expiry/revocation → expect denial on each protected
  request.
- **Removed role:** attempting to assign or sign in as `warden` → expect
  rejection (CHECK + inactive registry + 0 holders).
- **Unknown/malformed context:** request with missing/invalid role, scope,
  or delegation → expect fail-closed denial (deny-by-default), not allow.

## Screenshots & evidence capture
- Capture a screenshot **per verified page/action** and store under
  `docs/user-manuals/verification/evidence/` (created in Phase 2).
- For each negative case, capture the denial response (status + body) — no
  secrets/PII in the captured body.
- Append each result to `CANONICAL-ROLE-REGISTER.md` (update
  `evidence_status`) and to the specific `docs/roles/*` playbook's
  "Verified" section.

## Separation-of-duty checks (only where the institution has ruled)
- marks-entry vs result-processing/approval
- request-creation vs approval
- visitor-pass issuance vs gate verification/check-in
- role-assignment vs self-approval
- system-config change vs independent review
These are **evaluated**, not assumed (ROLE-MODEL design §6); only enforce
after the relevant DECISIONS-REQUIRED item is answered.

## Definition of done for Phase 2
- Every active user-facing role has a pass/fail per page + action, with
  screenshots.
- Every negative case above returns deny (no data leak).
- Register `evidence_status` updated; any `CONFLICT` resolved or re-logged.
- No production mutation occurred outside the controlled test ten
ant.
