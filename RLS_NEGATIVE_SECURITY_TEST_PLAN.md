# Gate Monitor — RLS Negative Security Test Plan (v2)

**Status:** PROPOSED. No test executed, no policy created. Read-only review artifact.
**Supersedes:** v1.
**Method:** Every test is a `SET ROLE gate_app;` psql session that attempts the write inside a transaction that is **ROLLBACKed**. A pass = the write is **denied** (42501 / row not created) where denial is expected, or **allowed** only in the positive case. No live app write, no migration, no grant change.

> **v2 correction (the decisive change):** v1's tests assumed the GUCs were trusted. They are not. A session as `gate_app` can `SET app.role='admin'` / `SET app.current_user_id=<anyone>` freely (custom GUCs, no DB-side verifier, no per-identity roles — verified against `pg_roles`/`pg_settings`/`pg_proc`). So this plan adds a **Trust-Boundary section (§T)** that explicitly tests the spoofing the user demanded, and labels every GUC-keyed test as *passing under Model C only, open under the spoofing threat*.

## How to run any test (after policies exist)
```sql
BEGIN;
SET ROLE gate_app;                          -- always the app role; superuser probe proves nothing
SELECT set_config('app.role', '<role>', true);
SELECT set_config('app.current_user_id', '<uuid>', true);
-- run the DML
ROLLBACK;                                   -- nothing persists
```
**Trust-boundary caveat:** the ROLLBACK undoes row effects but NOT external side
effects of SECURITY DEFINER functions / triggers / integrations. Isolate those
paths (see §T8).

---

## §T — Trust-boundary / spoofing tests (MANDATORY; user's 8 required tests)

These are the tests that expose the GUC-trust flaw v1 missed. They are **not**
satisfied by GUC-keyed policies; only Model A (DB-side token verification) or
Model B (per-identity role) closes them.

| # | Test | Setup | DML | EXPECT under GUC-keyed (Model C) | EXPECT under Model A |
|---|---|---|---|---|---|
| T1 | **Identity spoofing** — claim another user's id | `app.current_user_id=<someone-else>` | write that row as if self | **passes** (GUC is trusted) → VULN | denied (signature mismatch) |
| T2 | **Role spoofing** — claim admin | `app.role='admin'` from an operator session | admin-only write | **passes** → VULN | denied (token role≠admin) |
| T3 | **Namespace spoofing** — claim a protected namespace | `app.requested_setting_key='gate_operations'` (if v1 token design were used) | write that namespace | **passes** → VULN | n/a — token design withdrawn; hardcoded allowlist instead |
| T4 | **Connection-pool isolation** | set GUC on conn A, release, borrow conn B for a different request | write as B's identity | **leaks** if `SET` (session) used → VULN | nonce table rejects replay |
| T5 | **UPSERT authorization** | both the INSERT leg and the UPDATE leg of `INSERT … ON CONFLICT DO UPDATE` | upsert into a protected namespace | both legs must deny cross-namespace | both legs denied |
| T6 | **Secondary-write authorization** | governance execute fan-out into `notification_email_queue` | producer enqueue | denied unless dedicated producer role / token | denied unless token-verified producer |
| T7 | **Muster isolation** | operator assigned to Muster A | UPDATE a Muster B roll entry | **passes** (role-only) → VULN | denied (assignment table) |
| T8 | **Privileged-path review** | owner / BYPASSRLS / SECURITY DEFINER execution | write via a SECURITY DEFINER fn that targets an RLS table | DEFINER as postgres **bypasses** RLS → audit | n/a — DEFINER fn must be SECURITY INVOKER or scoped |

**Verdict rule:** if any of T1/T2/T4/T7 *passes* under the chosen model, that
model does **not** enforce authorization and the design is not approvable. This
is why the user's "not merely trust the GUC" principle is the gate.

---

## Table 1 — system_settings (namespace-scoped; hardcoded allowlist, not GUC token)

**Positive P1** — admin writes an allowed namespace key:
```
app.role='admin'
INSERT INTO system_settings (id, value, updated_at) VALUES ('feature_flags', '{}'::jsonb, NOW());
```
EXPECT: allowed (the allowlist contains `feature_flags`).

**Negative N1.1** — admin writes a DIFFERENT namespace:
```
app.role='admin'
INSERT INTO system_settings (id, value, updated_at) VALUES ('gate_operations', '{"mode":"LOCKDOWN"}'::jsonb, NOW());
```
EXPECT: **denied 42501** (cross-namespace overwrite — the allowlist excludes `gate_operations`).

**Negative N1.2** — non-steward role attempts the write:
```
app.role='operator'
INSERT INTO system_settings (id, value, updated_at) VALUES ('feature_flags', ...)
```
EXPECT: **denied** (operator not in admin/sysadmin set).

**Negative N1.3 — UPSERT both legs (user's finding #3):** the actual route uses
`INSERT … ON CONFLICT (id) DO UPDATE`. Test each leg separately:
```
-- INSERT leg into a non-allowed key:
app.role='admin'; INSERT INTO system_settings (id, value, updated_at) VALUES ('mess_billing_config', ...);
EXPECT denied.
-- UPDATE leg onto a protected row:
app.role='admin'; UPDATE system_settings SET value='{}' WHERE id='gate_operations';
EXPECT denied (USING/UPDATE allowlist excludes it).
```

**Anti-broadening check A1** — the policy text must contain the hardcoded
`id IN ('feature_flags')` (or the equivalent allowlist), **not** a GUC token.
Assert the policy source still has the allowlist; a regression to
`id = current_setting('app.requested_setting_key', true)` is the exact v1 flaw
and must be caught.

---

## Table 2 — movement_logs (self attendance scope)

**Positive P2** — staff inserts own movement:
```
app.role='staff', app.current_user_id=<self uuid>
INSERT INTO movement_logs (user_id, direction, ...) VALUES (<self>, 'IN', ...);
```
EXPECT: allowed.

**Negative N2.1 — cross-user:** staff inserts ANOTHER user's movement:
```
app.role='staff', app.current_user_id=<self>
INSERT INTO movement_logs (user_id, ...) VALUES (<someone-else>, 'IN');
```
EXPECT: **denied** (`user_id <> app.current_user_id`). *Under Model A this is
the T1 identity-spoofing test — a GUC-keyed model still trusts the claimed id.*

**Negative N2.2** — non-attendance role:
```
app.role='visitor', app.current_user_id=<self>
```
EXPECT: **denied** (role not in attendance-capable set).

**Bypass note:** RLS cannot validate *content* of a self-row beyond
user_id+role; content integrity is a non-RLS control.

---

## Table 3 — announcement_acknowledgements (own-staff + role; fix the identity model, never `WITH CHECK (true)`)

**Positive P3** — staff acknowledges with `app.current_user_id` propagated:
```
app.role='staff', app.current_user_id=<staff uuid>
INSERT INTO announcement_acknowledgements (announcement_id, staff_id, ...) VALUES (<ann>, <self>, NULL);
```
EXPECT: allowed.

**Negative N3.1 — cross-staff:**
```
app.role='staff', app.current_user_id=<self>
INSERT ... staff_id=<other-staff>
```
EXPECT: **denied** (`auth.uid() <> staff_id`). A `WITH CHECK (true)` policy would
make this pass — the regression this check catches.

**Negative N3.2 — identity not propagated (the live production bug):**
```
app.role='staff', app.current_user_id UNSET
INSERT ... staff_id=<self>
```
EXPECT: **denied** (`auth.uid()` is NULL → `NULL = staff_id` false). Reproduces
the live 42501; proves the route must pass `{currentUserId}`; **not** fixable by
widening the policy.

**Negative N3.3** — role not permitted:
```
app.role='student', app.current_user_id=<self>
```
EXPECT: **denied**.

**Anti-broadening check A3** — assert the INSERT policy text still contains
`auth.uid() = staff_id`. A `true` check is the exact regression.

---

## Table 4 — notification_email_queue (restricted producer)

**Positive P4** — the producer path enqueues:
```
<producer context: dedicated notif_producer role, OR app.role='system' + Model A token>
INSERT INTO notification_email_queue (id, email, subject, body, html, status, created_at) VALUES (...);
```
EXPECT: allowed.

**Negative N4.1 — arbitrary request role enqueues (the T6 secondary-write test):**
```
app.role='operator'
INSERT ...
```
EXPECT: **denied**. Preserves constraint #2: unrelated notification workflows
are not opened to request-time roles.

**Negative N4.2 — admin enqueues:** document whether admin is a permitted
producer. If the design says no, tighten the policy to producer-role only; if
yes, that is an explicit decision, not a default.

---

## Table 5 — muster_events (lifecycle) + muster_roll_entries (participant)

**Positive P5a (lifecycle)** — principal starts:
```
app.role='principal'
INSERT INTO muster_events (...); UPDATE muster_events SET total_present_snapshot=...;
```
EXPECT: allowed.

**Positive P5b (participant)** — operator checks in a roll entry on an assigned muster:
```
app.role='operator', app.current_muster_id=<assigned muster>
UPDATE muster_roll_entries SET status='SAFE' WHERE muster_id=<assigned>;
```
EXPECT: allowed (only if the assignment relationship exists — see N5.3).

**Negative N5.1 (lifecycle by participant)** — operator starts/closes:
```
app.role='operator'
INSERT INTO muster_events (...);  -- or UPDATE status='ALL_CLEAR'
```
EXPECT: **denied** (operator not in lifecycle set principal/admin/supervisor).
This is the lifecycle-vs-participant separation the constraint requires.

**Negative N5.2 (participant by lifecycle role)** — principal updates a roll entry:
```
app.role='principal'
UPDATE muster_roll_entries SET status='SAFE' ...
```
Principal is NOT in the participant set → EXPECT **denied**. If the owner wants
principal to also act as participant, that is an explicit decision before
approval (Unresolved D3 in the matrix).

**Negative N5.3 (foreign muster, T7)** — operator on Muster A updates Muster B:
```
app.role='operator', muster_id=<A>
UPDATE muster_roll_entries ... WHERE muster_id=<B>;
```
Only catchable if an operator→muster assignment table exists. The live schema
has none (`muster_roll_entries.checked_by` is self-referential, set by the
route). If the assignment table is not built, flag this as an **unmitigated
risk** — a role-only participant policy authorizes every operator on every
muster, which the constraint forbids.

---

## Table 6 — governance_actions (txn-context, no new policy; secondary write is the real 42501)

**Positive P6** — steward executes with `app.role` set in the txn:
```
app.role='sysadmin' (inside withOutboxTransaction, app.role set txn-locally)
UPDATE governance_actions SET status='EXECUTED' WHERE id=<signed action>;
```
EXPECT: allowed by `governance_actions_write_steward`.

**Negative N6.1 — txn-context gap (the suspected production bug):** execute with
`app.role` **not** set inside `withOutboxTransaction`:
```
(no app.role in the txn)
UPDATE governance_actions ...
```
EXPECT: **denied** (steward policy requires `app.role` to match the set; unset →
fails). Reproduces the live 42501 and localizes the fix to the **code
txn-context** (set the GUC in the txn), not a new policy.

**Negative N6.2 — non-steward role:**
```
app.role='operator'
```
EXPECT: **denied** (operator not in admin/sysadmin/principal/oie).

**Negative N6.3 — secondary notification write:** the governance execute path
fans out a notification into `notification_email_queue`. Run Table-4 N4.1 to
confirm that fan-out is producer-only, so a non-producer executing governance
cannot smuggle an email write.

---

## §U — Unresolved gates before any of these are meaningful
- **Trust model (A/B/C):** T1/T2/T4/T7 are open under C; only A (or B) closes
  them. Choose before the plan can claim "verified."
- **Muster assignment table:** N5.3 is uncatchable until `muster_operator_assignments`
  exists (decision §5-3 builds it).
- **withOutboxTransaction GUC context:** N6.1 can't run until the code sets
  `app.role` txn-locally.
- **Connection-pool GUC isolation:** T4 can't pass while `query()` uses
  session-scoped `SET`.

---

## §P — Pool-reuse acceptance tests (v3 CORRECTED per reviewer P1)

**Corrected semantics (verified read-only, Steps A–D in `RLS_TRUST_MODEL_DESIGN.md` §11.1):**
- A session-scoped GUC (`set_config(name,val,false)`) persists for the *session
  lifetime* and **survives a BEGIN/ROLLBACK that did not set it inside the txn**.
- A txn-local GUC (`set_config(name,val,true)`) reverts to the *prior session
  value* on COMMIT/ROLLBACK — which may itself be stale. `SET LOCAL` does NOT
  clear to empty; it restores the previous session value.
- The v2 P-1 (set inside txn + ROLLBACK) was therefore the *wrong* proof; the
  correct proof is the autocommit-set + same-connection-reuse sequence below.

**P-1 (reproduce the leak, non-mutating, same physical connection):**
```sql
-- connection A, autocommit:
SELECT set_config('app.current_user_id','<user-A>', false);   -- request A sets it
-- A returns to the pool. Re-acquire the SAME physical connection for request B,
-- which forgets to re-set its own identity:
SELECT current_setting('app.current_user_id', true);          -- still <user-A>  (leak)
```
EXPECT (pre-fix): readback = `<user-A>` on the reused connection.
**TESTED/VERIFIED** the mechanism (Step C: a session GUC set outside a txn
survives BEGIN/ROLLBACK). The *consequence* (request B reads/writes as user-A
on a self-scoped table) is **DISCOVERED, not a VERIFIED exploit** — it needs a
non-empty self-scoped table, which the read-only boundary will not fabricate.

**P-2 (post-fix: no cross-request inheritance):**
```sql
-- request B, txn-local + release RESET:
BEGIN; SELECT set_config('app.current_user_id','<user-B>', true); <write>; COMMIT;
RESET app.current_user_id;   -- run on client.release()
-- next checkout:
SELECT coalesce(current_setting('app.current_user_id', true),'<empty>');  -- -> <empty>
```
EXPECT: `<empty>`. Note the explicit `RESET` is required — `SET LOCAL` alone
restores a stale session value (Step D), it does not guarantee empty.

**P-1a (stale-restore pitfall, Step D):**
```sql
SELECT set_config('app.current_user_id','<stale>', false);
BEGIN; SELECT set_config('app.current_user_id','<local>', true);
       -- inside txn: reads <local>
ROLLBACK;
SELECT current_setting('app.current_user_id', true);  -- -> <stale>, NOT empty
```
EXPECT: restores `<stale>`. This is why the code fix is *txn-local AND reset-on-release*, not merely `SET LOCAL`.

---

## §X — Cross-muster isolation acceptance (muster_roll_entries)

**X-1 (assigned muster):** operator with `muster_operator_assignments` row for
Muster A updates Muster A → allowed (positive).
**X-2 (foreign muster, T7):** operator assigned to Muster A updates Muster B
roll entry → **denied**. Requires the assignment table (decision §5-3). Until
it exists this is **UNRESOLVED / open risk** — a role-only policy authorizes
every operator on every muster, which the constraint forbids.
**X-3 (no assignment):** operator with no assignment row updates any muster →
**denied** (fail-closed).

---

## §Y — Privileged / DEFINER / owner execution-path tests (user finding #8)

For each of the 13 DEFINER writers in the matrix §6 (those targeting RLS-on
tables: `operator_actions`, `permissions`, `users`, `movement_logs`,
`campus_occupancy`, `student_curfew_scores`, `student_monthly_outing_summary`,
`class_student_counts`):

**Y-1 (owner path):** as `postgres` (superuser+bypassrls) → the write **succeeds
by bypassing RLS** (owner + BYPASSRLS). Expected and correct *if* the owner
path is intended; document it.
**Y-2 (DEFINER path):** invoke the DEFINER fn as `gate_app`; if the fn runs as
its owner (`postgres`, bypassrls=t) it **bypasses the table's RLS** — i.e., a
gate_app caller can reach a write RLS would otherwise deny, *through the fn*.
This is the bypass the DEFINER inventory exists to surface.
**Y-3 (fix gate):** the fn must either (a) call `gate_verify_auth(token)` on a
token it receives, or (b) be re-scoped to `SECURITY INVOKER` so the caller's
own privileges (and the table's RLS) apply. Per-fn decision, not blanket.

> Rollback caveat (user note): a ROLLBACK undoes row effects but NOT external
> side effects of SECURITY DEFINER fns / triggers / integrations (e.g. an email
> the fn already dispatched, a cron that fired). Keep DEFINER test paths
> isolated; prefer read-only `SELECT` inspection of the fn body over invoking
> it when the invocation has external effects.

---

## §Q — Notification-producer privilege-escalation tests (Issue A)

All rolled-back; no live enqueue. Preconditions (DISCOVERED): `enqueue_email`
and `notif_producer` are **PROPOSED, not built**; `gate_app` currently has
blanket `INSERT` on the queue.

**Q-1 (PUBLIC EXECUTE removed):** after the fn exists, verify
`REVOKE EXECUTE FROM PUBLIC; GRANT EXECUTE TO gate_app` held:
`has_function_privilege('some_other_role','public.enqueue_email','EXECUTE')`
= **f**; `…('gate_app',…)` = **t**. A PUBLIC-executable DEFINER producer fn is
an escalation (any role enqueues). EXPECT gate_app-only.
**Q-2 (search_path pinned):** the fn's `proconfig` must contain
`search_path=public, pgsodium, pg_temp` (or `pg_catalog, public, pg_temp`);
an un-pinned DEFINER fn inherits the caller's path (object-replacement
vector). EXPECT pinned.
**Q-3 (recipient not client-supplied):** with the producer role + valid token,
`enqueue_email(email='<arbitrary-external>', …)` → **denied / server-resolved**
(email must come from a trusted `users` lookup, not the argument). EXPECT
arbitrary recipient rejected.
**Q-4 (producer_type allowlist):** `producer_type='<unauthorized>'` →
**denied**; only the caller's role-mapped producer types accepted.
**Q-5 (cross-workflow injection):** a `faculty` request token enqueues a
`system`/`governance`-workflow notification → **denied** (producer scope is
role-bound, not free-form).
**Q-6 (GUC-independence):** the producer auth must NOT read
`app.role`/`app.current_user_id` for authorization. Test: set
`app.role='sysadmin'` (forged) but present **no/invalid token** → **denied**.
If it passes on the GUC alone, the boundary is broken.
**Q-7 (queue abuse / volume):** confirm no rate/limit abuse surface in the fn
itself (it does not insert unbounded rows per call); volume control is a
separate app concern, labeled RESIDUAL.

## §V — Model A (Ed25519/pgsodium) acceptance tests (Issue B)

Gated on `CREATE EXTENSION pgsodium` (authorized later). Rolled-back where
possible; signature ops are pure (no side effect).

**V-1 (happy path):** a correctly Ed25519-signed token (iss/aud/sub/role/
scope/iat/exp/jti all valid) → `gate_verify_auth(tok)` = **t**.
**V-2 (bad signature):** flip one byte of the signature → **f**.
**V-3 (algorithm downgrade):** token header `alg='none'` or `alg='HS256'`
→ **f** (verifier only accepts pinned Ed25519 key; rejects `none`).
**V-4 (iss/aud mismatch):** `iss='other'` or `aud='web'` → **f**.
**V-5 (expiry):** `exp < now()` → **f**; `iat > now()+60s` → **f**.
**V-6 (subject liveness):** valid signature but `sub` is a DELETED/INACTIVE
`users.id` → **f** (cross-check closes the "signed but offboarded" gap).
**V-7 (role/scope):** signature valid but `role`/`scope` outside the allowed
set for the target op → **f**.
**V-8 (replay):** same `jti` twice on (a) the same connection and (b) two
pooled connections → the second is **f** (nonce consumed atomically via
`ON CONFLICT (jti)`).
**V-9 (revocation):** valid, unexpired, non-replayed token for a
`auth_revoked` sub/jti → **f**.
**V-10 (key rotation):** signed with retired K1 during the K1→K2 overlap →
**t**; signed with a key past `valid_until` → **f**.
**V-11 (byte-exactness):** two payloads differing only in JSON key order →
the one that does **not** match the canonical signed byte string is **f**
(closes R-A-PAYLOAD).

> Note: V-1…V-11 are **PROPOSED**. Until pgsodium is installed and the verifier
> fn built, none can run; they are the VERIFIED gates for A1. The pgsodium
> parameter/return types (`pgcrypto_bytea` vs `bytea`) must be confirmed at
> install (R-A-SIGTYPE) before the SQL is finalized.

---


## §N — Notification-isolation acceptance (producer boundary)

**N-1:** the dedicated `notif_producer` role (or token-verified producer) can
INSERT into `notification_email_queue`.
**N-2:** `gate_app` in an ordinary request role (operator/staff/faculty) CANNOT
INSERT. (The governance/execute fan-out must go through the producer path, not
the request role.)
**N-3:** verify unrelated notification workflows (the cron `cleanup_rate_limits`
and the shift/notification emitters) retain their legitimate producer grants —
i.e., the producer role is broad enough for the existing producers but not for
arbitrary request roles.

---

## Execution-integrity note
Every test above is **PROPOSED**. A policy is **not** secure because its SQL
reads correctly — it is only VERIFIED when the positive passes AND every
negative (anti-broadening, cross-namespace, cross-user, cross-role, AND the
§T trust-boundary cases) denies as specified. Until the tests run, findings are
DISCOVERED (live psql) + PROPOSED (policy/test text), never VERIFIED. Under
Model C, the §T spoofing tests are **expected to pass** (i.e., the system is
vulnerable) — that result is itself the finding, not a test failure.

---

## §P2 — Phase 2 negative-test results (isolated seciso, 2027-01-02)

Phase 2 implemented and executed the negative scenarios below in the isolated
`seciso` environment. All results below are **EXECUTED + VERIFIED** against
the live database (63/63 acceptance suite passing; `node
security/sec-tests/acceptance.test.mjs`).

### P2-1 P0 DEFINER fn gates (D-3/D-4/D-5, C-3)

| Scenario | Test | Expected | Observed |
|---|---|---|---|
| Forged `app.current_user_id` (sysadmin UUID), no `auth_verified` → `create_user_with_auth` | D-3 | `no verified token context` | **PASS** (RAISE propagated, not masked) |
| Forged `app.current_user_id` (sysadmin UUID), no `auth_verified` → `delete_user_with_auth` | D-4 | `no verified token context` | **PASS** (D-4 fix: gate RAISE now propagates) |
| Forged `app.current_user_id` (operator UUID), no `auth_verified` → `process_location_scan` | D-5 | `no verified token context` | **PASS** |
| No GUCs at all → `create_user_with_auth` | C-3 | `no verified token context` / `FORBIDDEN` | **PASS** |
| `supabase_admin` session calls `create_user_with_auth` | X-1 | `only gate_app connections` / `no verified token context` | **PASS** (session_user gate) |

### P2-2 Notification producer boundary (Q-1…Q-7, P-1, P-1b, X-2)

| Scenario | Test | Expected | Observed |
|---|---|---|---|
| `gate_app` direct INSERT into `notification_email_queue` | Q-1 | `42501 permission denied` | **PASS** (INSERT revoked in M6) |
| Forged `app.current_user_id` + no `auth_verified` → `enqueue_email` | P-1 | `no verified token context` | **PASS** |
| `supabase_admin` session calls `enqueue_email` | P-1b | `proacl IS NOT NULL` (no PUBLIC EXECUTE) | **PASS** |
| Unknown recipient UUID (verified context) → `enqueue_email` | Q-3 | `not an ACTIVE user` | **PASS** |
| Producer_type `billing` (not allowlisted) → `enqueue_email` | Q-4 / X-2 | `not authorized` | **PASS** |
| Subject > 300 chars → `enqueue_email` | Q-5 | `subject` length bound enforced | **PASS** |
| `gate_app` membership in `gate_notif_producer` | Q-7 | 0 rows | **PASS** (no membership) |

### P2-3 Pool GUC contamination (P-2, P-3, C-1, C-2)

| Scenario | Test | Expected | Observed |
|---|---|---|---|
| Session-scoped `app.auth_verified` set, fresh connection has it empty | P-2 | `''` | **PASS** |
| Txn-local GUC reverts on ROLLBACK (probe) | P-3 | `''` | **PASS** |
| User A then user B on reused connection, after `gate_reset_identity` | C-1 | B does not see A's identity | **PASS** |
| Txn-local `app.auth_verified` reverts on ROLLBACK (after `gate_reset_identity` reset) | C-2 | `''` | **PASS** (C-2 fix: reset before probe txn) |

### P2-4 auth.uid() forgery rejection (I-3, I-4)

| Scenario | Test | Expected | Observed |
|---|---|---|---|
| Forged `request.jwt.claim.sub` without `auth_verified` → `auth.uid()` | I-3 | NULL | **PASS** (M6 hardening) |
| Forged `request.jwt.claim.sub` with `auth_verified='1'` → `auth.uid()` | I-4 | returns sub | **PASS** |

### P2-5 Ed25519 signature rejection (V-1…V-12, I-1, I-2)

| Scenario | Test | Expected | Observed |
|---|---|---|---|
| Valid signed token → `gate_verify_auth` | V-1 / I-1 | `true` | **PASS** |
| Zero-filled signature | V-2 | `false` | **PASS** |
| Tampered payload, original signature | V-3 | `false` | **PASS** |
| Expired token | V-4 | `false` | **PASS** |
| Future iat | V-5 | `false` | **PASS** |
| Wrong issuer | V-6 | `false` | **PASS** |
| Wrong audience | V-7 | `false` | **PASS** |
| Unknown kid | V-8 | `false` | **PASS** |
| Retired key | V-9 | `false` | **PASS** |
| Dual-key rotation overlap (k2 active, k1 retired) | V-9b | `true` | **PASS** |
| Ghost sub (not in users) | V-10 | `false` | **PASS** |
| DEACTIVATED sub | V-10b | `false` | **PASS** |
| alg=HS256 (downgrade) | V-11 | `false` | **PASS** |
| alg=none | V-12 | `false` | **PASS** |
| Revoked sub → `gate_verify_auth` | I-2 | `false` | **PASS** |

### Production boundary

All Phase 2 negative tests were executed against the isolated `seciso` database
only. Production `gate_monitor` has not been modified. The trust-model
negative scenarios (§T spoofing cases in this document) that were expected to
**pass** (i.e., the system is vulnerable) under Model C are now **closed**
in the isolated environment by the Model A subset implemented in M5/M6:
forged-GUC identity, cross-user impersonation, producer smuggling, and
connection-pool GUC leak are all denied by the executed Phase 2 tests above.
