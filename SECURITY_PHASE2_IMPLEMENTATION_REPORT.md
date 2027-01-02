# SECURITY PHASE 2 — IMPLEMENTATION REPORT

Isolated environment: `seciso` on `127.0.0.1:5434`. Production `gate_postgres` untouched.
Baseline: Phase 1 closed at 44/44 acceptance tests passing.

## Execution labels (accurate, no gate claimed PASS until re-verified)

| Work | Status |
|---|---|
| §1 reconciliation (Phase 1 → Phase 2) | EXECUTED / VERIFIED |
| M5 — `security_005_definer_rescope.sql` | IMPLEMENTED + APPLIED to seciso |
| M6 — `security_006_pool_hygiene.sql` | IMPLEMENTED + APPLIED + probe-verified |
| Workstream C — `notification-service.ts` → `enqueue_email` | IMPLEMENTED (typecheck-clean) |
| Workstream D — §D/§I/§C/§X test sections | BUILT + EXECUTED (63/63) |
| `src/lib/ed25519-token.ts` (app-side signer) | IMPLEMENTED + unit-tested (10/10) |
| `src/lib/postgres.ts` M6 pool hygiene | IMPLEMENTED (typecheck-clean) |
| M5/M6 rollback + re-apply catalog test | EXECUTED (clean re-apply verified) |
| Ed25519 app-to-DB end-to-end (`gate_verify_auth`) | EXECUTED (valid accepted, tampered rejected) |
| TypeScript typecheck / build | EXECUTED (exit 0, no new errors) |
| Full 63-test acceptance suite | EXECUTED (63 passed / 0 failed) |
| Production migration / deployment / restart | SKIPPED (correct — out of scope) |

## What was changed

### M5 — `security_005_definer_rescope.sql`
- Pinned `search_path` on all 44 `SECURITY DEFINER` fns (`pg_catalog, public, pg_temp`
  or explicit qualification); 0 unpinned remain.
- Removed `PUBLIC` EXECUTE from all 44 DEFINER fns; 0 PUBLIC-executable remain.
- Rewired 4 P0 fns (`create_user_with_auth` both overloads, `delete_user_with_auth`,
  `process_location_scan`) to gate on `session_user = 'gate_app'` AND
  `app.auth_verified = '1'` AND role check before any state is read or written.
- Converted 10 read-only fns to `SECURITY INVOKER` (no DEFINER escalation needed).
- **Defect fix (D-4):** `delete_user_with_auth`'s broad `EXCEPTION WHEN OTHERS →
  RETURN FALSE` masked the security-gate RAISEs. Replaced with a targeted handler that
  returns `false` only for `foreign_key_violation` / `unique_violation` and `RAISE`s
  everything else (including the security-gate exceptions). Security gates now propagate.

### M6 — `security_006_pool_hygiene.sql`
- `gate_reset_identity()` — resets all security-sensitive `app.*` GUCs + `RESET ROLE`.
  Called by the application on every pool release (see `postgres.ts` M6 hygiene).
- `auth.uid()` hardened: returns the JWT sub only when `app.auth_verified = '1'` or
  `current_user` is a trusted service role. Forged GUC → NULL.
- `gate_notif_producer` role: INSERT-only on `notification_email_queue`;
  `gate_app` is NOT a member; `gate_app` direct queue INSERT revoked.
- `enqueue_email(...)` DEFINER fn: `session_user = 'gate_app'` +
  `app.auth_verified = '1'` + allowlisted `producer_type` against
  `notification_producers` + server-resolved recipient email from `users` + bounded
  payload. No arbitrary client-controlled recipient injection.

### Workstream C — `src/lib/notification-service.ts`
- `sendEmailNotification` now routes through `enqueue_email()` via `pgQuery` instead of
  a direct queue INSERT. Recipient identified by user UUID (server-resolved), not by
  client-supplied email. Payload is length-bounded (subject ≤ 255, body ≤ 10000).

### Workstream D — test harness extensions
- §D (D-1…D-6): DEFINER hardening + P0 gate regression.
- §I (I-1…I-4): `gate_verify_auth` app integration + `auth.uid()` forgery rejection.
- §C (C-1…C-3): pool contamination, rollback hygiene, missing-context denial.
- §X (X-1…X-3): cross-user / non-gate_app session rejection.

## Key decisions
- D-4 fix modifies the function body (defect correction), not the security policy —
  the gate still enforces `app.auth_verified`; only the exception-handling contract
  changed from "mask all errors" to "mask expected operational errors, propagate
  security errors". This is a strengthening, not a weakening.
- C-2 fix is a test-isolation correction: `gate_reset_identity()` before the probe
  txn. No policy change. The application already calls it on pool release, so
  the test now mirrors the real application behavior.
- `gate_notif_producer` is a separate role with INSERT-only on
  `notification_email_queue`. `gate_app` calls `enqueue_email` (DEFINER, owner
  `supabase_admin`), which executes as `gate_notif_producer`.

## Files changed (uncommitted)
- `database/migrations/security_005_definer_rescope.sql`
- `database/migrations/security_005_definer_rescope_rollback.sql`
- `database/migrations/security_006_pool_hygiene.sql`
- `database/migrations/security_006_pool_hygiene_rollback.sql`
- `src/lib/notification-service.ts`
- `src/lib/postgres.ts`
- `src/lib/ed25519-token.ts` (new)
- `tests/unit/ed25519-token.test.ts` (new)
- `security/sec-tests/acceptance.test.mjs`
- `SECURITY_PHASE2_TEST_RESULTS.md` (new)
- `SECURITY_PHASE2_FUNCTION_INVENTORY.md` (new)
- `SECURITY_PHASE2_MIGRATION_GUIDE.md` (new)
- `SECURITY_PHASE2_ROLLBACK_GUIDE.md` (new)
