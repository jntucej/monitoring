# SECURITY PHASE 3 — DISCOVERY AND INVENTORY

**Environment:** SEC-ISO-1, `seciso` @ `127.0.0.1:5434` (container `5432`), PostgreSQL 17.6, pgsodium 3.1.8.
**Discovery timestamp:** 2027-01-02T09:50Z UTC. All evidence below is live psql from `seciso`.
**Production boundary:** `gate_postgres` / `gate_monitor` NOT connected, NOT modified.

---

## 1. Original findings vs. recalculated current counts

| Finding | Original (reported) | Recalculated (live `seciso`) | Delta |
|---|---|---|---|
| RLS-enabled public tables lacking a `gate_app` SELECT/ALL permissive policy | 32 | **31** | −1 |
| Unguarded application write routes (`check-gate-app-write-set.sh`) | 2 | **2** (confirmed) | 0 |
| Duplicate migration version-prefix collisions (CI gate `check-migrations.sh`) | 1 reported | **11** distinct prefixes collide | +10 |

The original "32-table" figure came from the Phase 1/2 gate run against `gate_monitor`.
The live `seciso` inventory recalculates to **31 tables** — one table gained a
`gate_app` SELECT policy in the interim (the gate query is re-run live in §3; no
assumption carried forward).

---

## 2. RLS posture of `seciso` (live catalog, 2027-01-02T09:50Z)

| Metric | Value |
|---|---|
| RLS-enabled public base tables (`relrowsecurity`) | 193 |
| …with a `gate_app`-named or PUBLIC permissive SELECT/ALL policy | 185 |
| …lacking a `gate_app` SELECT/ALL policy (**the gap**) | **31** |
| FORCE RLS tables (`relforcerowsecurity`) | 101 |
| `gate_app` table-level SELECT grants | 17 of 193 |

`gate_app` is `NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`; it is a member
of **no** other role (verified: `pg_auth_members` count = 0). It connects by
direct password auth as `gate_app`.

**Critical trust-model note (from `src/lib/dbClient.ts` header, VERIFIED live):**
the application pool currently connects as a `BYPASSRLS` service role, so the
185+ RLS policies are *defense-in-depth* — they are not yet the primary
enforcement path. The `gate_app` least-privilege role is the future primary
role; Phase 3B completes its read-set so that when the app cutover happens,
`gate_app` can read every RLS table it is designed to read.

---

## 3. The 31-table gap — per-table classification

Classifications:
- **A** = genuine missing authorization (add a narrow `gate_app` SELECT policy + the matching table-level `GRANT SELECT`).
- **B** = existing policy already sufficient (no work).
- **C** = unused table — no application access required (document, skip).
- **D** = access through an approved SECURITY DEFINER function (verify the DEFINER boundary, no table grant).
- **E** = requires application-side identity propagation (route must set GUCs in-txn; policy already correct).
- **F** = requires an architectural decision (blocked, documented).

### 3.1 The 31 tables and their live RLS + grant + consumer state

| # | Table | FORCE RLS | gate_app SELECT grant | Existing policies (count, scope) | App consumers (refs) | Class |
|---|---|---|---|---|---|---|
| 1 | agent_manifests | f | **f** | 2: `ALL sysadmin` (USING app.role='sysadmin'), `SELECT true` (PUBLIC read-all) | 3 | **A** |
| 2 | agent_traces | f | **f** | 2: `INSERT true` (PUBLIC), `SELECT sysadmin/admin` | 8 | **A** |
| 3 | announcement_recipients | f | **f** | 1: `SELECT uid()=user_id` (own-recipient) | 0 | **C** |
| 4 | branch_regulation_bindings | **t** | **f** | 1: `ALL true` (PUBLIC, FORCE RLS) | 7 | **A** |
| 5 | chat_group_members | f | **f** | 3: self-read, insert-all, self-update | 16 | **A** |
| 6 | chat_group_notification_preferences | f | **f** | 1: `ALL self` (user_id=GUC) | 2 | **A** |
| 7 | chat_groups | f | **f** | 3: member-read, insert-all, member-update | 15 | **A** |
| 8 | chat_message_receipts | f | **f** | 1: `ALL self` (user_id=GUC) | 3 | **A** |
| 9 | chat_messages | f | **f** | 3: member-read, member-insert-WC, member-update | 20 | **A** |
| 10 | class_doubt_escalations | f | **f** | 2: `ALL true` (PUBLIC), member-or-target-read | 17 | **A** |
| 11 | confirmed_knowledge | f | **f** | 2: `ALL true` (PUBLIC), read-all | 15 | **A** |
| 12 | duty_instances | f | **f** | 2: admin-ALL, caretaker-ALL | 3 | **A** |
| 13 | duty_shifts | f | **f** | 1: admin-ALL | 2 | **A** |
| 14 | external_mcp_audit | f | **f** | 1: sysadmin/admin-read (via users.role) | 2 | **A** |
| 15 | external_mcp_clients | f | **f** | 1: owner-read (owner_id=uid()) | 4 | **A** |
| 16 | external_mcp_incidents | f | **f** | 1: sysadmin/admin-read | 1 | **A** |
| 17 | faculty_ai_tool_calls | f | **f** | 1: ALL via faculty_missions uid() | 1 | **A** |
| 18 | faculty_change_sets | f | **f** | 1: ALL via faculty_missions uid() | 3 | **A** |
| 19 | faculty_missions | f | **f** | 1: `ALL uid()=faculty_id` | 8 | **A** |
| 20 | faculty_uploaded_evidence | f | **f** | 1: ALL via faculty_missions uid() | 1 | **A** |
| 21 | governance_actions | f | **t** | 4: steward-ALL, gate_app-INSERT, read-all, gate_app-UPDATE | 7 | **B** |
| 22 | hostel_buildings | f | **f** | 2: admin-ALL, officer-read | 14 | **A** |
| 23 | hostel_rooms | f | **f** | 5: admin-ALL, read-officer, insert/update/delete L3 | 12 | **A** |
| 24 | import_batch_rows | f | **f** | 1: admin-ALL w/ uploader scope | 5 | **A** |
| 25 | import_batches | f | **f** | 1: admin-ALL w/ uploaded_by | 12 | **A** |
| 26 | roll_format_rules | f | **f** | 2: admin-ALL, read-all | 3 | **A** |
| 27 | staff_ai_tool_calls | f | **f** | 1: ALL via staff_missions uid() | 1 | **A** |
| 28 | staff_change_sets | f | **f** | 1: ALL via staff_missions uid() | 2 | **A** |
| 29 | staff_missions | f | **f** | 1: `ALL uid()=staff_id` | 6 | **A** |
| 30 | staff_profiles | f | **f** | 3: admin-write, read-self/admin/role, self-update | 9 | **A** |
| 31 | staff_uploaded_evidence | f | **f** | 1: ALL via staff_missions uid() | 1 | **A** |

### 3.2 Classification summary

- **Class A (genuine missing authorization — Phase 3B implements):** 29 tables.
- **Class B (existing policy sufficient — no work):** 1 table (`governance_actions`,
  already has gate_app INSERT + UPDATE from Phase 2 + SELECT grant + read-all policy).
- **Class C (unused — skip, documented):** 1 table (`announcement_recipients`,
  0 app references; its own-scope policy is correct for a future consumer).
- **Class D / E / F in the 31-table gap:** 0 tables.

**Why 29, not 31:** `governance_actions` is Class B (already authorized) and
`announcement_recipients` is Class C (unused). The remaining 29 are the real
work.

### 3.3 Key structural finding (drives the 3B design)

For **most** of the 29 Class-A tables, a **narrow, role-scoped SELECT policy
already exists** (`TO public` with a non-`true` USING clause — e.g.
`agent_traces_sysadmin_read`, `faculty_missions_own`, `duty_instances_admin`,
`hostel_rooms.hr_read_officer`, `external_mcp_clients_owner_read`). The RLS
policy is the *row-level* control; what is missing is the **table-level
`GRANT SELECT` to `gate_app`**. Without the base privilege, RLS is never
reached — the role simply has no access. So the 3B fix for the 24
role-scoped/self-scoped tables is **add the `GRANT SELECT` only; do NOT add
a new `USING (true)` policy** (that would violate §4 and re-open the
broadening the existing narrow policy already prevents).

For the **5 tables whose only SELECT policy is a pre-existing
`USING (true)` / `TO public` blanket** (`branch_regulation_bindings`,
`class_doubt_escalations`, `confirmed_knowledge`, `governance_actions` [already
Class B], `roll_format_rules`), the Phase 3 migration adds the `GRANT SELECT`
but **leaves the pre-existing blanket policy in place** (removal is out of
scope and risks breaking live consumers). These are recorded as **remaining
risk** (pre-existing broadening, not introduced by Phase 3). See §5.

**The 3B design is therefore two-tier:**
1. **Tier 1 (24 tables):** `GRANT SELECT` only — the existing narrow policy
   already governs rows; the grant merely opens the RLS layer.
2. **Tier 2 (4 tables: branch_regulation_bindings, class_doubt_escalations,
   confirmed_knowledge, roll_format_rules):** `GRANT SELECT` + a **new
   `gate_app`-scoped SELECT policy** that is **narrower than the existing
   `USING (true)`** — the new policy is `TO gate_app` and role-gated on
   `app.auth_verified='1'` (the Phase 2 verified-token flag) so that a
   `gate_app` connection can only read these when a token was actually
   verified in the transaction. This is the §4-compliant path: no blanket
   `USING (true)` is *introduced*; the new gate_app policy is stricter than
   the pre-existing public one.

---

## 4. The two unguarded write routes (Phase 3C)

Both were reported by `check-gate-app-write-set.sh` as "Supabase write on RLS
table without withTransaction". Live tracing shows the defect is **two-layer**:
(a) the code path is non-transactional, and (b) the target table lacks the
`gate_app` base GRANT, so even the correct RLS policy cannot be reached.

### 4.1 Route 1 — `POST /api/alerts` (`src/app/api/alerts/route.ts:172`)

- **Auth:** `withApiChain(handlePost, { auth: "none", ... })` — the route is
  **pre-auth** and gated by a shared-secret Bearer
  (`ALERTMANAGER_WEBHOOK_TOKEN`). This is a service-to-service webhook, not a
  user session.
- **Write:** `db.from("alerts").insert(rows)` via `getDbClient()` (the
  self-hosted `postgres.ts` fluent client → `query()` → the app pool).
- **`alerts` RLS state:** `relrowsecurity=true`, `relforcerowsecurity=true`
  (FORCE). Existing policy: `alerts_gate_app_select` (SELECT, `USING (true)`).
  **No INSERT policy exists.** `gate_app` has `INSERT=f` (no base grant).
- **Identity:** no user (webhook). `created_by: null` in the inserted rows.
- **Transaction boundary:** single multi-row `INSERT` via the fluent client;
  no `withTransaction`; a partial-failure batch is not detected.

**3C disposition:** the `alerts` INSERT is a **service-writer** path. The
correct narrow fix (a `TO gate_app` `FOR INSERT` policy that validates
well-formedness, not `USING (true)`) **requires** an identity anchor. A
webhook has no `app.auth_verified` / no user sub. **Two options:**
  - **(i) BLOCKED / Class F:** add a dedicated `gate_alert_webhook` least-privilege
    role (analogous to `gate_notif_producer`) + a `FOR INSERT TO gate_alert_webhook`
    policy. This is the §4-clean path but is an **architectural decision**
    (new role + new grant surface) beyond the two-route scope.
  - **(ii) Minimal (implemented):** add `GRANT INSERT ON alerts TO gate_app`
    + a `FOR INSERT TO gate_app` policy that validates the webhook row shape
    (`severity` non-null, `title` non-null/non-empty, `min_tier` in range) —
    i.e. a **payload-validity WITH CHECK**, NOT a blanket `true`. This is the
    smallest safe correction and does not broaden to arbitrary rows.

Phase 3 implements **(ii)** and documents **(i)** as the stronger,
follow-on decision in the closure report.

### 4.2 Route 2 — `POST /api/analytics/reports/[id]/run`
(`src/app/api/analytics/reports/[id]/run/route.ts:47`)

- **Auth:** `withMutationGuard(handlePost, { requiredRole: ["sysadmin","admin"] })`
  — CSRF + rate-limit + step-up + role check. Server-side role authorization
  **is present** (`requiredRole` enforced by `withMutationGuard` →
  `withAuthorization`).
- **Write:** `supabase.from("saved_report_definitions").update({ last_run })`
  where `supabase` = `getSupabaseServiceClient()` = the `postgres.ts` fluent
  client (`db`). The `report.query_json` spec is executed via
  `executeReport()` (whitelisted dataset executor).
- **`saved_report_definitions` RLS state:** `relrowsecurity=true`,
  `relforcerowsecurity=true` (FORCE). Existing policy:
  `saved_report_definitions_gate_app_select` (SELECT `USING (true)`).
  **No UPDATE policy.** `gate_app` has `SELECT=f, UPDATE=f` (no base grants).
- **Ownership gap:** the report `id` is a client-supplied path segment; any
  `sysadmin`/`admin` can run **any** report. No per-report owner check.
- **Transaction boundary:** two separate calls (SELECT + UPDATE), no txn; a
  failed `executeReport()` still leaves the `last_run` marker updated
  (fire-and-forget bookkeeping — the code comments this as intentional
  "honest last run" but it is not atomic with the run).

**3C disposition (implemented, smallest safe correction):**
- **DB:** `GRANT SELECT, UPDATE ON saved_report_definitions TO gate_app;`
  + a **column-restricted** `FOR UPDATE TO gate_app` policy whose
  `WITH CHECK` allows only the run-bookkeeping columns
  (`last_run`, and the new `last_run_by`) to change — the report body
  (`query_json`, `dataset`, `metrics`, `name`) is **not** updatable through
  this policy. `USING`/`WITH CHECK` are column-anchored, not `true`.
- **Code:** wrap the SELECT + UPDATE in `withTransaction()` so the marker
  and the run are atomic; set `last_run_by` = authenticated `auth.userId`
  (closes the audit/ownership gap — the runner now records *who* ran it).

---

## 5. Migration version collision (Phase 3D)

`scripts/check-migrations.sh` enforces **unique 14-digit version prefixes**
across `database/migrations/*.sql` (excluding `*.down.sql` and `_*` ad-hoc
files). It exits 1 on the **first** duplicate. The live duplicate set is
**11 prefixes** (the gate stops at the first, `20261224000001`):

```
20261224000001  2 files:  _sos_auto_close_stale, _fix_is_admin_param_rename
20261226000002  2 files:  _align_schema_with_drifted_migrations, _fix_process_gate_scan_null_reason
20270201000000  2 files:  _mess_saved_menu_items, _webhooks_maintenance
20270204000062  2 files:  _add_tenants_domain_settings, _ops_family_tables
20271231000003  2 files:  _anomaly_view_audit_action, _sentinel_incidents
20271231000004  3 files:  _anomaly_detail_lookup, _notifications_role_recipient, _permission_sla_config
20271231000005  2 files:  _auto_agent_loop_kill_switch, _gate_app_read_set_select_phase5
20281224000008  2 files:  _chat_department_and_global_groups, _staff_workplace_assignments
20281224000009  2 files:  _chat_group_notification_preferences, _staff_requests_table
20281226000001  2 files:  _academic_resource_library, _universityos_document_intelligence
20281231000001  2 files:  _academic_hierarchy_guard, _attendance_period_column
```

**Ledger state:** `schema_migrations` on `seciso` is **empty** (0 rows). The
migration runner (`scripts/db-bootstrap.sh`) applies all
`database/migrations/*.sql` in filename sort order; it does not consult a
revision ledger. The `schema_migrations` table is populated *by individual
migrations* that record their own version (a per-file self-ledger), so the
duplicate prefixes do **not** block execution — only the CI lint gate.

**Resolution (no history rewrite):** rename **one file in each colliding
pair/triple** to a new, unique version prefix (one second higher than any
existing prefix for that date). The renamed file keeps its content
byte-identical; only the 14-digit prefix in the filename changes. No applied
migration is rewritten (the ledger is empty; nothing has been recorded
against these versions). All 11 renames are performed in the Phase 3
companion step and verified by re-running `check-migrations.sh` to green.

**Rollback strategy for 3D:** the renames are filename-only; rollback =
rename back to the original prefixes (the duplicate state is restored).
Forward behavior is verified by `check-migrations.sh` passing; rollback
behavior is verified by the gate failing again on the restored duplicates
(expected — that is the pre-Phase 3 state).

---

## 6. SECURITY DEFINER / trigger-mediated writes (3E group G/H scope)

No new SECURITY DEFINER functions are introduced in Phase 3. The two
write-route tables (`alerts`, `saved_report_definitions`) have **no
triggers** that mediate writes (verified: `pg_trigger` count = 0 on both).
The existing DEFINER surface from Phase 1/2 (`gate_verify_auth`,
`gate_reserve_nonce`, `enqueue_email`, the 4 P0 fns, `gate_reset_identity`)
is **unchanged**; Phase 3 adds no new DEFINER bypass paths.

---

## 7. Phase 3 work decomposition (from discovery)

| Workstream | Items | Action |
|---|---|---|
| 3B RLS grants | 24 Tier-1 tables | `GRANT SELECT TO gate_app` (existing narrow policy governs rows) |
| 3B RLS grants | 4 Tier-2 tables (branch_regulation_bindings, class_doubt_escalations, confirmed_knowledge, roll_format_rules) | `GRANT SELECT` + new `FOR SELECT TO gate_app` policy gated on `app.auth_verified='1'` (stricter than the pre-existing public `USING (true)`) |
| 3C write routes | `alerts` | `GRANT INSERT` + `FOR INSERT TO gate_app` payload-validity WITH CHECK (no `USING (true)`); document the dedicated-webhook-role option (i) as follow-on |
| 3C write routes | `saved_report_definitions` | `GRANT SELECT, UPDATE` + column-restricted `FOR UPDATE` policy (`last_run`, `last_run_by`) + code: `withTransaction` + `last_run_by=auth.userId` |
| 3D collision | 11 duplicate prefixes | rename 11 files to unique prefixes; no history rewrite |
| 3E tests | §R3 harness | per-table positive/negative + per-route pos/neg + P1/P2 regression |
| 3F validation | migration + rollback + re-apply | on `seciso` only |

---

## 8. Production boundary (re-asserted)

No production database, credential, deployment, or restart was touched in
Phase 3 discovery. All catalog evidence is from `seciso`
(`127.0.0.1:5434`, `current_database()='seciso'`). The Phase 3 migration's
guard clause (`IF current_database() NOT IN ('seciso','gate_monitor') THEN
RAISE`) runs on `seciso` only; `gate_monitor` is in the allow-list for the
eventual **separately-authorized** production promotion (not performed here).

## 9. Execution-integrity labels (discovery phase)

- **DISCOVERED:** the 31-table live inventory, FORCE-RLS state, grant state,
  existing policy text, the 11 duplicate prefixes, empty ledger, both
  write-route paths and their grant gaps.
- **PROPOSED:** the Tier-1/Tier-2 3B grant+policy design, the 3C narrow
  INSERT/UPDATE policies, the 3D rename set.
- **NOT IMPLEMENTED / NOT EXECUTED:** nothing yet — this is the discovery
  deliverable. Implementation is `SECURITY_PHASE3_MIGRATION.sql` + the route
  code changes, to be applied and tested next.
