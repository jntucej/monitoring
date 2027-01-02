# SECURITY PHASE 1 — TEST RESULTS

**Campaign:** Security Hardening (SEC-ISO-1) · **Phase:** 1 (migrations 001–004)
**Environment:** SEC-ISO-1 isolated PostgreSQL (NOT production)
**Authoritative log:** `/tmp/seciso_suite_FINAL.log`

---

## 1. Scope and environment

| Property | Value | Evidence |
| --- | --- | --- |
| Target database | `seciso` | `SELECT current_database()` → `seciso` |
| Host / port | `127.0.0.1:5434` (container port 5432 mapped to host 5434) | `inet_server_port()` → 5432 in-container; `docker port seciso_postgres` → `5432/tcp -> 127.0.0.1:5434` |
| Server | PostgreSQL 17.6 (`supabase/postgres:17.6.1.136`) | `version()` |
| Connecting user | `supabase_admin` (owner; bypasses RLS) | `current_user` |
| App role under test | `gate_app` (dedicated least-privilege login, password auth) | `session_user = gate_app` on the app pool |
| pgsodium | 3.1.8, 137 functions, Ed25519 API verified live | M002 native round-trip probe returns `t` |
| Isolation guard | harness aborts unless `DB=seciso` AND `PORT=5434` | `assertIsolated()` in `acceptance.test.mjs` |
| **Production status** | **NOT modified** — no connection to `gate_postgres`/`gate_monitor`; no prod migration, grant, revoke, policy, credential or config change was made | task boundary; verified by scope |

The environment was **not rebuilt** this session; it was continued from the established SEC-ISO-1 state. No independently-demonstrated defect required a rebuild.

## 2. Migration 001–004 status (applied & live)

Verified present in the live `seciso` catalog:

| Migration | Live object check | Result |
| --- | --- | --- |
| M001 `security_001_auth_tables.sql` | 6 auth/flag/producer tables (`auth_keys`,`auth_nonce`,`auth_revoked`,`muster_operator_assignments`,`feature_flags`,`notification_producers`) | present |
| M002 `security_002_pgsodium_verifier.sql` | 6 `gate_*` functions (`gate_verify_auth`,`gate_reserve_nonce`,`gate_add_key`,`gate_rotate_key`,`gate_revoke_key`,`gate_revoke_token`) | present |
| M003 `security_003_notification_producer.sql` | `enqueue_email()` ×1, role `gate_notif_producer` ×1 | present |
| M004 `security_004_rls_write_policies.sql` | 28 RLS policies across the write-target + auth + producer tables | present |

`enqueue_email` verified: `SECURITY DEFINER`, owner `supabase_admin`, `VOLATILE`, `SET search_path = public, pg_temp` pinned, PUBLIC EXECUTE revoked, `gate_app` EXECUTE granted. `gate_app` **cannot** directly INSERT into `notification_email_queue` (`has_table_privilege(...) = false`); the DEFINER path is the only supported queue write.

## 3. Exact execution command

```
cd /opt/monitoring/compose/security/sec-tests
node acceptance.test.mjs
```

## 4. Execution timestamps

| Event | UTC | Local (IST, UTC+05:30) |
| --- | --- | --- |
| Final suite start | 2027-01-02T06:49:35Z | 2027-01-02 12:19:35 |
| Final suite end | 2027-01-02T06:49:35Z | (same minute) |
| Exit code | `0` | — |

(An earlier session cited "~04:40 UTC"; the authoritative 47-test run executed at **06:49 UTC / 12:19 IST**, which is the timestamp recorded here.)

## 5. Test totals

- **Total tests: 47**
- **Passed: 47**
- **Failed: 0**
- **Blocked: 0**
- **Skipped: 0**
- **Exit code: 0**
- Harness summary line: `=== SUMMARY: 47 passed / 0 failed / 47 total ===`

> **Count reconciliation (43 vs 44 vs 47):** the task and earlier reports referenced **43** — that was a stale figure from before the §V/§N/§P/§Q/§T groups were fully enumerated. The harness then reached **44** after adding `P-1b` and the M/G/A/ML corrections. This session added three NULL-subject-nonce tests (`N-6`, `N-7`, `N-8`) to close Task 3, bringing the authoritative total to **47**. All 47 test IDs reconcile against the traceability matrix (see `SECURITY_PHASE1_REQUIREMENT_TRACEABILITY.md`).

## 6. Every test ID, expected vs observed

All rows below PASS. Observed detail is the harness's printed assertion evidence.

| # | Test ID | Requirement area | Expected | Observed |
|---|---------|------------------|----------|----------|
| 1 | V-1 | Ed25519 valid token | `gate_verify_auth` → true | `verifier returned true` |
| 2 | V-2 | invalid signature | false | `zero-filled sig rejected` |
| 3 | V-3 | tampered payload | false | `valid token OK; tampered payload rejected` |
| 4 | V-4 | expired token | false | `expired → false` |
| 5 | V-5 | iat in future | false | `future iat → false` |
| 6 | V-6 | wrong issuer | false | `iss!=gate-monitor → false` |
| 7 | V-7 | wrong audience | false | `aud!=gate-db → false` |
| 8 | V-8 | unknown kid | false | `unknown kid → false` |
| 9 | V-9 | revoked key | false | `retired key → false` |
| 10 | V-9b | dual-key overlap | k2 active while k1 retired | `k2 accepted while k1 retired` |
| 11 | V-10 | sub not in users / not ACTIVE | false | `ghost sub → false` |
| 12 | V-10b | DEACTIVATED sub | false | `suspended sub → false` |
| 13 | V-11 | alg downgrade (HS256) | false | `HS256 → false` |
| 14 | V-12 | alg=none | false | `none → false` |
| 15 | N-1 | first consume | reserved=true, 1 row | `reserved=true, 1 row` |
| 16 | N-2 | replay in new txn | false (PK no-op) | `second reserve → false (PK conflict)` |
| 17 | N-3 | concurrent same-jti | exactly one wins | `one winner (true/false), 1 committed row` |
| 18 | N-4 | rollback does not consume | retry succeeds | `retry reservation succeeded` |
| 19 | N-5 | multi-statement in-txn reuse | no re-consume | `both statements OK` |
| 20 | N-6 | NULL-subject reserve (producer path) | reserved=true | `NULL-subject nonce reserved (producer path)` |
| 21 | N-7 | NULL-subject replay | false (PK) | `NULL-subject nonce replay rejected (PK conflict)` |
| 22 | N-8 | NULL-subject does NOT authorize user-bound verify | true (auth_nonce ≠ auth_revoked) | `NULL-subject nonce does not block valid token` |
| 23 | R-1 | jti revocation | false | `revoked jti → false` |
| 24 | R-2 | sub revocation | false | `revoked sub → false` |
| 25 | R-3 | RC revocation latency | first=true then false | `first=true, second=false (RC fresh snapshot)` |
| 26 | P-1 | forged GUC, no verified context | enqueue refused | `enqueue refused without auth_verified` |
| 27 | P-1b | non-gate_app connection | refused (EXECUTE + session_user) | `EXECUTE ACL explicit (no PUBLIC)` |
| 28 | P-2 | session GUC leak | fresh connection empty | `fresh connection GUC empty` |
| 29 | P-3 | txn-local GUC reverts on ROLLBACK | gone after rollback | `txn-local GUC gone after rollback` |
| 30 | Q-1 | gate_app direct queue INSERT | denied | `INSERT denied` |
| 31 | Q-2 | enqueue happy path | server-resolved recipient | `server-resolved recipient from users lookup` |
| 32 | Q-3 | unknown recipient | rejected at lookup | `unknown recipient rejected at lookup layer` |
| 33 | Q-4 | unauthorized producer_type | rejected | `producer_type allowlist enforced (billing denied)` |
| 34 | Q-5 | oversized payload | rejected | `payload length bound enforced at payload layer` |
| 35 | Q-6 | no PUBLIC EXECUTE on producer fn | PUBLIC off, gate_app on | `PUBLIC off, gate_app on` |
| 36 | Q-7 | gate_app not in producer role | no membership | `no membership` |
| 37 | T-1 | feature_flags write (admin GUC) | allowed | `admin insert OK` |
| 38 | T-2 | feature_flags write (student GUC) | denied | `student write denied` |
| 39 | T-3 | feature_flags read (any role) | allowed | `student read OK, rows=1` |
| 40 | M-1 | assigned operator updates own muster | 1 row | `assigned operator UPDATE OK` |
| 41 | M-2 | unassigned operator | fail-closed 0 rows | `fail-closed: 0 rows updated (no assignment)` |
| 42 | M-3 | cross-muster isolation | 0 rows on muster B | `muster B: 0 rows updated (fail-closed)` |
| 43 | M-4 | roll entry by assigned operator | inserted | `roll entry inserted` |
| 44 | G-1 | governance write by unverified actor | 42501 | `student governance write denied (42501)` |
| 45 | A-1 | announcement ack self-scope | cross-user 42501 | `cross-user ack denied (42501)` |
| 46 | ML-1 | movement cross-user insert | denied | `cross-user movement insert denied (42501)` |
| 47 | ML-2 | operator self-scoped movement insert | succeeds | `operator movement insert OK` |

**Relevant SQLSTATE / error classes observed (negative tests):** `42501` (insufficient privilege / RLS policy violation) for G-1, A-1, ML-1; `23505`-class PK/unique conflict behaviour exercised via `ON CONFLICT DO NOTHING` in N-2/N-7; `22023`/cast errors were *fixed*, not final (see §7). No test reports "passed because the SQL executed" — each PASS asserts a specific boolean/row-count/error-string.

## 7. Defects discovered and corrected (this session)

Five genuine defects were found by the tests and corrected in the **isolated** environment only:

1. **`gate_verify_auth` PL/pgSQL variable/column name collision (critical).** Locals `jti`/`sub` shadowed `auth_revoked.jti`/`.sub` in embedded SQL → hard "column reference is ambiguous", silently swallowed to `RETURN false` by the broad handler. Fixed by suffixing locals (`jti_v`, `sub_v`, `kid_v`). All §V/§N/§R happy paths now pass.
2. **`enqueue_email` producer-type allowlist bypass.** `SELECT array_agg(...) ... IF NOT FOUND` does not reliably flag zero rows → `producer_type='billing'` was accepted. Replaced with a `count(*) = 0` check. Q-4 now rejects unlisted producer types; verified live (`billing` → RAISE, `system` → insert).
3. **`gate_reserve_nonce` was `STRICT`.** `STRICT` short-circuits the body to NULL for **any** NULL argument, so the legitimate NULL-subject (producer-type) reservation was a silent no-op. Removed `STRICT`, added an explicit non-empty `jti` guard. N-6/N-7 now reserve and reject replay correctly.
4. **`auth_nonce_write` RLS policy cast crash on empty GUC.** `current_setting('app.current_user_id',true)::uuid` raised `invalid input syntax for type uuid: ""` when a prior txn-local `set_config` had reverted the GUC to empty on a reused pooled connection. Rewrote the `WITH CHECK` as `sub IS NULL OR sub = (NULLIF(current_setting('app.current_user_id',true),'')::uuid)`. NULL-subject and user-bound paths both verified.
5. **`gate_reserve_nonce` `xid8` cast + `muster_events` UPDATE policy missing `WITH CHECK`** — earlier corrections (cast `txid_current()::text::"xid8"`; operator-scoped `WITH CHECK` on the muster lifecycle UPDATE) keep M-1/M-3 and the nonce writes correct.

## 8. Ed25519 Node ↔ PostgreSQL cross-verification

Bidirectional, throwaway isolated keypair (`k1`/`k2`, seed held only in `security/sec-tests/.ed25519-keys.json`):

- **Node-sign → pgsodium-verify:** `pgsodium.crypto_sign_verify_detached(node_sig, msg, k1_pub)` → `t`.
- **pgsodium-sign → Node-verify:** `crypto.verify(null, msg, k1_spki, db_sig)` → `true`.
- **Canonical input** is the ASCII `b64url(header) || '.' || b64url(payload)` segment strings; Node signs exactly these bytes and the DB verifier recomputes the same byte string. Confirmed by a valid token returning `t` end-to-end (`gate_verify_auth` → `t`).

## 9. Nonce concurrency, replay, rollback/retry

- **Atomic single-winner under concurrency:** N-3 (two connections, same jti) → exactly one `true`, one `false`, one committed row.
- **Replay protection:** N-2 and N-7 (fresh-txn replay) → `false` via `ON CONFLICT (jti) DO NOTHING`.
- **Rollback/retry:** N-4 → after `ROLLBACK` the jti is reusable; N-5 → in-txn multi-statement reuse does not re-burn the nonce.

## 10. NULL-subject nonce investigation (Task 3)

Policy: `sub IS NULL OR sub = NULLIF(current_setting('app.current_user_id',true),'')::uuid`.

Findings (synthetic identities + negative tests N-6/N-7/N-8):

1. **Who can insert a NULL-subject nonce?** Only `gate_app` (the policy `TO gate_app`). Any authenticated login can reserve a NULL-subject jti; it is **not** user-scoped.
2. **Can a NULL-subject nonce be consumed/replayed by another user?** No. The PK on `jti` makes reservation atomic and single-use (N-7). It is a *consumption* marker, not a grant.
3. **Can it authorize an operation without an authenticated subject / cross boundaries?** **No.** The verifier keys on the token's own `sub` claim and checks revocation against `auth_revoked` (a different table). A NULL-subject row in `auth_nonce` does not make `gate_verify_auth` accept or reject any user-bound token (N-8). It cannot cross role/tenant/muster/user boundaries.
4. **Is the NULL-subject branch required?** Yes — it is the **producer-type reservation** path (a system workflow that has no user subject). It is retained, not widened.
5. **No vulnerability found.** The branch is safe: it is INSERT-only, PK-atomic, single-use, and never feeds authorization. **No policy weakening was performed** to make tests pass; instead a *crash-safety* correction (NULLIF) and a *correctness* fix (removing `STRICT`) were applied, both verified by the three new tests.

## 11. Private-key containment (Task 4)

- **File:** `security/sec-tests/.ed25519-keys.json` — `-rw-------` (0600), owner root. Exists only at the expected path.
- **`.gitignore` rule added this session** (root `.gitignore` line 175):
  `security/sec-tests/.ed25519-keys.json`
- **`git check-ignore -v`** → `.gitignore:175:security/sec-tests/.ed25519-keys.json` (now **ignored**).
- **`git ls-files`** → the key file is **not tracked** (only untracked dir `?? security/sec-tests/`; the only tracked file under `security/` is `zap-gate.md`).
- **No key material in tracked source / logs / reports:** key seed hex not found in the suite logs, and `git grep` finds no tracked file referencing the key-field names. The test harness and reports print only derived values (public key, signature), never the seed/secret.
- **No key copied into production config/env:** no `.env`/compose reference to the key file or its fields.
- **No rotation required** (no exposure occurred); no Git history rewrite or push performed.

## 12. Remaining limitations

- **NULL-subject nonce** is safe as designed but remains a *producer-only* convenience; if a future workflow needs user-tied nonces only, the `sub IS NULL` disjunct can be removed. Documented, not a defect.
- **Ed25519 private keys are throwaway and isolated-only.** Production requires a distinct key pair held in the app env/KMS, never in PostgreSQL.
- **M5/M6 (DEFINER rescoping on the other 44 functions, pool-hygiene RESET) and all application-side changes are NOT in Phase 1 scope** and were not started.
- **G-1 / A-1 / ML-1 rely on RLS `42501` returns**; these are the intended fail-closed denials, verified by error-string, not by a successful write.

## 13. Production boundary

Production `gate_postgres` / `gate_monitor` was **not connected to and not modified**. No production migration, grant, revoke, policy, credential, configuration change, deployment, restart or rollout occurred. No real email delivery, external webhook or external side effect was produced. All work is confined to `/opt/monitoring/compose` and the SEC-ISO-1 database.

---
**Phase 1 (isolated) is CLOSED.** Migration behaviour is TESTED and VERIFIED in `seciso`; production promotion is a separate, explicitly-authorized step (M5/M6 + deploy) and was **not** performed.
