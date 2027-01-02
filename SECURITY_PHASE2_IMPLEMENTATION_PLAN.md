# SECURITY PHASE 2 — IMPLEMENTATION PLAN

**Campaign:** CEJOS / Gate Monitor Security Hardening · Phase 2
**Baseline:** Phase 1 CLOSED — 47/47 acceptance tests passed
**Environment:** SEC-ISO-1 (`seciso` @ 127.0.0.1:5434) — isolated only; production untouched
**Plan date:** 2027-01-02

This is the execution checklist. Discovery is complete; source of truth is the
live `seciso` catalog and the repository source. No re-discovery.

## 0. Authoritative inventory (source-backed, verified against live DB)

### 0.1 SECURITY DEFINER functions: **44 distinct** (45 rows: `dblink_connect_u` ×2)
- All owned by `supabase_admin`.
- **All 44 already have an explicit `SET search_path`** (`public` or
  `pg_catalog,pg_temp`) — the M5 "nine previously-unpinned" concern is already
  satisfied in `seciso` (the live catalog has zero `<none>` search_path among
  DEFINER fns). No unpinned shadowing risk remains.
- **0 are PUBLIC-executable** (`proacl IS NULL` count = 0). Every DEFINER fn has
  an explicit ACL.
- `enqueue_email` already pins `public, pg_temp` + `session_user='gate_app'` gate
  (Phase 1 M3).

### 0.2 GUC-trusting functions (the actual P0 surface) — **5**, not 4
`prosrc` references `app.current_user_id` (a forgeable session GUC) as the
sole authorization check:
1. `create_user_with_auth` — sysadmin-gated by `role` looked up via `app.current_user_id`
2. `delete_user_with_auth` — same
3. `process_location_scan` — same
4. `create_audit_log_on_user_change` — trigger fn on `users`, reads `app.current_user_id`
5. `enqueue_email` — already remediated (Phase 1 M3: `session_user` + `app.auth_verified`)

These are the functions to rewire to the authenticated-identity model (signed
token via `gate_verify_auth`), not bare GUCs.

### 0.3 Trigger callers (DEFINER fns fired by triggers — must keep working)
| on_table | trigger | DEFINER fn |
|---|---|---|
| users | trg_audit_on_user_change | create_audit_log_on_user_change |
| movement_logs | trg_audit_on_movement / complete_permission_on_exit / occupancy / recompute | create_audit_log_on_movement, complete_permission_on_exit, update_campus_occupancy_on_movement, trg_movement_recompute_student_rollups |
| location_passes | trg_audit_on_pass_insert/update | create_audit_log_on_pass_insert/_update |
| operator_actions | trg_notify_pending_operator_action | notify_pending_operator_action |
| student_details | td_/trg_class_student_count | fn_maintain_class_student_count, student_academic_status_two_person |
| sessions | trg_reject_privileged_mfa | reject_privileged_without_mfa |
| governance/retention/routing | linter triggers | trg_policy_linter_gate, trg_governance_meta_rule |
| attendance_condonations | trg_condonation_re_emit | trg_dispute_re_emit |

### 0.4 `auth.uid()` (auth schema, INVOKER)
`select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid` —
a Supabase-style GUC identity. **No RLS policy in `seciso` currently references
`request.jwt.claim.sub` or `app.*` GUCs** (live `pg_policy` scan returned 0).
RLS in this stack keys on `current_user`/role + `app.*` set by the app. The
harden target is `auth.uid()` returning authenticated-subject-or-NULL, plus the
pool-hygiene RESET in M6.

### 0.5 Application source (verified on-disk)
- `src/lib/auth-token.ts` (271 lines): **HS256** via `jose` (`SignJWT`/`jwtVerify`),
  key ring from `AUTH_JWT_SECRETS`/`AUTH_JWT_SECRET`. **No Ed25519 path today.**
  Imported by ~20 routes + middleware/authContext/step-up.
- `src/lib/postgres.ts` (46 KB): 12 `set_config('app.*', ...)` call sites;
  `query()` uses **session-scoped** `false` (lines 211–217) — the Phase 1 leak;
  `withTransaction` uses txn-local `true` (lines 256–274). No RESET of `app.*`
  on release.
- `src/lib/notification-service.ts` (25 KB): writes queue via
  `.from('notification_email_queue')` (line 509) — **direct INSERT**, not
  `enqueue_email`.

## 1. Workstream A — M5 `security_005_definer_rescope.sql`
1. **Classification table** (all 44): each fn → INVOKER-convertible | DEFINER-keep (justified) | trigger-only | P0-rewire. Output to `SECURITY_PHASE2_FUNCTION_INVENTORY.md`.
2. **search_path**: verify/pin the few `<none>`-class fns (`dblink_connect_u`,
   `fn_maintain_class_student_count`, `fn_sync_academic_flag`,
   `roll_format_is_valid`, `student_academic_status_two_person`,
   `trg_dispute_re_emit`, `trg_governance_meta_rule`, `trg_policy_linter_gate`)
   to `pg_catalog, public, pg_temp`. (Already-pinned ones untouched.)
3. **EXECUTE hardening**: keep PUBLIC off; grant to the explicit app/trigger
   roles only. Trigger-invoked fns: EXECUTE held by trigger owner (supabase_admin
   fires as owner → keep working without broadening).
4. **P0 GUC-removal (4 fns)**: replace `app.current_user_id` self-check with
   `gate_verify_auth`-backed context: the fn reads a txn-local
   `app.auth_verified='1'` flag **set only after `gate_verify_auth` returns true**
   plus `session_user`/role GUC cross-check. Trigger fns (no token in the
   trigger row) get a **documented trigger contract**: they run as DEFINER owner
   and audit-log the `current_user` at write time, not a forged GUC.
5. **Convert safe fns to INVOKER** where they need no elevated access
   (read-only helpers like `is_*`, `get_*` where the caller already has the
   table grant). Add regression test per conversion.
6. Acceptance (§2.6): all 44 classified, 0 unpinned DEFINER, 0 unintended
   PUBLIC EXECUTE, P0 paths no longer trust bare GUCs, trigger paths still work.

## 2. Workstream B — M6 `security_006_pool_hygiene.sql` + `postgres.ts`
1. DB-side: **harden `auth.uid()`** to require an authenticated, non-forged
   identity: return NULL unless the identity is transaction-bound and verified
   (pair with `app.auth_verified` or the signed-token context). Document that a
   present-but-unverified GUC is not accepted.
2. **`RESET` contract** (new function `gate_reset_identity()`): resets the
   exact security-sensitive GUCs (`app.current_user_id`, `app.role`,
   `app.current_role`, `app.current_user_role`, `app.user_id`,
   `app.auth_verified`) to empty, txn-safe. NOT `RESET ALL`.
3. **`postgres.ts`**: 
   - `query()`: switch identity GUCs to **txn-local** and always `RESET`
     identity + `RESET ROLE` on release (success/exception/rollback).
   - Wrap every `query()`/`poolQuery()`/`withTransaction()` in try/finally
     that calls `gate_reset_identity()`; destroy (not reuse) a connection if
     cleanup throws.
   - Establish identity only inside the transaction that needs it.
4. Acceptance (§3.4): user A → B no leak; rollback leaves no state; exceptions
   don't contaminate; missing/forged context denied; normal txns still work.
   Test by reusing the **same physical connection** for two synthetic users.

## 3. Workstream C — application Ed25519 + notification integration
1. **`auth-token.ts`**: add an **Ed25519 token issuer/verifier** alongside the
   existing HS256 (do not delete HS256 — 20 importers). 
   - Private key **outside DB**, from a dev-only isolated secret
     (reuse `security/sec-tests/.ed25519-keys.json` pattern, git-ignored);
   - public key + `kid` registered in `auth_keys`;
   - canonical input = `b64url(header)||'.'||b64url(payload)` matching the DB
     verifier **byte-for-byte** (Phase 1 contract);
   - claims: `iss=gate-monitor`, `aud=gate-db`, `sub`, `role`, `scope`, `jti`,
     `iat`, `exp`;
   - KMS/secret-provider interface for production (no prod secrets invented).
   - Unit tests: valid / bad-sig / tamper / expiry / wrong-claims / unknown-kid /
     rotation / revocation / replay.
2. **`postgres.ts`**: before establishing DB identity, verify the signed token
   via `gate_verify_auth` (DB) or the app verifier, set `app.auth_verified='1'`
   txn-locally, then set identity GUCs. Never trust request-body user/role.
3. **`notification-service.ts`**: replace direct `notification_email_queue`
   INSERT with `enqueue_email()` (server-resolved recipient, allowlisted
   producer_type, bounded payload). Migrate all producers incl. fan-out.
   No real email in tests.

## 4. Workstream D — tests, regression, build, rollback
- Extend `acceptance.test.mjs`: new sections **D** (DEFINER hardening),
  **I** (app-auth integration), **C** (pool contamination), **X** (cross-user).
  19 minimum scenarios (task §7).
- Run: `tsc --noEmit`, ESLint, relevant unit tests, security acceptance suite,
  build, migration + rollback tests (all on `seciso` only).
- Rollback scripts: `security_005_definer_rescope_rollback.sql`,
  `security_006_pool_hygiene_rollback.sql` (restore pre-migration state,
  no privilege widening).

## 5. Deliverables (task §9)
1. `SECURITY_PHASE2_IMPLEMENTATION_PLAN.md` (this file)
2. `SECURITY_PHASE2_IMPLEMENTATION_REPORT.md`
3. `SECURITY_PHASE2_TEST_RESULTS.md`
4. `SECURITY_PHASE2_FUNCTION_INVENTORY.md`
5. `SECURITY_PHASE2_MIGRATION_GUIDE.md`
6. `SECURITY_PHASE2_ROLLBACK_GUIDE.md`
7–9. Updated `RLS_AUTHORIZATION_MATRIX.md`, `RLS_TRUST_MODEL_DESIGN.md`,
   `RLS_NEGATIVE_SECURITY_TEST_PLAN.md`
Phase 1 docs stay immutable (corrections only, clearly labeled).

## 6. Execution order
A (M5) → B (M6 + postgres.ts) → C (auth-token + notification) → D (tests/build/rollback) → integrate → gates.
Preserve durable checkpoints between workstreams; do not re-discover.
