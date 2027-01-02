# SECURITY PHASE 3 — CLOSURE REPORT

## 1. Verdict
Phase 3 of the CEJOS/Gate hardening campaign is **COMPLETE and verified** on the isolated
`seciso` environment. All four objectives are closed with live evidence; the regression
suite is green. Production was never touched.

## 2. Objectives closed
| Objective | Status | Proof |
|-----------|--------|-------|
| O1 — RLS read-set gap (31 tables) | DONE | R3-1 (24/24 Tier-1 SELECT), R3-2 (5/5 Tier-2 verified-read) |
| O2 — Two unguarded write routes | DONE | R3-3 (alerts INSERT + payload policy), R3-4 (srd SELECT/UPDATE + last_run_by + run policy) |
| O3 — Duplicate migration version collision | DONE | R3-5 (`check-migrations.sh` → 443 unique prefixes, 0 duplicates) |
| O4 — Regression protection across P1/P2 | DONE | Full 68-test suite: **68 passed / 0 failed** |

## 3. Deliverables
| Artifact | Path | State |
|----------|------|-------|
| Phase 3 migration | `SECURITY_PHASE3_MIGRATION.sql` | applied to `seciso`, idempotent |
| Phase 3 rollback | `SECURITY_PHASE3_ROLLBACK.sql` | applied + re-applied cycle verified |
| Discovery & inventory | `SECURITY_PHASE3_DISCOVERY.md` | final |
| Authorization matrix | `SECURITY_PHASE3_AUTHORIZATION_MATRIX.md` | final |
| Test results | `SECURITY_PHASE3_TEST_RESULTS.md` | final (68/68) |
| Requirement traceability | `SECURITY_PHASE3_REQUIREMENT_TRACEABILITY.md` | final |
| Closure report | this file | final |
| Acceptance harness | `security/sec-tests/acceptance.test.mjs` | 68 tests, syntax-clean, 68/68 green |
| App routes | `src/app/api/alerts/route.ts`, `src/app/api/analytics/reports/[id]/run/route.ts` | `tsc --noEmit` clean (repo-wide rc=0) |
| 3D renames | 12 migration files → `20290111000001`–`20290111000012` | committed as renames in working tree |

## 4. Verification record (live, `seciso`)
- **Migration postconditions:** Tier-1 24/24 SELECT-granted; Tier-2 5/5 verified-read
  policies; `alerts` INSERT=true + payload policy=1; `srd` SELECT=true, UPDATE=true,
  `last_run_by`=1, run policy=1.
- **3F rollback/re-apply cycle:** rollback applied → catalog reverts
  (`tier1=f, alerts_ins=f, srd_sel=f, tier2_pol=0, alerts_pol=0, last_run_by=0`);
  re-apply → catalog restores (`t,t,t,t,5,1,1,1`). Clean both directions.
- **Negative probe (Tier-2):** `gate_app` without `app.auth_verified` sees **0 rows** on
  `branch_regulation_bindings`; with `app.auth_verified='1'` the permissive verified-read
  policy admits rows. Fails closed.
- **Regression suite:** `node security/sec-tests/acceptance.test.mjs` → **68 passed / 0
  failed / 68 total**.
- **Typecheck:** `npx tsc --noEmit` → rc=0 (no errors on the two changed routes or anywhere).
- **3D gate:** `bash scripts/check-migrations.sh` → 443 unique prefixes, 0 duplicates,
  scratch replay clean.

## 5. Design-rule compliance (no weakening)
- No blanket `USING(true)` / `WITH CHECK(true)` introduced (Tier-2 + 3C anchor on the
  verified-token GUC or payload validity).
- No `TO public` broadening; all new policies are `TO gate_app`.
- FORCE RLS preserved (no `DISABLE ROW LEVEL SECURITY` anywhere).
- 44 SECURITY DEFINER functions remain pinned-search_path and non-PUBLIC (D-1/D-2 green).
- No Phase 1/2 control removed or loosened.
- No `app.role` / `app.current_user_id` GUC trusted as standalone authentication.

## 6. Known out-of-scope items (documented, deliberately not done)
- 4 pre-existing `USING(true)` policies (`branch_regulation_bindings`,
  `class_doubt_escalations`, `confirmed_knowledge`, `roll_format_rules`) left in place; the
  new narrower `gate_app` policies govern the `gate_app` role without removing them.
- A dedicated `gate_webhook` role for `alerts` INSERT is a follow-on architectural decision
  (the two-route scope used `gate_app` + payload-validity policy).
- The app connection pool still connects as a `BYPASSRLS` service role; these RLS policies
  are defense-in-depth until the `gate_app` cutover.

## 7. Residual risk
Low. All Phase 3 controls are in place and regression-tested. The primary residual risk is
operational: until the application cutover from the `BYPASSRLS` service role to `gate_app`
occurs, the RLS policies enforce at the policy layer but the pool's service role bypasses
them. That cutover is a separate, explicitly-out-of-scope step.

## 8. Production boundary
Untouched. Every DB write was guarded by `current_database() IN ('seciso','gate_monitor')`;
all connections were to `seciso` on `127.0.0.1:5434`. No production service, secret, grant,
role, or migration was modified or restarted.

## 9. Git state
All Phase 3 artifacts are in the working tree, **uncommitted** (no commit was authorized in
this task). Staged/modified:
- `R` (rename): 12 migration files (3D).
- `M`: `security/sec-tests/acceptance.test.mjs`, `src/app/api/alerts/route.ts`,
  `src/app/api/analytics/reports/[id]/run/route.ts`.
- `??`: the 5 `SECURITY_PHASE3_*.md` files + `SECURITY_PHASE3_MIGRATION.sql` +
  `SECURITY_PHASE3_ROLLBACK.sql`.
No force-push or destructive git operation was performed.
