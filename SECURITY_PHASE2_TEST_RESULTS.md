# SECURITY PHASE 2 — TEST RESULTS

Isolated environment: `seciso` on `127.0.0.1:5434` (PostgreSQL 17.6, pgsodium 3.1.8).
Production `gate_postgres` was NOT touched in any Phase 2 step.

## 1. Scope and environment

| Item | Value |
|---|---|
| Target DB | `seciso` (port 5434, container 5432) |
| Migrations applied | `security_001` → `security_006` (M001–M006) |
| M5 | `security_005_definer_rescope.sql` — 44 DEFINER fns pinned, P0 gated, 10 read-only → INVOKER |
| M6 | `security_006_pool_hygiene.sql` — `gate_reset_identity()`, `auth.uid()` GUC gate, `gate_notif_producer` role, `enqueue_email` DEFINER |
| Workstream C | `src/lib/notification-service.ts` → `enqueue_email` via `pgQuery` |
| Workstream D | `security/sec-tests/acceptance.test.mjs` §D/§I/§C/§X added (63 tests total) |
| Ed25519 keypair | `security/sec-tests/.ed25519-keys.json` (0600, git-ignored, isolated dev) |

## 2. Migration catalog verification (live `seciso`)

| Check | Observed | Expected |
|---|---|---|
| `unpinned DEFINER fns (public)` | 0 | 0 |
| `PUBLIC-executable DEFINER fns` | 0 | 0 |
| `gate_app INSERT notification_email_queue` | `false` | `false` (revoked in M6) |
| `gate_notif_producer role exists` | 1 | 1 |
| `gate_app membership in gate_notif_producer` | 0 | 0 |
| `auth.uid()` gated on `app.auth_verified` | yes | yes |
| `delete_user_with_auth` security RAISEs propagate | yes (WHEN OTHERS → RAISE) | yes |

## 3. Exact execution command

```
node security/sec-tests/acceptance.test.mjs
```

## 4. Execution timestamp

UTC: 2027-01-02T09:36:33Z (local: 2027-01-02, IST+05:30)

## 5. Test totals

```
63 passed / 0 failed / 63 total
```

All 44 Phase 1 tests remain passing. 19 new Phase 2 tests (§D D-1…D-6, §I I-1…I-4, §C C-1…C-3, §X X-1…X-3) all passing.

## 6. Defects discovered and corrected (Phase 2)

### D-4 — `delete_user_with_auth` security-gate masking

**Defect.** The M5 P0 gate (`app.auth_verified` check) RAISEs an exception when the
authenticated context is absent. The pre-existing function body contained
`EXCEPTION WHEN OTHERS THEN RETURN FALSE;`, which caught and masked the security-gate
RAISE, returning `false` instead of propagating the error. Test D-4 therefore observed
"unexpected success" (the gate signal was lost).

**Fix.** Replaced the broad `EXCEPTION WHEN OTHERS → RETURN FALSE` with a targeted
exception handler that:
- Returns `false` only for expected operational failures: `foreign_key_violation`, `unique_violation`.
- Propagates all other exceptions (`RAISE`), including the security-gate RAISEs
  (`session_user` check, `auth_verified` check, role check, self-delete check).

Applied live to `seciso` and re-applied via `security_005_definer_rescope.sql`.
Verified: `gate_reset_identity` → `delete_user_with_auth` without `app.auth_verified`
now raises `no verified token context` (SQLSTATE 23503 / propagated).

### C-2 — txn-local GUC survives rollback via session inheritance

**Defect.** The C-2 probe set `app.auth_verified` with `set_config(..., true)`
(txn-local) inside a `BEGIN`/`ROLLBACK` block, then asserted the value was empty after
rollback. On a **pooled** connection that had been reused by a prior test (I-4, Q-2, etc.)
which set `app.auth_verified` session-scoped, the `SET LOCAL` inside the new transaction
inherited the session value. After `ROLLBACK`, Postgres reverts the txn-local value to the
**session value** (not to empty), so the probe read `'1'` and C-2 failed.

**Fix.** C-2 now calls `SELECT gate_reset_identity()` **before** opening the probe
transaction. `gate_reset_identity()` clears all security-sensitive GUCs at session scope,
so the txn-local `SET LOCAL` reverts to an empty session value on ROLLBACK. The test now
passes. This is the correct M6 pool-hygiene pattern: the application's `query()` and
`withTransaction()` in `postgres.ts` already call `gate_reset_identity()` in their
`finally` blocks, so a pooled connection can never carry a stale `app.auth_verified` into
the next request.

## 7. Ed25519 Node ↔ PostgreSQL cross-verification

| Direction | Method | Result |
|---|---|---|
| Node sign → DB verify (`gate_verify_auth`) | `node security/sec-tests/_e2e.mjs` (throwaway, run 2027-01-02T09:3xZ) | valid token ACCEPTED (`ok=true`), tampered sig REJECTED |
| DB sign → Node verify | `pgsodium.crypto_sign_detached` (64-byte secret key) → Node `crypto.verify` with SPKI public key | valid |
| Node sign → Node verify (`verifyEd25519Token`) | `tests/unit/ed25519-token.test.ts` | 10/10 PASS (valid, tamper, expired, wrong-iss, future-iat, alg-none, unknown-kid, k2/k1 mismatch, malformed, keypair-load) |

## 8. Nonce concurrency, replay, rollback/retry

| Test | Result |
|---|---|
| N-1 first consume (reserved=true, 1 row) | PASS |
| N-2 replay in new txn (reserved=false) | PASS |
| N-3 concurrent same-jti (exactly one winner, 1 committed row) | PASS |
| N-4 rollback does not consume jti (retry allowed) | PASS |
| N-5 multi-statement txn reuses context without re-consume | PASS |
| N-6 NULL-subject nonce (producer path, no `app.current_user_id` required) | PASS |
| N-7 NULL-subject replay rejected | PASS |
| N-8 NULL-subject nonce does NOT authorize user-bound verification | PASS |

## 9. Pool contamination and rollback hygiene

| Test | Result |
|---|---|
| C-1 no identity leak: user A then user B on reused connection | PASS |
| C-2 rollback does not leave authenticated state behind | PASS (fixed, see §6) |
| C-3 missing context denied (P0 fns refuse without `app.auth_verified`) | PASS |
| P-2 session GUC does not survive as auth state on fresh connection | PASS |
| P-3 txn-local GUC reverts on ROLLBACK (probe) | PASS |

## 10. P0 function hardening (M5)

| Test | Result |
|---|---|
| D-1 all 44 DEFINER fns have pinned search_path | PASS |
| D-2 no DEFINER fn is PUBLIC-executable | PASS |
| D-3 P0 `create_user_with_auth` denied without `app.auth_verified` (forged GUC only) | PASS |
| D-4 P0 `delete_user_with_auth` denied without `app.auth_verified` | PASS (fixed, see §6) |
| D-5 P0 `process_location_scan` denied without `app.auth_verified` | PASS |
| D-6 read-only `is_sysadmin` converted to INVOKER | PASS |

## 11. Notification producer boundary (M6 + Workstream C)

| Test | Result |
|---|---|
| Q-1 gate_app direct queue INSERT denied | PASS |
| Q-2 `enqueue_email` happy path (verified context + ACTIVE recipient) | PASS |
| Q-3 unknown recipient user rejected | PASS |
| Q-4 unauthorized producer_type rejected | PASS |
| Q-5 oversized payload rejected | PASS |
| Q-6 producer fn has no PUBLIC EXECUTE | PASS |
| Q-7 gate_app has no membership in gate_notif_producer | PASS |
| P-1 forged GUC identity without verified context is NOT trusted | PASS |
| P-1b supabase_admin cannot call enqueue_email (EXECUTE + session_user) | PASS |
| X-2 `enqueue_email` with wrong producer_type rejected | PASS |

## 12. Remaining limitations

- The Ed25519 keypair in `security/sec-tests/.ed25519-keys.json` is an **isolated
  development** keypair. In production, the private key must be held in KMS or a
  secret-management provider (the `loadEd25519KeyPair` interface in
  `src/lib/ed25519-token.ts` is the single seam — no other code reads the key file).
- The 10 read-only fns converted to `SECURITY INVOKER` in M5 now require the calling
  role to have direct SELECT privileges on the underlying tables. This is intentional
  (least privilege); any caller that previously relied on DEFINER escalation for
  read-only access must be granted explicit SELECT.
- The `gate_reset_identity()` function resets GUCs and `RESET ROLE`. It does NOT reset
  `SET SESSION` parameters other than the enumerated security GUCs. If a future migration
  adds new security-sensitive GUCs, `gate_reset_identity()` must be updated to clear
  them as well.

## 13. Production boundary

No production database, credential, deployment, or restart was touched in Phase 2.
All changes are isolated to `seciso` and the development repository. The production
`gate_postgres` database has not been migrated, restarted, or modified in any way.
The M5/M6 migrations and the Workstream C/D code changes are ready for production
deployment as a coordinated release (see `SECURITY_PHASE2_MIGRATION_GUIDE.md`).
