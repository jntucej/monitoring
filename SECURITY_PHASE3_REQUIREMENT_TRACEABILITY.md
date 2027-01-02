# SECURITY PHASE 3 — REQUIREMENT TRACEABILITY

Every Phase 3 objective, mapped to its implementation artifact, test, and evidence.
Status labels: **DONE** = implemented + verified live; **VERIFIED** = test executed green.

## 1. Objectives from the Phase 3 brief

| # | Requirement | Artifact | Test | Evidence | Status |
|---|-------------|----------|------|----------|--------|
| O1 | Close the RLS read-set gap for tables lacking a `gate_app` SELECT policy (original count 32, recalculated **31**) | `SECURITY_PHASE3_MIGRATION.sql` (Tier-1 GRANTs + Tier-2 verified-read policies) | R3-1, R3-2 | `SECURITY_PHASE3_TEST_RESULTS.md` §5 | DONE + VERIFIED |
| O2 | Secure the two unguarded application write routes | `SECURITY_PHASE3_MIGRATION.sql` (3C-1 alerts, 3C-2 srd) + `src/app/api/alerts/route.ts` + `src/app/api/analytics/reports/[id]/run/route.ts` | R3-3, R3-4 | test-results §5.2, §5.3 | DONE + VERIFIED |
| O3 | Resolve the duplicate migration version-prefix collision | 12 file renames (`20261224…`→`20290111…` etc.) | R3-5 | `check-migrations.sh` → 443 unique, 0 dup | DONE + VERIFIED |
| O4 | Regression protection across Phase 1 + Phase 2 controls | `acceptance.test.mjs` full 63-test suite + 5 new R3 tests | all 68 | SUMMARY 68/68 | DONE + VERIFIED |

## 2. O1 — RLS read-set gap (31 tables)

### 2.1 Recalculation
- Original Phase 1 finding: **32** tables. Live inventory (2027-01-02): **31** — one table
  (`governance_actions`) already carries a `gate_app` SELECT+INSERT+UPDATE grant from Phase 2
  (Class B: existing policy sufficient). Recalculated count drives all implementation.

### 2.2 Per-table mapping (31)
| Table | Class | Mechanism | Test |
|-------|-------|-----------|------|
| `agent_traces`, `chat_group_members`, `chat_group_notification_preferences`, `chat_groups`, `chat_message_receipts`, `chat_messages`, `duty_instances`, `duty_shifts`, `external_mcp_audit`, `external_mcp_clients`, `external_mcp_incidents`, `faculty_ai_tool_calls`, `faculty_change_sets`, `faculty_missions`, `faculty_uploaded_evidence`, `hostel_buildings`, `hostel_rooms`, `import_batch_rows`, `import_batches`, `staff_ai_tool_calls`, `staff_change_sets`, `staff_missions`, `staff_profiles`, `staff_uploaded_evidence` (24) | A (genuine missing) | **Tier-1:** `GRANT SELECT … TO gate_app`. The pre-existing narrow per-table SELECT policy already governs which rows `gate_app` sees; only the base table privilege was missing. No new policy. | R3-1 (24/24) |
| `agent_manifests`, `branch_regulation_bindings`, `class_doubt_escalations`, `confirmed_knowledge`, `roll_format_rules` (5) | A (genuine missing, FORCE RLS) | **Tier-2:** `GRANT SELECT` + new `TO gate_app` SELECT policy `…_gate_app_verified_read` anchored on `current_setting('app.auth_verified',true)='1'`. Fails closed when the GUC is unset. **No `USING(true)` introduced.** | R3-2 (5/5) |
| `governance_actions` | B (already sufficient, Phase 2) | No change. | — |
| `announcement_recipients` | C (unused, no app consumer) | No policy added (brief §4: do not create policies merely to clear inventory). | — |

### 2.3 No-`USING(true)` rule honored
- Pre-existing blanket policy `20270101000013_gate_app_rls_read_set_select.sql` uses `USING (true)`.
  Phase 3 did **not** replicate it. The Tier-2 policies are strictly narrower for `gate_app`.
- Verified: R3-2 asserts the 5 policies are `PERMISSIVE` with `qual LIKE '%app.auth_verified%'`
  and role `gate_app` — not `USING(true)`.

## 3. O2 — Two unguarded write routes

### 3.1 Route 1 — `POST /api/alerts` (webhook, shared-secret, no user session)
- **Before:** `db.from("alerts").insert(rows)`; `gate_app` had **no INSERT grant** → every insert
  failed, or an over-broad grant was the only alternative.
- **Now:** `SECURITY_PHASE3_MIGRATION.sql` → `GRANT INSERT ON alerts TO gate_app` +
  `alerts_gate_app_webhook_insert` policy with `WITH CHECK (severity IS NOT NULL AND
  title IS NOT NULL AND btrim(title) <> '')` (payload validity, not `true`).
- App change: `src/app/api/alerts/route.ts` rewritten to a single parameterized batch via
  `pgQuery` (no client-side row-by-row loop).
- Test: R3-3 (INSERT grant `t`, payload policy `1`).

### 3.2 Route 2 — `POST /api/analytics/reports/[id]/run`
- **Before:** non-transactional; no `last_run_by`; no base grant; a runner could re-point a
  report to an arbitrary dataset (privilege-escalation path).
- **Now:** `SECURITY_PHASE3_MIGRATION.sql` → `GRANT SELECT, UPDATE ON
  saved_report_definitions TO gate_app` + new column `last_run_by` +
  `saved_report_definitions_gate_app_run_update` UPDATE policy (column-restricted,
  `auth_verified='1'`-gated). Report body columns (`query_json`, `dataset`, `metrics`, `name`)
  are **not** mutable through this policy.
- App change: `src/app/api/analytics/reports/[id]/run/route.ts` `handlePost` records
  `last_run_by = auth.userId`.
- Test: R3-4 (SELECT `t`, UPDATE `t`, column `1`, run policy `1`).

## 4. O3 — Migration version collision (3D)
- **Before:** 11 distinct duplicate version-prefix groups; `check-migrations.sh` fails on the
  first hit.
- **Now:** 12 colliding files renamed to unique prefixes `20290111000001`–`20290111000012`
  (content byte-identical, `git mv`; the `schema_migrations` ledger is empty on `seciso` and
  `db-bootstrap.sh` replays by filename order, so no applied history is rewritten).
- **Now:** `check-migrations.sh` → 443 unique prefixes, 0 duplicates.
- Test: R3-5 shells out to `check-migrations.sh` and asserts 0 duplicates.

## 5. O4 — Regression protection
- `acceptance.test.mjs` grew from 63 → **68** tests (added R3-1…R3-5).
- Full 68-test run: **68 passed / 0 failed** after all Phase 3 DB changes.
- Phase 1 + Phase 2 suites (the 63 pre-existing tests) remain green — no Phase 1/2 control
  weakened.

## 6. Design-rule audit (Phase 3 §4 — honored)
| Rule | Compliance |
|------|-----------|
| No blanket `USING(true)` / `WITH CHECK(true)` | ✓ — Tier-2 uses `auth_verified` GUC; 3C-1 uses payload validity; 3C-2 uses GUC + column restriction |
| No `TO public` broadening | ✓ — all new policies are `TO gate_app` |
| Correct authenticated identity | ✓ — Tier-2/3C-2 anchor on `app.auth_verified='1'` (set only after `gate_verify_auth` passes) |
| Resource-level scope | ✓ — Tier-1 rows governed by pre-existing narrow policies; 3C-2 restricts to run-metadata columns |
| Explicit NULL / malformed handling | ✓ — `btrim(title)<>''`; GUC unset ⇒ `=''` is false ⇒ fail-closed |
| No forgeable GUC as standalone auth | ✓ — `auth_verified` is only set inside `gate_verify_auth` (signed-token path); a forged `app.role` alone still yields `auth.uid()=NULL` (Phase 2 test I-3) |
| Preserve FORCE RLS + SECURITY DEFINER ownership/ACL | ✓ — no `ALTER TABLE … DISABLE ROW LEVEL SECURITY`; no DEFINER re-ownership; 44 DEFINER fns still pinned (test D-1) |

## 7. Production boundary
- All work executed against isolated `seciso` (`127.0.0.1:5434`) only.
- Migration + rollback both contain a `current_database() NOT IN ('seciso','gate_monitor')`
  guard that `RAISE EXCEPTION`s on any other database.
- Production `gate_postgres` / `gate_monitor` untouched.

## 8. Known out-of-scope items (documented, not silently dropped)
- **4 pre-existing `USING(true)` policies** on `branch_regulation_bindings`,
  `class_doubt_escalations`, `confirmed_knowledge`, `roll_format_rules` remain in place
  (out of Phase 3 scope; removal risks live consumers). The new Tier-2 `gate_app`-scoped
  policies are strictly narrower for `gate_app` and are the active gate for that role.
- **Dedicated `gate_webhook` role** for the `alerts` insert is a documented follow-on
  decision, not implemented (out of the two-route scope).
- **App pool currently connects as a `BYPASSRLS` service role** (per `dbClient.ts`), so these
  RLS policies are defense-in-depth; the `gate_app` cutover is the future enforcement step.

## 9. Execution-integrity labels
- **DONE + VERIFIED:** O1 (3B), O2 (3C), O3 (3D), O4 (regression).
- All "DONE" claims above are backed by a live `seciso` probe or a green harness test in
  `SECURITY_PHASE3_TEST_RESULTS.md`; none are by-assertion-only.
