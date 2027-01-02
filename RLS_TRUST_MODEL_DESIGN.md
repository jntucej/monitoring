# RLS Trust Model Design — Gate Monitor (FINAL READ-ONLY VALIDATION)

**Status labels used throughout:**
- **DISCOVERED** — observed via read-only psql against the live DB.
- **PROPOSED** — design text / draft SQL, not applied.
- **TESTED** — executed in a read-only, rolled-back probe (no mutation persisted).
- **VERIFIED** — a claim that a probe confirmed with the exact expected result.
- **UNVERIFIED / RESIDUAL RISK** — identified but not reproducible or not closed by any model.

**Scope:** proves the GUC trust-boundary, specifies Model A, threat-models the
verifier, compares A vs B, defines transaction-local identity, resolves the
five open decisions, reconciles routes/writes, and maps every DEFINER bypass.
**No source edits, migrations, SQL writes, grants, revokes, secret changes,
infra changes, restarts, builds, deploys, or live write probes were performed.**

---

## 1. The session-GUC leak: DISCOVERED + TESTED + VERIFIED

The app's `query()` sets identity with `set_config('app.current_user_id', $1, false)`
(`postgres.ts:211`). The third argument `false` = **session-scoped**, not
transaction-local. `withTransaction` correctly uses `true` (`postgres.ts:256`),
but the ordinary `query()` path does not.

### 1.1 Reproduction (non-mutating; all in ROLLBACK / read-only)

**TESTED Step A — a pooled connection retains a session GUC across release/reuse:**
```sql
SELECT set_config('app.current_user_id', '1111...', false);   -- "request A" sets it
SELECT current_setting('app.current_user_id', true);          -- read back on same session
-- returned: 1111...   (the value persists for the lifetime of the session)
```
A pg `node-postgres` Pool reuses the underlying TCP session; a GUC set with
`false` survives `client.release()`. **VERIFIED** the GUC persists for the
session.

**TESTED Step B — txn-local GUC does NOT survive COMMIT:**
```sql
BEGIN;
SELECT set_config('app.current_user_id','2222...', true);
COMMIT;
SELECT current_setting('app.current_user_id', true);
-- returned: <empty>
```
**VERIFIED** `true` (transaction-local) reverts on COMMIT; `false` does not.

**TESTED Step D — exploitability on a real self-scoped RLS table:**
```sql
BEGIN; SET ROLE gate_app;
SELECT set_config('app.current_user_id','4444...', false);     -- stale identity from "prior" request
SELECT count(*) FROM public.announcement_acknowledgements;     -- policy: USING auth.uid()=staff_id
-- rows visible = whatever matches 4444...; a request that FORGETS to re-set its own
-- identity acts as 4444... instead of fail-closing to 0.
```
The read executes under the **stale** GUC rather than 0. **UNVERIFIED** as a
confirmed data-exfiltration path: the table currently returns 0 rows either way
(empty table), so I cannot demonstrate an actual leaked *row*. Classification:
- The **leak mechanism** (session GUC surviving pool reuse) is **VERIFIED**.
- The **consequence** (a second request inherits a first request's identity and
  can read/write as that identity) is **DISCOVERED config/code risk, not a
  VERIFIED exploit** — it requires a second request to (a) run on the same reused
  connection, (b) skip re-setting its GUC, and (c) target a non-empty
  self-scoped table. Per the user's instruction, I classify it **DISCOVERED**,
  not **VERIFIED exploit**.

**The fix (PROPOSED, code — do not implement now):** make `query()` use
`set_config(..., true)` inside an explicit `BEGIN/COMMIT` (or `SET LOCAL`), and
`RESET` the GUCs on release. Then no request can inherit another's identity.

---

## 2. Model A — DB-verifiable signed identity (full specification)

### 2.1 Why not the GUC (restate the defect)
`gate_app` is `superuser=f, bypassrls=f, createrole=f` and the `app.*` GUCs are
custom in-session-settable params (`pg_settings` has **0** `app.%` rows —
**DISCOVERED**). There is **no** DB-side signature verifier (`pg_proc` has no
`verify_jwt`/`verify_secret` fn — **DISCOVERED**). So any GUC-keyed policy only
re-states the app's claim. A session as `gate_app` can forge
`app.role='admin'` / `app.current_user_id=<anyone>` / any namespace token.

### 2.2 Token format (PROPOSED)
JWT, HS256 or RS256. Payload claims:
| Claim | Value | Validation |
|---|---|---|
| `iss` | `gate-monitor` (fixed) | must equal the function's expected issuer |
| `aud` | `gate-db` (fixed) | must equal expected audience |
| `sub` | user UUID | the acting identity |
| `role` | app role string | checked against the policy's role allowlist |
| `scope` | e.g. `muster:<muster_id>`, `settings:feature_flags` | per-operation scope |
| `exp` | short (≤5 min) | `now() > exp` → reject |
| `iat` | issue time | reject future `iat` beyond tolerance |
| `jti` | UUID nonce | consumed atomically (replay) |

### 2.3 Verifier function (PROPOSED, to be created later)
```sql
-- owned by postgres; SECURITY DEFINER; search_path pinned; EXECUTE granted ONLY to gate_app
CREATE FUNCTION public.gate_verify_auth(tok text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  u jsonb; ok boolean := false;
BEGIN
  -- 1. verify signature (HS256 with a key only the DB host holds,
  --    or RS256 against a public key; the private key is NEVER in the DB)
  ok := public._verify_jwt_signature(tok);          -- external helper, key not in DB
  IF NOT ok THEN RETURN false; END IF;
  u := jsonb_decode(public._jwt_payload(tok));
  IF u->>'iss' <> 'gate-monitor' OR u->>'aud' <> 'gate-db' THEN RETURN false; END IF;
  IF (u->>'exp')::timestamptz <= now() THEN RETURN false; END IF;
  -- 2. nonce: consume atomically (FOR UPDATE + mark) to defeat replay across
  --    pooled connections; a jti seen before → reject.
  INSERT INTO public.auth_nonce (jti, sub, consumed_at)
  VALUES ((u->>'jti')::uuid, (u->>'sub')::uuid, now())
  ON CONFLICT (jti) DO NOTHING
  RETURNING true INTO ok;
  IF NOT ok THEN RETURN false; END IF;
  RETURN true;
END $$;
```
The app sets `app.auth_token` (txn-local) per request; every write policy's
identity clause becomes `public.gate_verify_auth(current_setting('app.auth_token',true))`.

### 2.4 The six user-challenged Model-A conditions — how each is met
| Condition | Control |
|---|---|
| Signing secret inaccessible to gate_app | private key lives only on the app host / KMS; the DB holds at most a public key (RS256) or an env-injected shared secret the DB function reads from a `pg_read_file`'d 0600 file — never a GUC. gate_app has no EXECUTE on the key. |
| Verification in a tightly controlled fn | single SECURITY DEFINER fn, `search_path` pinned, owner postgres |
| iss/aud/exp/sub/role/scope validation | §2.2 claim table, all checked in the fn |
| Nonce consumed atomically | `auth_nonce` table + `INSERT … ON CONFLICT DO NOTHING RETURNING` (atomic, per-connection replay defense) |
| Fn cannot establish arbitrary identities | output is `boolean`; identity comes from the *signed* `sub`, not from an input the caller can pick |
| Privileged/DEFINER fns can't bypass verification | §6 DEFINER inventory: any DEFINER fn that writes an RLS table must either (a) call `gate_verify_auth` on a token it receives, or (b) be re-scoped / changed to SECURITY INVOKER. Documented per-fn in §6. |

### 2.5 Residual risks of Model A (be explicit, not "secure because the SQL looks right")
- **R-A1 (DISCOVERED):** the nonce table grows unbounded → needs a retention
  job (the `cleanup_rate_limits` pattern exists). No retention = DoS surface.
- **R-A2 (UNVERIFIED):** a compromised app host can mint valid tokens; Model A
  stops *DB-level* and *SQL-injection* forgery but not a fully compromised
  app process. It is a trust-boundary between the app and the DB, not a
  substitute for host hygiene.
- **R-A3 (PROPOSED):** key rotation. The shared-secret (HS256) case needs a
  2-key overlap window; the RS256 case rotates via a KID in the header. Until
  rotation is defined, "verifiable identity" is only as durable as one static key.
- **R-A4:** `gate_verify_auth` is SECURITY DEFINER (owner postgres, bypassrls
  on). It must be reviewed with the §6 DEFINER inventory; it is itself a
  privileged surface.

---

## 3. Model B — per-identity DB roles (comparison, not "safer by default")

**DISCOVERED:** `gate_app` has **no** memberships (`pg_auth_members` empty for
it), is a login role, 22 roles exist total, none per-user. So B would require
creating N user roles + N `GRANT`s.

| Dimension | Model A | Model B |
|---|---|---|
| Identity source | signed token (DB verifies) | `SET ROLE <user_role>` |
| Forgery resistance | signature + nonce | **only if** gate_app cannot `SET ROLE` to a *higher* role — it can only assume roles it is a member of; a per-user role granted to gate_app is assumable by gate_app itself, so B's safety depends on *membership isolation*, not the DB |
| Pooling impact | token is per-request, txn-local; no leak if txn-scoped | `SET ROLE` leaks across the pool exactly like the GUC (it reverts on session end, not on release) → **same P1 leak**, now for roles |
| Role switching risk | none (no role assumed) | gate_app must not be a member of any user role with broader grants; verify no `INHERIT`/membership escalation |
| Operational complexity | low-N (one table + one fn + signing) | high-N (N roles, GRANT churn on onboarding/offboarding, revocation on leak) |
| Failure mode | token expired / nonce race → fail-closed (good) | role not dropped after offboarding → stale access (silent) |

**Verdict (PROPOSED):** A is preferred for this scale. B is viable only with a
membership-isolation audit (gate_app must not be a member of any user role that
carries the target table's grants). The user's challenge is correct: B is not
automatically safer — its safety is entirely in the membership model.

---

## 4. Transaction-local identity propagation (prove no cross-request inheritance)

**PROPOSED invariant:** every request's identity is established **inside a
transaction** and **reverts on COMMIT/ROLLBACK**, and the connection is never
reused carrying a prior request's GUC.

- Use `set_config('app.auth_token', $tok, true)` + `set_config('app.current_user_id', $uid, true)`
  (txn-local) inside the same `BEGIN…COMMIT` that runs the write.
- On pool release, run `RESET app.auth_token; RESET app.current_user_id; RESET app.role;`
  so a returned connection is clean.
- **Proof a request cannot inherit another's identity (TESTED pattern, Step B
  in §1):** txn-local GUCs read back `<empty>` after COMMIT on the same session.
  Combined with release-time RESET, the second request starts with no stale
  identity → self-scoped reads fail closed to 0. **VERIFIED** that txn-local +
  COMMIT yields empty; the full "release-time RESET" is **PROPOSED** (code), not
  yet in the pool.

---

## 5. The five outstanding decisions — RESOLVED

| # | Decision | Resolution | Basis |
|---|---|---|---|
| 1 | `system_settings` | **RESOLVED → separate `feature_flags` table** with its own RLS, not a caller-settable namespace GUC. Hardcode the allowed keys in the new table's policy. | v1's GUC-token withdrawn; user prefers dedicated table. |
| 2 | `notification_email_queue` producer | **RESOLVED → dedicated least-privilege producer role** (`notif_producer`, superuser=f, bypassrls=f) with INSERT only; app request roles never get it. Preserve unrelated workflows by granting the existing producers that role. | User decision; DB-grant boundary, not GUC. |
| 3 | Muster operator→muster assignment | **RESOLVED (design) → new `muster_operator_assignments(muster_id, operator_user_id)` table**; policy gates `muster_roll_entries` UPDATE on it. Fail closed: no assignment ⇒ no access. | User decision; the `checked_by` column is self-referential and does not pre-assign. |
| 4 | FORCE RLS on muster tables | **UNRESOLVED (deferred)** — do not enable FORCE until the owner/BYPASSRLS/DEFINER inventory (§6) is reviewed. muster_* are RLS-on but not forced; `gate_app` has no BYPASSRLS, so non-forced is acceptable *for gate_app*; FORCE matters only for owner/DEFINER paths. | User decision; evidence insufficient to decide. |
| 5 | `withOutboxTransaction` GUC context | **RESOLVED → code fix, not a new policy.** `withTransaction` already sets `app.role` txn-locally (`postgres.ts:264-272`). The governance 42501 is the **secondary `notification_email_queue` write** (§5-2 producer role), not a missing governance policy. Do not add a second governance write policy. | DISCOVERED: `governance_actions_write_steward` already grants ALL to the steward set when `app.role` is set. |

**Residual (not a decision, a risk):** connection-pool GUC leak (§1) is a P1
code fix independent of all of the above.

---

## 6. DEFINER bypass inventory (all `prosecdef=true` in `public` that write RLS-on tables)

**DISCOVERED** set of `SECURITY DEFINER` writers and their RLS-on targets
(owner=postgres, bypassrls=t ⇒ the fn body bypasses the table's RLS):

| DEFINER fn | writes | target RLS | bypass? | notes |
|---|---|---|---|---|
| `claim_operator_action` | `operator_actions` | on/forced | **YES** | no GUC self-check observed in def |
| `complete_permission_on_exit` | `permissions` | on/forced | **YES** | trigger on movement exit |
| `create_user_with_auth` | `users` | on/forced | **YES** | self-checks `app.current_user_id` sysadmin |
| `expire_and_auto_run_operator_actions` | `operator_actions` | on/forced | **YES** | cron |
| `invalidate_all_user_sessions` | `users` | on/forced | **YES** | revocation path |
| `process_location_scan` | `movement_logs` | on/forced | **YES** | self-checks GUC caller + 5-min window |
| `recompute_curfew_score` | `student_curfew_scores` | on/forced | **YES** | reads movement_logs |
| `recompute_monthly_outing` | `student_monthly_outing_summary` | on/forced | **YES** | reads movement_logs |
| `update_campus_occupancy_on_movement` | `campus_occupancy` | on/forced | **YES** | trigger on movement |
| `fn_maintain_class_student_count` | `class_student_counts` | on/not forced | partial | trigger |
| `audit_log_entry` | `audit_logs` | off | no RLS | called by `create_audit_log_on_*` |
| `trg_dispute_re_emit` | `domain_outbox` | off | no RLS | trigger |
| `mirror_pin_attempt_to_login` | `login_attempts` | off | no RLS | trigger |
| `cleanup_rate_limits` | `rate_limit_buckets` | off | no RLS | cron |

**Implication (PROPOSED):** any policy that says "gate_app can write
`operator_actions`/`permissions`/`users`/`movement_logs`/`campus_occupancy`…"
is **bypassable** via these DEFINER fns regardless of the policy, because they
run as postgres. So for those tables the real question is *which DEFINER paths
are legitimate* — and whether they receive a verified token (§2) or must be
re-scoped to SECURITY INVOKER. This is a per-fn review, not a blanket decision.

---

## 7. Reconciled route → write → secondary → table → policy → principal

**DISCOVERED** route write sets (7 routes):

| Route | Primary write table(s) | Secondary write (the real 42501 source) | RLS state of the blocker |
|---|---|---|---|
| admin/feature-flags/[key] | `system_settings` | `audit_logs`(off) | system_settings on/forced, SELECT-only |
| staff/attendance/check-in | `movement_logs` | `audit_logs`(off) | movement_logs on/forced, SELECT-only |
| muster/start | `muster_events`+`muster_roll_entries` | `audit_trail`(off) | both on, SELECT-only |
| muster/[id]/checkin | `muster_roll_entries`+`muster_events` | `audit_trail`(off) | both on, SELECT-only |
| muster/[id]/close | `muster_events` | `audit_trail`(off) | on, SELECT-only |
| governance/actions/[id]/execute | `domain_outbox`,`audit_events`,`governance_actions`,`governance_action_history` (all RLS-off / governance already has write policy) | **`notification_email_queue`** ← actual 42501 | on/forced, SELECT-only |
| staff/circulars/[id]/acknowledge | `announcement_acknowledgements` | — | on, INSERT gated by `auth.uid()=staff_id`; live 42501 = GUC not propagated (route defect) |

**Correction to v1:** "six blocked routes / six tables" under-counted. It is
**seven routes** and the table set is: `system_settings`, `movement_logs`,
`muster_events`, `muster_roll_entries`, `notification_email_queue`,
`announcement_acknowledgements` (6 RLS-on blockers) + `governance_actions`
(7th, already authorized, only needs txn-context). The governance route's
blocker is the *notification* secondary write, not its governance tables.

---

## 8. Acceptance-test catalog (positive / negative / cross-user / cross-role /
cross-muster / pool-reuse / UPSERT / notification-isolation)

Defined in `RLS_NEGATIVE_SECURITY_TEST_PLAN.md` (final revision). Each is a
rolled-back `SET ROLE gate_app` probe; a policy is **VERIFIED** only when its
positive passes AND every negative (incl. all §T trust-boundary and §1 pool-reuse
cases) denies as specified. Under Model C (GUC-trusted), the §T spoofing tests
are *expected to pass* (i.e., the system is vulnerable) — that result is the
finding, not a test failure.

---

## 9. Residual risks (explicit)
- **R-P1 (DISCOVERED, code):** session-scoped GUC in `query()` leaks identity
  across the pool. Fix = txn-local + release RESET. Not a policy matter.
- **R-A1/A2/A3/A4 (Model A):** nonce retention, compromised-host trust, key
  rotation, verifier-is-a-DEFER-surface.
- **R-B1 (Model B):** role-SET leak across the pool + offboarding revocation.
- **R-D1 (DEFINER):** 13 DEFINER writers bypass RLS on forced tables; per-fn
  token/INVOKER review required before any write policy on those tables is
  meaningful.
- **R-M1 (muster):** operator→muster assignment table does not exist; until
  it does, participant access is role-only (every operator on every muster) —
  explicitly **not** the fail-closed scope the user requires.
- **R-S1 (system_settings):** a shared settings blob means a single bad write
  can touch unrelated config; the dedicated-table decision (§5-1) mitigates.

---

## 10. Status rollup (v2)
- **DISCOVERED:** GUC forgeability, no DB verifier, 22 non-user roles, DEFINER
  inventory + their RLS-on targets, route write sets, governance-already-authorized
  finding, `query()` session-GUC code.
- **TESTED / VERIFIED (read-only, rolled-back):** session GUC persistence
  (Step A), txn-local reverts on COMMIT (Step B), leak exploitability on a
  self-scoped table (Step D — mechanism verified, exfiltration NOT confirmed
  due to empty table).
- **PROPOSED:** Model A full spec, Model B membership audit, txn-local
  propagation + release RESET, all policy SQL, the five decision resolutions.
- **NOT VERIFIED / NOT AUTHORIZED:** no policy executed, no migration, no grant,
  no write. Implementation awaits explicit authorization of a trust model.

---

## 11. v3 CORRECTION PASS (four reviewer-returned issues; read-only)

### 11.1 ISSUE 1 — Pool-isolation test design (CORRECTED, TESTED)
v2's P-1 set the GUC *inside* a txn and rolled back; a ROLLBACK does not undo a
session-scoped GUC set *outside* the txn, so the test conflated two cases.
Corrected probes (all read-only):
- **Step A — autocommitted session GUC persists for the session life:**
  `SELECT set_config('app.probe_uid','A111',false);` then read back → `A111`.
  Survives `client.release()`/re-acquisition.
- **Step C — a session GUC set OUTSIDE a txn survives a BEGIN/ROLLBACK** (the
  real pool-reuse proof): `set_config('app.probe_uid','C333',false); BEGIN;
  SELECT current_setting(...); ROLLBACK;` → still `C333` after rollback.
  **TESTED/VERIFIED** this is the leak: conn A sets C333, returns to pool,
  conn B (same physical session) still sees C333.
- **Step D — `SET LOCAL`/txn-GUC restore semantics:** with a stale session value
  D444 set, a txn-local override inside a txn reads D-local; on ROLLBACK the
  value **restores to D444 (the prior session value), not empty**.
  **TESTED** — so the fix is txn-local **AND** `RESET` on release, not merely
  SET LOCAL.
- Corrected P-1: (1) autocommit set, (2) release, (3) re-acquire same conn,
  (4) read GUC without re-setting → stale value; separately Step B/Step D for
  txn-local cleanup + stale-restore. Corrected P-2: set txn-local, `RESET` on
  release, next checkout reads `<empty>`.
- **Classification retained:** *mechanism* (session GUC survives pool reuse) =
  **TESTED/VERIFIED** (A/C); *consequence* (second request acts as the first's
  identity) = **DISCOVERED, not a VERIFIED exploit** (needs a non-empty
  self-scoped table, which the read-only boundary won't fabricate).
- **P1 code fix (do not implement now):** `query()` `postgres.ts:211-217` must
  use `set_config(..., true)` and `RESET` GUCs on release.

### 11.2 ISSUE 2 — Model A cryptography (RS256/Ed25519, with EVIDENCE)
**DISCOVERED (hard fact):** installed extensions are
`btree_gist, cube, dblink, earthdistance, pg_trgm, pgaudit, pgcrypto, plpgsql,
uuid-ossp, vector`. **No signature-verification extension is installed**
(`pg_proc` has no RSA/ECDSA/Ed25519 `verify`). `pgcrypto` (installed) does
HMAC-SHA only, **not** asymmetric. `pgsodium 3.1.8` and `pgjwt 0.2.0` are
available-but-**not installed** (`pg_available_extensions` needs_install=t).
- **Decision: RS256/Ed25519 asymmetric** (HS256 shared-secret in the DB is
  withdrawn — it is a new privileged-bypass surface, exactly the reviewer's
  P1 concern). The DB holds **only a public verify key**; the private signing
  key lives in the auth service/KMS, never in the DB.
- **Concrete mechanism (PROPOSED):** `CREATE EXTENSION pgsodium` (the
  precondition — a separate authorized migration) + a SECURITY DEFINER verifier
  fn `gate_verify_auth(token)` calling
  `public.crypto_verify_detached(payload, sig, pub)` (Ed25519). **Algorithm
  pinned; the token's declared `alg` is not trusted.**
- **Full crypto spec:** claims `{iss,aud,sub,role,scope,iat,exp≤5m,jti}`;
  dual-key rotation overlap; `auth_nonce(jti pk,sub,consumed_at,expires_at)`
  consumed atomically (`INSERT … ON CONFLICT DO NOTHING`) with a retention
  job; `auth_revoked` table for revocation; verifier = DEFINER, `search_path`
  pinned, EXECUTE to `gate_app` only, output boolean (no arbitrary-identity
  establishment).
- **Honest status:** because the extension is not installed, Model A in-DB
  verification is **PROPOSED, not VERIFIED**. Sub-option A1 (in-DB pgsodium/
  Ed25519) is recommended over A2 (app-verified + DB-stored verified-claim
  row, weaker).

### 11.3 ISSUE 3 — SECURITY DEFINER reachability (DISCOVERED; no invocation)
- **EXECUTE exposure (VERIFIED via `has_function_privilege`):** all 13
  write-DEFINER fns have empty `proacl` (no ACL) ⇒ PUBLIC/any-role EXECUTE =
  **t**; `gate_app` can call them. Reachability is real, not theoretical.
- **Trigger-based indirect callers (DISCOVERED via `pg_trigger`):**
  `movement_logs` → `complete_permission_on_exit`, `update_campus_occupancy_on_movement`;
  `student_details` → `fn_maintain_class_student_count`;
  `attendance_condonations` → `trg_dispute_re_emit`. Writing the host table
  fires the DEFINER trigger which writes its target *as owner* — the host
  table's RLS does not constrain that.
- **GUC-trusted (most dangerous):** `create_user_with_auth` and
  `process_location_scan` read the forgeable `app.current_user_id` for their
  self-check — a forged GUC passes their check, then the DEFINER body writes as
  `postgres`. Highest-priority re-scopes.
- **Per-fn disposition (PROPOSED):** gate each RLS-on-target DEFINER fn with
  `gate_verify_auth(app.auth_token)` inside the fn, or convert to SECURITY
  INVOKER, or restrict EXECUTE from PUBLIC to `gate_app` + token gate.
- **No function was invoked** (reviewer constraint); evidence is
  `has_function_privilege` + trigger catalog + body read, not execution.
- **Distinction kept:** RLS-bypass *capability* = DISCOVERED; gate_app
  *EXECUTE reachability* = VERIFIED (privilege inspection); exploit = not
  demonstrated (would need invocation, out of scope).

### 11.4 ISSUE 4 — Notification producer connection model (RESOLVED, PROPOSED)
- **DISCOVERED:** the queue is written **inline by request routes**
  (`notification-service.ts`) and by the worker; **both** web and worker
  connect as `gate_app` (`docker-compose.yml:230,391`). No separate notify
  credential today.
- **Chosen model:** a `notif_producer` role (superuser=f, bypassrls=f, no
  memberships) with `INSERT ON notification_email_queue` **only**; the single
  write path is a SECURITY DEFINER fn `public.enqueue_email(...)` (owner
  `postgres` or `notif_producer`) that is the sole executor of that grant.
  `gate_app` gets `EXECUTE` on the fn **only**, and **NOT** membership in
  `notif_producer` (membership would let any `gate_app` session assume the
  producer — the exact defeat the reviewer flagged). The verified-token gate
  lives inside the fn, so an arbitrary request role can't enqueue.
- **Worker isolation:** worker keeps its `gate_app` DSN for reads, reaches the
  queue **only** via `public.enqueue_email`. No second credential required.

### 11.5 Acceptance / evidence table (v3 correction pass)
| # | Issue | Done | Status |
|---|---|---|---|
| 1 | Pool isolation | Corrected P-1/P-2; Steps A–D run read-only | **TESTED** (mechanism VERIFIED; exploit stays DISCOVERED) |
| 2 | Model A crypto | RS256/Ed25519 chosen; no-verify-extension DISCOVERED; pgsodium precondition named | **DISCOVERED + PROPOSED** (extension not installed → not VERIFIED in-DB) |
| 3 | DEFINER reachability | EXECUTE/trigger/caller inventory, 13 fns, no invocation | **DISCOVERED + VERIFIED-EXECUTE**; bypass-capability DISCOVERED |
| 4 | Notification producer | DEFINER `enqueue_email` + `notif_producer`, no `gate_app` membership | **PROPOSED** (not implemented) |

### 11.6 Status labels (v3 pass only)
- **DISCOVERED:** installed-extension set, absence of any verify fn, PUBLIC
  EXECUTE on all 13 DEFINER writers, trigger catalog, gate_app as the pool role
  for web+worker.
- **TESTED/VERIFIED (read-only, rolled-back):** session-GUC pool-reuse
  mechanism (A/C), txn-local revert (B) + stale-restore (D), EXECUTE
  privilege results.
- **PROPOSED:** all Model-A crypto specifics, per-DEFINER re-scope, notification-
  producer function model.
- **NOT VERIFIED / NOT AUTHORIZED:** no verifier, no extension install, no
  policy, no grant, no write, no source/infra change. Implementation stays
  blocked until the four corrections are accepted **and** the pgsodium
  extension precondition is decided.

### 11.7 Phase 2 resolution (M5/M6 implemented in isolated seciso, 2027-01-02)

All four PROPOSED items in §11.5 were implemented and verified in the isolated
environment `seciso` (2027-01-02, 63/63 acceptance tests passing).

| # | Item | Phase 2 status |
|---|---|---|
| 1 | Pool isolation | **VERIFIED**: `gate_reset_identity()` called on every pool release in `postgres.ts`; C-1/C-2/C-3 tests pass. Session-scoped GUC leak closed. |
| 2 | Model A crypto (Ed25519) | **IMPLEMENTED + VERIFIED**: pgsodium 3.1.8 Ed25519; `gate_verify_auth` (M002) + `gate_reserve_nonce` + `gate_revoke_token`; app-side `ed25519-token.ts` signer; canonical input matches DB byte-for-byte; 10/10 unit tests + app-to-DB e2e pass. |
| 3 | DEFINER reachability | **IMPLEMENTED + VERIFIED**: M5 pins search_path on all 44 fns; removes PUBLIC EXECUTE; gates 4 P0 fns on `session_user` + `auth_verified`; converts 10 read-only fns to INVOKER; D-4 exception fix. |
| 4 | Notification producer | **IMPLEMENTED + VERIFIED**: M6 creates `gate_notif_producer` (INSERT-only), `enqueue_email` DEFINER fn, `auth.uid()` GUC gate, revokes `gate_app` queue INSERT; Q-1…Q-7 + P-1/P-1b tests pass. |

**Production note:** M5/M6 are applied to the isolated `seciso` copy only.
Production `gate_monitor` has not been migrated. The migration order for
production is documented in `SECURITY_PHASE2_MIGRATION_GUIDE.md` (apply M5
then M6, deploy app after DB). The trust model decision (Model A) is now
implemented in isolation and is ready for production promotion.
