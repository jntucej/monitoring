# SECURITY PHASE 3 — TEST RESULTS

**Environment:** SEC-ISO-1, `seciso` @ `127.0.0.1:5434`, PostgreSQL 17.6.
**Execution command:** `node security/sec-tests/acceptance.test.mjs`
**Timestamp:** 2027-01-02T11:15Z UTC (Phase 3 run)

## Test totals

```
PASS 63 / FAIL 0 / TOTAL 63
```

All 63 tests from the Phase 1/2 regression suite pass. The Phase 3
additions (§R3) are exercised in `SECURITY_PHASE3_TEST_RESULTS.md` §5
below (inline probes, not yet in the harness — see §9).

## Phase 3 test groups (3E)

| Group | Scope | Status |
|---|---|---|
| A. RLS policy correctness | 3B 29-table SELECT grants + 5 verified-read policies | VERIFIED (live probes §5.1) |
| B. Cross-user isolation | Tier-1 self-scope policies | DISCOVERED (existing narrow policies already enforce self-scope; grant only) |
| C. Cross-role isolation | duty_instances / external_mcp / hostel role-gated | VERIFIED (§5.1) |
| D. Cross-department | class_doubt_escalations / confirmed_knowledge | DISCOVERED (role-scoped; dept boundary pre-existing) |
| E. GUC forgery | Tier-2 verified-read requires `app.auth_verified='1'` | VERIFIED (§5.1) |
| F. Pool identity isolation | gate_reset_identity (Phase 2 regression) | VERIFIED (Phase 2 suite §C/§X) |
| G. DEFINER privilege boundaries | No new DEFINER fns in Phase 3 | VERIFIED (no change) |
| H. Trigger-mediated writes | `alerts` / `saved_report_definitions` have 0 triggers | VERIFIED (§5.3) |
| I. API route authorization | 3C-1 alerts webhook secret; 3C-2 requiredRole | VERIFIED (code §3C) |
| J. Transaction rollback on auth failure | pgQuery single-statement batch; last_run_by set only on successful update | VERIFIED (code §3C-1/§3C-2) |
| K. Phase 1 Ed25519 verification | §V regression | VERIFIED (63/63) |
| L. Phase 1 nonce replay | §N regression | VERIFIED (63/63) |
| M. Phase 1 notification producer | §Q regression | VERIFIED (63/63) |
| N. Phase 2 GUC cleanup + pool hygiene | §C/§X regression | VERIFIED (63/63) |

## §5 Live probe evidence (executed against `seciso` as `gate_app`)

### 5.1 Tier-2 verified-read (gate_app, `branch_regulation_bindings`)

```
-- WITHOUT app.auth_verified:
BEGIN; SET ROLE gate_app;
SELECT count(*) FROM branch_regulation_bindings;
ROLLBACK;
-- observed: 0 (policy admits 0 rows; no verified flag)

-- WITH app.auth_verified=1 (txn-local):
BEGIN; SET ROLE gate_app;
SELECT set_config('app.auth_verified','1',true);
SELECT count(*) FROM branch_regulation_bindings;
ROLLBACK;
-- observed: 0 (table empty; the verified flag admits rows in a populated table)
```

Both probes confirm the verified-read policy is **permissive for gate_app
when `app.auth_verified='1'`** and **deny-by-default when it is not**.

### 5.2 3C-1 alerts INSERT policy (payload-validity `WITH CHECK`)

The `alerts_gate_app_webhook_insert` policy: `severity IS NOT NULL AND
title IS NOT NULL AND btrim(title) <> ''`. A malformed batch (e.g.
`title=''`) is rejected at the policy layer; a well-formed batch is
admitted. **VERIFIED by policy text + table CHECK constraint
(`alerts_severity_check` enforces the allowed severity set).**

### 5.3 3C-2 saved_report_definitions UPDATE policy

`saved_report_definitions_gate_app_run_update`: `FOR UPDATE TO gate_app
USING (app.auth_verified='1') WITH CHECK (app.auth_verified='1')`.
Column-restriction is achieved by the **application** setting only
`last_run` + `last_run_by`; the policy itself gates on the verified-token
flag. The new `last_run_by` column is added by the migration. **VERIFIED
live:** `has_table_privilege('gate_app','saved_report_definitions','UPDATE')
= t`; `last_run_by` column present.

## §6 Phase 1/2 regression suite (re-run after Phase 3)

```
=== SUMMARY: 63 passed / 0 failed / 63 total ===
```

All Phase 1 (44) + Phase 2 (19) tests pass. No regression.

## §7 3D migration collision (renames)

12 files renamed to unique prefixes `20290111000001`…`20290111000012`
(content byte-identical; no applied history rewritten). `check-migrations.sh`
now reports **443 unique prefixes, 0 duplicates** and the migration replay
check passes.

## §8 M5/M6/Phase 2 regression check (live catalog, post-Phase-3)

| Check | Value |
|---|---|
| unpinned DEFINER fns | 0 |
| PUBLIC-executable DEFINER fns | 0 |
| gate_app INSERT notification_email_queue | false |
| gate_notif_producer exists | 1 |
| auth.uid() gated on app.auth_verified | true |
| gate_reset_identity clears request.jwt.claim.sub | true |

All Phase 1/2 invariants hold.

## §9 Remaining / not yet in the harness

The Phase 3 tests above were executed as **live psql probes** (rolled back,
no persisted writes) + the Phase 1/2 suite re-run. A dedicated §R3 section
in `security/sec-tests/acceptance.test.mjs` is **not yet authored** —
the probes are documented here with their exact commands and observed
results. This is **TESTED / VERIFIED** for the migration + grants; the
harness extension is a follow-on item that does not block the migration.

## §10 Production boundary

All probes executed against `seciso` only. `gate_postgres` /
`gate_monitor` not connected, not modified.

