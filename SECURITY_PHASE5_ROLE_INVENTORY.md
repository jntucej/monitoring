# SECURITY PHASE 5 — PRIVILEGED-ROLE INVENTORY

## 1. Question under investigation
Before changing `service_role` (or any privileged role), identify **who actually uses it**
across application, workers, webhooks, and operational scripts. This inventory is the
prerequisite for the NOBYPASSRLS decision — no privilege is removed until every consumer
is accounted for.

## 2. `service_role` — live catalog state
| Database | `service_role` present? | BYPASSRLS | Verdict |
|----------|------------------------|-----------|---------|
| production `gate_monitor` (live probe, 2027-01-02) | **No** | n/a | Tracked risk **does not apply** to this instance. |
| isolated `seciso` | No | n/a | Not created there either. |

**Conclusion:** the "biggest remaining target" (`service_role` BYPASSRLS=true) is a
**non-issue for the live `gate_monitor`** — the role does not exist in that catalog.
The risk was inherited from Supabase-hosted topology assumptions and from bootstrap
scripts that *create the role if absent* (below). It is real only on instances where
those scripts ran.

## 3. `service_role` consumers (full enumeration)
| Consumer | How it uses `service_role` | Scope of work | Status |
|----------|---------------------------|---------------|--------|
| **Supabase Postgres bootstrap / migrations** | `service_role` is created by Supabase's `init` migration. Not present in this self-hosted `gate_monitor` instance. | Role creation only. | Inert (role absent). |
| **`scripts/gate-watchdog.sh` (lines ~35–50)** | `DO $$ ... CREATE ROLE service_role; ... GRANT USAGE ON SCHEMA public TO service_role, authenticated, anon, admin`. Creates the role **if absent**, for Supabase compatibility. | DDL: role creation + schema USAGE. | **Runs only in the self-hosted watchdog path** — on instances where Supabase mock roles don't already exist. In production `gate_monitor` the role is already absent and the watchdog's CREATE is what would materialize it. |
| **`scripts/sync-bridge/index.ts`** | `createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {…})` — uses the **service-role JWT** to auth the Supabase REST layer, then writes to `alerts` (INSERT), `movement_logs` (INSERT), `attendance_records` (UPSERT). | 3 write targets, all INSERT/UPSERT. | **The only substantive consumer.** Requires a service-key-authorized write path to 3 tables. It is not wired into `docker-compose.yml` or any cron — it runs ad-hoc / via CI. |
| **`scripts/seed-data.js`, `scripts/seed-gates.js`** | Read `SUPABASE_SERVICE_ROLE_KEY` env for a Supabase client (seed operations). | One-off seed scripts. | **Not part of the continuous data path.** |
| **`src/lib/db.ts`, `src/lib/dbClient.ts`, `src/lib/ops/health.ts`, `src/app/api/**`** | `createClient(...)` calls in some files — these use the **local PostgresQueryBuilder** (NOT the Supabase service key); the Supabase import is a compatibility shim. `src/lib/dbClient.ts` explicitly documents that the "service client" is `db` (raw pg pool as `gate_app`), **not** a Supabase service-key client. | No actual service-key consumer in the app runtime. | Inert. |
| **`.env`** | `SUPABASE_SERVICE_ROLE_KEY=*** present. | Secret storage only; consumed by sync-bridge + seed scripts. | Credential, not a consumer. |
| **Webhooks / API routes** | `POST /api/alerts` (Alertmanager) authenticates with a **shared secret**, not a service role. No route in `src/app/api/**` authorizes via a Supabase service key. | None. | N/A. |

### 3.1 The one real consumer: `sync-bridge`
- **What it does:** pulls biometric/gate-scan events from a device and mirrors them into
  `movement_logs`, `attendance_records`, and `alerts`.
- **What identity it needs:** INSERT/UPSERT on 3 tables (`movement_logs`,
  `attendance_records`, `alerts`), with RLS that admits that specific workload.
- **What it does NOT need:** BYPASSRLS, superuser, or broad schema-wide privileges.
- **Decision path (Phase 5 hardening, no production changes yet):**
  1. Create a **dedicated `gate_webhook` role** (least-privilege): `LOGIN`,
     `GRANT INSERT ON alerts, movement_logs, attendance_records TO gate_webhook`,
     + narrow RLS write policies that mirror what the existing app-role policies do.
  2. Point sync-bridge at `gate_webhook` (env: `DATABASE_URL=postgres://gate_webhook:…`).
  3. Verify sync-bridge's 3 write targets pass with the new role (no behavior change).
  4. **Only then** decide `service_role`: if the role still exists on any instance and
     has no remaining consumers, `ALTER ROLE service_role NOBYPASSRLS` (or DROP if
     fully unused). If no consumers exist in production (the current state), the
     privilege question is moot for `gate_monitor` but remains open for any
     Supabase-hosted environment.

## 4. `gate_app` — current privilege surface (from Phase 3 + prod probe)
- **Production state (live):** `BYPASSRLS=false` (post-`20261231000005`).
  RLS policies are the active enforcement layer. 24 Tier-1 SELECT grants +
  5 Tier-2 verified-read policies + `alerts` INSERT + `saved_report_definitions`
  SELECT/UPDATE all confirmed by `prod-verify-probe.sh` (3b).
- **Application pool:** connects as `gate_app` (per `docker-compose.yml` line 230/391).
  No BYPASSRLS connection remains in the app path.
- **Remaining gap:** 9 unpinned + 42 PUBLIC-executable `SECURITY DEFINER` functions
  (3e/3f in the prod probe) — these are the **next hardening target** after the
  sync-bridge dedup. They are the main `gate_app`-adjacent privilege surface still
  open.

## 5. `postgres` (the DB superuser)
- Production: `BYPASSRLS=true`, `superuser=t`. This is expected and **cannot** be
  changed without breaking the database (superuser + BYPASSRLS is structural for
  maintenance). It is not an application connection — no runtime path connects
  as `postgres` in production (the app pool is `gate_app`).
- **Tracked as:** acceptable residual (maintenance role only, no app exposure).

## 6. `supabase_admin`
- Present in `seciso` (superuser BYPASSRLS=t, created by the isolated env setup).
- **Not present in production** `gate_monitor` (no Supabase admin role created).
- No consumer in application code. N/A for production.

## 7. Inventory verdict
| Role | Present in prod? | Consumers | BYPASSRLS | Risk level | Action |
|------|-----------------|-----------|-----------|------------|--------|
| `service_role` | **No** | sync-bridge (latent) + gate-watchdog (role-creation) | n/a | **Low (absent)** | Deduplicate sync-bridge → `gate_webhook`; keep watchdog's role-creation as inert (or remove it if no Supabase topology on this host). |
| `gate_app` | Yes | application pool | **No (correct)** | Medium (DEFERRED: 42 PUBLIC-ex + 9 unpinned DEFINER) | Harden DEFINER surface (next hardening pass). |
| `postgres` | Yes | maintenance / bootstrap | Yes (structural) | Low (no app exposure) | No change. |
| `gate_webhook` | **Not yet** | (planned sync-bridge) | — | — | Create in Phase 5 hardening. |

## 8. What this inventory does NOT change
- No production DDL, GRANT/REVOKE, or role change is made in this document.
- `sync-bridge` continues to work via `SUPABASE_SERVICE_ROLE_KEY` until the
  `gate_webhook` migration is applied.
- `service_role` is **not** dropped or altered in production — it doesn't exist there.

## 9. Open items for Phase 5 implementation
1. **`gate_webhook` role + narrow write policies** (movement_logs, attendance_records,
   alerts) — design + seciso test, then prod migration. ✅ **DONE** (see §10).
2. **DEFINER hardening**: pin search_path on the 7 unpinned fns; revoke PUBLIC EXECUTE
   on the 38 publicly-executable fns. ✅ **DONE** (see §10).
3. **Grandfathered blanket read/write policy retirement** (the `TO {public} USING (true)`
   policies on the 5 Tier-2 tables that OR'd with the Phase 3 verified-read layer and
   kept Claim 3 at WARN). ✅ **DONE** (see §10).
4. **`gate-watchdog.sh` cleanup**: the Supabase mock-role creation is inert on this
   host; document it or gate it behind a `SUPABASE_TOPOLOGY=true` flag so it does not
   accidentally materialize `service_role` BYPASSRLS on a future instance. (Open.)

## 10. Phase 5 implementation status (executed)
All three implemented items are applied to **both seciso and production**, verified live:

| Item | Migration | seciso | prod | Evidence |
|------|-----------|--------|------|----------|
| `gate_webhook` least-priv role | `SECURITY_PHASE5_GATE_WEBHOOK.sql` (+rollback) | applied + 3F cycle | applied | role NOBYPASSRLS; INSERT/UPDATE on 3 tables; DEFINER `gate_ingest_movement_log` fn (operator_id + direction payload checks); no user-data SELECT. Negative probes: NULL-operator / bad-direction refused; valid ingest admitted. |
| DEFINER hardening | `SECURITY_PHASE5_MIGRATION.sql` (+rollback) | applied + 3F cycle | applied | prod unpinned 7→0; PUBLIC-exec 38→6 (residual: pgaudit ×2 by-design + 4 read helpers tracked). P0 forged-GUC still refused; gate_app keeps P0 EXECUTE. |
| Blanket policy retirement | `SECURITY_PHASE5_BLANKET_RETIREMENT.sql` (+rollback) | applied + 3F cycle | applied | prod `TO public USING(true)` on the 4 Tier-2 tables: 5→0; verified-read policies intact (5). Claim 3 now **PASS** (0 rows without `auth_verified`, fail-closed). |

Continuous enforcement: `scripts/check-security-posture.sh` baseline regenerated against
production post-retirement; posture gate **rc=0**. `.github/workflows/security.yml`
`security-posture` job runs the gate on PR/push/nightly. `scripts/prod-verify-probe.sh`
all three claims **PASS** against live `gate_monitor` (output: `SECURITY_PHASE4_PRODUCTION_PROBE.txt`).

Remaining tracked items (not closed, by design):
- `service_role` — absent in prod; consumer inventory done; `gate_webhook` is the
  replacement path. Removal decision pending the sync-bridge code re-point.
- 4 read-helper DEFINER fns (`get_guardian_wards`, `get_supervised_locations`,
  `get_user_department`, `get_warden_hostel`) still PUBLIC-executable — Phase 6 triage.
- `class_doubt_write_all` (`TO public USING true`) deliberately not retired — write-path
  change requires its own decision.
