# Gate Monitor — RLS Authorization Review (v2)

**Status:** DISCOVERED + PROPOSED. Not applied.
**Supersedes:** v1 (the GUC-trust-boundary version).
**Scope:** read-only RLS security design for the seven blocked write routes across six RLS-enforced tables.

## 0. Why v2 — the GUC trust-boundary flaw, grounded in evidence

v1's GUC-keyed policies treated `app.role` / `app.current_user_id` /
`app.requested_setting_key` as trusted credentials. **They are not.** A session
running as `gate_app` can set any of them; nothing in the DB can stop it.

Live findings (read-only psql, `gate_monitor`):

| Fact | Value | Source |
|---|---|---|
| `gate_app` privileges | superuser=f, bypassrls=f, createrole=f | `pg_roles` |
| `postgres` privileges | superuser=t, bypassrls=t | `pg_roles` |
| `app.*` GUCs | custom params — settable in-session by any role that can `SET` them | `pg_settings` has no `app.%` rows ⇒ custom, in-session-settable |
| DB-side JWT verifier | **absent** | `pg_proc` — no `verify_jwt` / `verify_secret` class function |
| Per-identity DB roles | **absent** (22 roles, none user-scoped) | `pg_roles` |
| `auth.uid()` body | `COALESCE(current_setting('app.current_user_id', true)::uuid, current_setting('request.jwt.claim.sub', true)::uuid)` | `pg_proc.prosrc` |

**Consequence:** `app.role='admin'` is not proof the caller is an admin;
`app.current_user_id=<uuid>` is not proof the caller owns that identity; a
namespace GUC token is not a secure boundary. v1's policies did not *enforce*
authorization — they *re-stated the app's claim*. That is the flaw the v1
review missed and this v2 corrects.

## 1. Revised trust model — no GUC as the security boundary

The DB must verify identity from a channel it controls. Three candidate models:

### Model A — DB-side token verification (recommended)
- App signs a short-lived per-request token (HMAC/RS256) carrying
  `{user_id, role, nonce, exp}`; the signing key lives only on the DB host.
- New SECURITY DEFINER function `gate_verify_auth(token text)` (owner
  `postgres`) returns `boolean` after checking signature + expiry + nonce
  against a per-request nonce table (defeats replay across pooled connections).
- Every write policy's identity clause becomes:
  `gate_verify_auth(current_setting('app.auth_token', true))`.
- The app still sets `app.role`/`app.current_user_id` (convenience, not
  security); the *security* check is the signature.
- Cost: one SECURITY DEFINER fn + one nonce table + signing code — a future
  authorized migration, not done here.

### Model B — Per-identity DB roles (classic RLS trust)
- One DB role per user; `SET ROLE <user_role>` per request; policies
  `FOR ALL TO <user_role>` scoped by column equality.
- Cost: role explosion (N users = N roles) + `GRANT` churn on onboarding.
  Not suitable at `gate_monitor.users` scale.

### Model C — Application-primary + RLS as a defense-in-depth floor
- App-layer RBAC + identity is the primary enforcement; DB RLS is a second
  wall that *assumes* GUCs are correctly propagated.
- **Does not** defend against a compromised / SQL-injected app session.
- Cheapest; the current system already runs under an approximation of this.
  If that threat is out of scope, C is acceptable — but it must be documented
  as a residual GUC-spoofing risk, not sold as enforcement.

**Decision required before any migration:** A / B / C. This document designs
against each; the test plan passes under any, but only Model A resists GUC
spoofing.

## 2. Operation-specific authorization matrix (v2, per table)

Each entry states: trusted identity source (by model), role validation, scope
validation, bypass closed, and residual bypass under Model C.

### 2.1 `system_settings` — namespace-scoped (constraint #1)
- **v1 flaw:** `app.requested_setting_key` GUC as the anti-broadening boundary
  — forgeable. **Withdrawn.**
- **v2:** the allowlist is **hardcoded in the policy text**, not a GUC.
  ```
  CREATE POLICY system_settings_write_admin
    ON system_settings FOR ALL TO gate_app
    USING ( <trusted-identity>
            AND current_setting('app.role', true) IN ('admin','sysadmin')
            AND id IN ('feature_flags') )          -- hardcoded allowlist
    WITH CHECK ( <trusted-identity>
                 AND current_setting('app.role', true) IN ('admin','sysadmin')
                 AND id IN ('feature_flags') );
  ```
- Model C: `<trusted-identity>` = `auth.uid() IS NOT NULL` (still forgeable —
  document). Model A: `gate_verify_auth(current_setting('app.auth_token',true))`.
- New namespace = a new policy (reviewable), not runtime-configurable.

### 2.2 `movement_logs` — self attendance (constraint #4)
- Identity source: `user_id = <trusted-actor-uuid>`; role allowlist =
  attendance-capable; scope = own row only.
- **Bypass closed:** a staff member can't insert another user's movement.
- **Residual under C:** a compromised session sets `app.current_user_id` to any
  uuid and passes the self-row check. Only A/B closes impersonation.

### 2.3 `announcement_acknowledgements` — own-staff (constraint #3)
- **Root cause of the live 42501:** the route calls bare `query()` with no
  `{currentUserId}`, so `app.current_user_id` is unset on the pooled connection
  → `auth.uid()` is NULL → `NULL = staff_id` fails WITH CHECK. This is an
  identity-*propagation* defect, not a policy gap.
- **Two-part correction:**
  1. **Route (code, separate fix):** pass `{ currentUserId: auth.userId,
     currentRole: auth.role }`.
  2. **Policy (DB, this review):** keep `auth.uid() = staff_id`, add role
     validation, **do not** `WITH CHECK (true)`:
  ```
  CREATE POLICY staff_ack_own_insert
    ON announcement_acknowledgements FOR INSERT TO gate_app
    WITH CHECK ( auth.uid() = staff_id
                 AND current_setting('app.role', true) IN ('staff','admin','sysadmin') );
  ```
- **Trust boundary:** under C, still trusts `auth.uid()`; under A, checks
  signature instead.

### 2.4 `notification_email_queue` — restricted producer (constraint #2)
- **v1 flaw:** `app.role IN ('system','admin','sysadmin')` as producer gate —
  `app.role` is forgeable, so any session claims `system`.
- **v2:** producer authorization is a **DB-grant boundary**, not a GUC policy:
  - (a) A dedicated `notif_producer` role (superuser=f, bypassrls=f) that
    *alone* has `INSERT`; app routes never get it; only the worker does.
  - (b) Keep `gate_app`, scope to a producer column **and** require Model A
    token verification for that producer id.
- Constraint #2 preserved: the queue is not opened to arbitrary request roles.

### 2.5 `muster_events` + `muster_roll_entries` — lifecycle vs participant (constraint #5)
- **Lifecycle** (`muster_events` start/close): role set principal/admin/supervisor.
- **Participant** (`muster_roll_entries` checkin/close roll): role set
  operator/supervisor/hod/admin/principal, scoped to an assigned `muster_id`.
- **Assignment (your finding #5):** no `muster_operator_assignments` table
  exists; `muster_roll_entries.checked_by` is self-referential (route sets it
  to the caller) and does not enforce *pre*-assignment. Two options:
  - (a) Create `muster_operator_assignments(muster_id, operator_user_id)` and
    gate the UPDATE on it (recommended; separate migration).
  - (b) Role-only scoping with documented residual risk until (a) exists.
- Two policies, two role sets, two commands (ALL vs UPDATE). Principal is not in
  the participant set; operator is not in the lifecycle set — enforced by design.

### 2.6 `governance_actions` — txn-context, not a policy gap
- `governance_actions_write_steward` already grants `ALL` to
  ('admin','sysadmin','principal','oie') when `app.role` is set in the txn.
- The live 42501 is **not** on this table — it's the secondary
  `notification_email_queue` write (§2.4) or `app.role` not being set inside
  `withOutboxTransaction`.
- **Correction:** verify `withOutboxTransaction` sets `app.role` via
  `set_config('app.role',$1,true)` (txn-local). If not, fix is **code**, no
  new policy. Do not add a second write policy to a table that already has one.

## 3. Threat model and blast radius

### 3.1 Threat classes
| Threat | Model C residual | Model A closes via |
|---|---|---|
| GUC identity spoofing | **OPEN** (document) | `gate_verify_auth` |
| GUC role spoofing | **OPEN** | token carries signed role |
| Cross-namespace overwrite | closed (hardcoded allowlist) | same |
| Cross-user impersonation | **OPEN** for GUC-only | signature / per-user role |
| Producer smuggling | closed under dedicated role (a) | same + token |
| Participant on foreign muster | **OPEN** until assignment table | assignment table |
| Connection-pool GUC leak | **OPEN** (session `SET` leaks) | `SET LOCAL` + nonce |
| SQL injection in app | not mitigated by RLS alone | signature is a claim, not a GUC |

### 3.2 Connection-pool GUC isolation (your finding #4) — P1 code defect
`query()` at `postgres.ts:211-217` uses `set_config(..., false)` = **session**
scope. A pool connection that sets `app.role`/`app.current_user_id` and returns
to the pool **leaks the GUC to the next borrower**. `withTransaction`
(`postgres.ts:256-274`) correctly uses `set_config(..., true)` (txn-local).
**Fix (code, separate from this review):** make `query()` txn-local or `RESET`
the GUCs on release. This is an isolation bug independent of policy design.

### 3.3 SECURITY DEFINER bypass surface (your finding #7)
11+ `SECURITY DEFINER` functions in `public` owned by `postgres`
(bypassrls=t) bypass RLS when they write to RLS tables.
`create_audit_log_on_movement` calls `audit_log_entry(...)` — confirm it does
not write an RLS table, else the trigger is a bypass path.
**Deliverable (review, not migration):** inventory every SECURITY DEFINER
fn writing to a `relrowsecurity=true` table; for each, decide
`SECURITY INVOKER` vs intended DEFINER.

## 4. Reconciled route / table counts (your finding #8)

| # | Route | Primary write table | Secondary write (the real 42501 source) |
|---|---|---|---|
| 1 | admin/feature-flags/[key] | system_settings | audit_logs (RLS-off) |
| 2 | staff/attendance/check-in | movement_logs | audit_logs (RLS-off) |
| 3 | muster/start | muster_events + muster_roll_entries | audit_trail (RLS-off) |
| 4 | muster/[id]/checkin | muster_roll_entries + muster_events | audit_trail (RLS-off) |
| 5 | muster/[id]/close | muster_events | audit_trail (RLS-off) |
| 6 | governance/actions/[id]/execute | domain_outbox/audit_events/governance_actions/governance_action_history (RLS-off) | **notification_email_queue** (actual 42501) |
| 7 | staff/circulars/[id]/acknowledge | announcement_acknowledgements | — |

**Seven routes, not six.** `governance/execute` is the 7th; its governance
tables aren't RLS-blocked — its *notification* secondary write is. That's why
the "six routes / six tables" framing mis-aligned.

## 5. Decision resolutions (final; evidence-based, no guessing)

| # | Decision | Resolution | Basis |
|---|---|---|---|
| 1 | `system_settings` | **RESOLVED → separate `feature_flags` table** with its own RLS + hardcoded key allowlist. Not a caller-settable GUC. | user decision §3; v1 GUC-token withdrawn |
| 2 | `notification_email_queue` | **RESOLVED → dedicated least-privilege producer role** `notif_producer` (superuser=f, bypassrls=f) with INSERT only; existing producers granted it; app request roles never get it. | user decision §3; DB-grant boundary, not GUC |
| 3 | Muster operator→muster assignment | **RESOLVED (design) → `muster_operator_assignments(muster_id, operator_user_id)`**; `muster_roll_entries` UPDATE gated on it; fail closed when no assignment. | user decision §3; `checked_by` is self-referential, does not pre-assign |
| 4 | FORCE RLS on muster tables | **UNRESOLVED — deferred.** muster_* are RLS-on but not forced; `gate_app` has no BYPASSRLS so non-forced is acceptable *for the app role*; FORCE matters only for owner/DEFINER paths (§6). Do not decide until that inventory is reviewed. | user decision §3; evidence insufficient |
| 5 | `withOutboxTransaction` GUC context | **RESOLVED → code fix, not a new policy.** `withTransaction` already sets `app.role` txn-locally (`postgres.ts:264-272`). The governance 42501 is the **secondary `notification_email_queue` write** (§2-4 producer role), not a missing governance policy. Do not add a second governance write policy. | DISCOVERED: `governance_actions_write_steward` already grants ALL when `app.role` set |
| 6 | Trust model | **A (DB-verifiable signed identity) is the preferred direction, NOT approved for implementation.** Full spec in `RLS_TRUST_MODEL_DESIGN.md` §2. | user verdict |

**Residual (not a decision, a P1 code risk):** connection-pool session-GUC leak
(`query()` `set_config(..., false)`) — see `RLS_TRUST_MODEL_DESIGN.md` §1,
mechanism VERIFIED, exfiltration DISCOVERED (not a confirmed exploit).

## 6. DEFINER bypass inventory (owner=postgres, bypassrls=t ⇒ body bypasses table RLS)

**DISCOVERED** `SECURITY DEFINER` writers whose target is an RLS-on table
(13 fns; the forced-target ones are the real bypass surface):

| DEFINER fn | writes | target RLS | bypass? | note |
|---|---|---|---|---|
| `claim_operator_action` | `operator_actions` | on/forced | **YES** | no GUC self-check in def |
| `complete_permission_on_exit` | `permissions` | on/forced | **YES** | movement-exit trigger |
| `create_user_with_auth` | `users` | on/forced | **YES** | self-checks `app.current_user_id` sysadmin |
| `expire_and_auto_run_operator_actions` | `operator_actions` | on/forced | **YES** | cron |
| `invalidate_all_user_sessions` | `users` | on/forced | **YES** | revocation path |
| `process_location_scan` | `movement_logs` | on/forced | **YES** | self-checks GUC caller + 5-min window |
| `recompute_curfew_score` | `student_curfew_scores` | on/forced | **YES** | reads movement_logs |
| `recompute_monthly_outing` | `student_monthly_outing_summary` | on/forced | **YES** | reads movement_logs |
| `update_campus_occupancy_on_movement` | `campus_occupancy` | on/forced | **YES** | movement trigger |
| `fn_maintain_class_student_count` | `class_student_counts` | on/not forced | partial | trigger |
| `audit_log_entry` | `audit_logs` | off | no RLS | called by `create_audit_log_on_*` |
| `trg_dispute_re_emit` | `domain_outbox` | off | no RLS | trigger |
| `mirror_pin_attempt_to_login` | `login_attempts` | off | no RLS | trigger |

**Implication:** any "gate_app can write `operator_actions`/`permissions`/`users`/
`movement_logs`/`campus_occupancy`…" policy is **bypassable** via these DEFINER
fns regardless of the policy. So per-fn review (token-verify or re-scope to
SECURITY INVOKER) is required before a write policy on those tables is meaningful.
(See `RLS_TRUST_MODEL_DESIGN.md` §6 for the full 14-row list.)

## 8. Phase 2 update (M5/M6 implemented in isolated seciso, 2027-01-02)

This section records what M5/M6 actually changed in the isolated environment.
Production `gate_monitor` remains unmodified.

### 8.1 DEFINER fn hardening (M5)

| Before (Phase 1) | After (M5) |
|---|---|
| 44 DEFINER fns, 9 unpinned | 0 unpinned (all pinned `pg_catalog, public, pg_temp`) |
| 4 P0 fns GUC-trust only | 4 P0 fns: `session_user='gate_app'` + `app.auth_verified='1'` + role check |
| 10 read-only fns SECURITY DEFINER | 10 read-only fns SECURITY INVOKER |
| `delete_user_with_auth` broad `EXCEPTION WHEN OTHERS → false` | targeted handler: FK/unique → false; security gates → RAISE (propagate) |

### 8.2 Notification producer boundary (M6)

| Before | After |
|---|---|
| `gate_app` has INSERT on `notification_email_queue` | INSERT revoked from `gate_app`; `gate_notif_producer` role (INSERT-only) created |
| `auth.uid()` trusts `request.jwt.claim.sub` GUC unconditionally | `auth.uid()` returns sub only when `app.auth_verified='1'` OR `current_user` is a trusted service role |
| No `gate_reset_identity()` | `gate_reset_identity()` clears all security GUCs (`app.*` + `request.jwt.claim.sub`) + `RESET ROLE`; called on every pool release |
| App does direct queue INSERT | `enqueue_email()` DEFINER fn (owner `supabase_admin`, runs as `gate_notif_producer`); app routes through it |

### 8.3 Pool hygiene (Workstream C, `postgres.ts`)

| Before | After |
|---|---|
| `query()` uses session-scoped `set_config(..., false)` GUCs | `query()` still session-scoped but always calls `gate_reset_identity()` in finally-block; destroys connection on cleanup failure |
| `withTransaction` finally-block reset | unchanged — already txn-local + `gate_reset_identity()` in finally |

### 8.4 Ed25519 (Workstream C, `ed25519-token.ts`)

- App signs request tokens with a private Ed25519 key held **outside** PostgreSQL
  (dev: `security/sec-tests/.ed25519-keys.json`; prod: KMS/secret-provider).
- Canonical input: `b64url(header) || '.' || b64url(payload)` — matches
  `gate_verify_auth` byte-for-byte.
- `gate_verify_auth` (M002) verifies signature + kid + exp + iat + revocation +
  sub liveness in-database via pgsodium.
- Verified app-to-DB: Node-sign → `gate_verify_auth` = `true` (valid);
  tampered sig → `false`. Unit suite: 10/10.

### 8.5 RLS AUTHORIZATION MATRIX — phase 2 note

The seven-route authorization matrix in §2–§4 of this document remains valid for
production. Phase 2 implemented the database-side hardening on the isolated
`seciso` copy. The **trust model decision (Model A vs B vs C)** in §5.6 remains
open for production: M5/M6 implement a **Model A subset** (DB-verifiable Ed25519
token + `auth_uid()` GUC gate + producer role boundary) without changing the
per-table RLS write policies. Production migration must follow the order in
`SECURITY_PHASE2_MIGRATION_GUIDE.md`.

## 7. Status labels
- **DISCOVERED:** live RLS state, role privileges, `auth.uid()` body, DEFINER
  inventory + their RLS-on targets, route write sets, `pg_settings` absence of
  `app.%` (GUC forgeability), `query()` session-GUC code.
- **TESTED / VERIFIED (read-only, rolled-back):** session-GUC persistence
  (Design §1-A), txn-local revert on COMMIT (Design §1-B), leak exploitability
  mechanism on a self-scoped table (Design §1-D — mechanism verified; exfiltration
  not confirmed because the table is empty).
- **PROPOSED:** Model A/B specs, all policy SQL, the five decision resolutions,
  the test plan.
- **NOT VERIFIED / NOT AUTHORIZED:** no policy executed, no migration, no grant,
  no write, no secret/infra change. Implementation awaits explicit authorization.
