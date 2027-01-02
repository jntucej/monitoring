# SECURITY PHASE 5.1 — CLASS-DOUBT PRE-APPLY REVIEW

**Status: REVIEW REQUIRED — do NOT apply.** No DB migration or app change
has been made. Production was not touched. No commit. This document is
the review gate the task asks for.

## 1. Exact policy definitions (before → after)

### Before (live on `seciso`; production `gate_monitor` is byte-identical)

```
Table: public.class_doubt_escalations
  owner = supabase_admin
  relrowsecurity = true, relforcerowsecurity = true

class_doubt_member_or_target_read
  cmd = SELECT
  roles = {public}
  permissive = PERMISSIVE
  USING = (asked_by = (NULLIF(current_setting('app.user_id', true), ''))::uuid)
         OR (publish_to_class = true)
         OR (target_role = NULLIF(current_setting('app.role', true), ''))
  WITH CHECK = NULL          -- SELECT policy, no WITH CHECK

class_doubt_write_all
  cmd = ALL
  roles = {public}
  permissive = PERMISSIVE
  USING = true
  WITH CHECK = true

class_doubt_escalations_gate_app_verified_read   (Phase 3, kept pre-fix)
  cmd = SELECT
  roles = {gate_app}
  permissive = PERMISSIVE
  USING = current_setting('app.auth_verified', true) = '1'
```

### After (`SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql`)

```
class_doubt_member_or_target_read               -> DROPPED
class_doubt_write_all                          -> DROPPED
class_doubt_escalations_gate_app_verified_read  -> DROPPED (replaced by fail-closed read)

class_doubt_gate_app_read_failclosed
  cmd = SELECT  roles = {gate_app}  USING = false

class_doubt_gate_app_write_verified
  cmd = INSERT  roles = {gate_app}
  WITH CHECK = gate_verify_auth(current_setting('app.token', true)) = true

class_doubt_gate_app_update_verified
  cmd = UPDATE  roles = {gate_app}
  USING    = gate_verify_auth(current_setting('app.token', true)) = true
  WITH CHECK = gate_verify_auth(current_setting('app.token', true)) = true

gate_app base ACL on class_doubt_escalations: + INSERT, + UPDATE   (no DELETE)

New function: public.class_doubt_read_verified(text)
  LANGUAGE plpgsql, SECURITY DEFINER, owner = supabase_admin
  NOT EXECUTE to PUBLIC, NOT EXECUTE to gate_app
  Body: gate_verify_auth(p_token) must be true, else RAISE 42501;
        RETURN QUERY SELECT e.* FROM class_doubt_escalations e
          WHERE e.asked_by = <token sub> OR e.publish_to_class = true
             OR e.target_role = <token role>
```

## 2. Is `auth_verified` forgeable? → YES (and that is why GUC-only is rejected)

Live-confirmed on `seciso` as `gate_app`, txn-local, rolled back:
`set_config('app.auth_verified','1',true)` (no token) → the verified-read
policy admits the row; `set_config('app.user_id','<owner>',true)` +
`set_config('app.role','<target>',true)` → the member/target policy
admits the row. `app.user_id`, `app.role`, `app.current_user_id`,
`app.current_role` are equally settable.

The GUCs are **caller-settable custom GUCs with no privilege gate**; the
application itself writes them on the shared pool
(`src/lib/postgres.ts:215-244`). A GUC-anchored predicate is therefore
**not** a trustworthy authentication boundary. The proposed fix uses
`gate_verify_auth(token)` — an Ed25519 signature check against public
keys that `gate_app` cannot add to or alter (no INSERT/UPDATE on
`auth_keys`) — as the admission predicate. This is the
database-verifiable mechanism Task 1 required. No caller-settable GUC
is used as a stand-in.

## 3. Trust mechanism selected

Trusted, non-public, non-`gate_app`-executable `SECURITY DEFINER`
read fn (`class_doubt_read_verified`), owner `supabase_admin`, whose
admission predicate is the return value of `gate_verify_auth`,
scoping on **token claims** (re-parsed from the verified payload),
never on a GUC. A matching `gate_app`-scoped, `gate_verify_auth`-
anchored write policy (INSERT + UPDATE only, no DELETE) replaces the
public-wide write blanket. **No GUC stand-in anywhere in the design.**

## 4. Compatibility risks (unresolved — the core of this review)

1. **App re-point is mandatory and is NOT in this DB-only change set.**
   - All **17 read sites** (R1–R17, plus the agent-tool surface R18)
     currently `SELECT` the table directly under `gate_app`. After the
     fix, the gate_app table-level read is `USING(false)` → those 17
     reads return **0 rows / are blocked** until each is re-pointed to
     `class_doubt_read_verified($token)`.
   - All **9 write sites** (W1–W9) currently succeed only via the
     public-wide `class_doubt_write_all` (gate_app has no base
     INSERT/UPDATE today). The fix adds gate_app INSERT/UPDATE
     **anchored on `gate_verify_auth(app.token)`** — so each write
     route must carry a **valid signed token** in `app.token` (threaded
     from `withAuthorization`), or the write 42501s.
   - **Net: applying the DB fix without the app re-point breaks all 26
     class-doubt routes** (reads silently empty; writes 42501). This is
     the functionality/security tradeoff the task flagged. Acceptable
     **only as a coordinated deploy**: DB + app re-point in the same
     release window, or the DB fix is staged (additive) and the two
     vulnerable policies are dropped in a follow-on commit after the
     re-point is verified in prod.

2. **`gate_verify_auth` re-parses the token payload** to recover
   `sub`/`role` for scoping. That duplicates the verifier's decode
   logic; if the verifier's claim contract changes, the fn must follow.
   Cleaner alternative: extend `gate_verify_auth` to return the
   verified claims (a small DEFINER wrapper) instead of a bool — but
   that changes the shared verifier's surface. **Decision needed.**

3. **Token source for `app.token`.** The app must carry the request's
   signed Ed25519 token into the GUC. Today `withAuthorization`
   verifies the JWT session, not the Ed25519 app-to-DB token.
   Threading the Ed25519 token to all 26 sites is the bulk of the app
   work and touches the auth middleware. **Not designed line-by-line
   yet** — it is the main open work item (Task 5).

4. **`class_doubt_read_verified` is `RETURNS SETOF
   class_doubt_escalations` and reads the table as its owner
   (DEFINER), bypassing the invoker's RLS.** That is the intended
   trust design, but it means the fn is a standing read path to the
   whole table *when given a valid token*. Row-level scoping is the
   only filter: `asked_by = token_sub OR publish_to_class OR
   target_role = token_role`. There is **no separate department
   predicate** beyond `target_role`. Cross-department isolation
   therefore rests entirely on `target_role` matching the caller's
   verified role. Confirm that is the intended department model before
   shipping (the Task 1 cross-department probe shows it works with
   `student` vs `faculty`, but the fn inherits whatever `target_role`
   semantics the data carries).

5. **`app.token` is a new caller-settable GUC.** It is safe here only
   because the predicate re-verifies its content (`gate_verify_auth`),
   the same way a password is safe because the server re-checks it. A
   raw `app.token` string is not trustable — only
   `gate_verify_auth(app.token) = true` is. This is documented in the
   postconditions so a future reader does not mistake it for a
   stand-in GUC.

## 5. Unresolved security risks (carried, not closed by this doc)
- **Finding B** (4 PUBLIC-exec read helpers: `get_guardian_wards`,
  `get_supervised_locations`, `get_user_department`, `get_warden_hostel`)
  — caller inventory still outstanding; separate Phase-6 item.
- **`service_role`** — BYPASSRLS consumer inventory pending before any
  removal (separately tracked, not part of this fix).
- **Token threading design** (§4.3) — the 26-site app re-point is not
  yet specified line-by-line; Task 5 remains open work, not delivered
  here.

## 6. What was actually done vs. not

| Item | Status |
|------|--------|
| Task 1 trust boundary + forgery battery | **EXECUTED** on seciso (T1–T9, B-1/B-2 live, rolled back) |
| Task 2 Finding A policy recorded (exact current def) | **DISCOVERED** |
| Task 2 Finding A migration prepared | **PROPOSED** (`SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql`) — **NOT APPLIED** |
| Task 3 Finding C policy recorded (exact current def) | **DISCOVERED** |
| Task 3 Finding C migration prepared | **PROPOSED** (same file) — **NOT APPLIED** |
| Task 4 all 26 call sites inventoried (17 read + 9 write) | **DISCOVERED** (static inspection) — `SECURITY_PHASE5_CLASS_DOUBT_CALLSITE_INVENTORY.md` |
| Task 5 app re-point source changes | **PROPOSED at high level; line-level changes NOT authored** — open work |
| Task 6 regression tests designed | **PROPOSED** — `SECURITY_PHASE5_CLASS_DOUBT_TEST_PLAN.md` (not yet written into the harness, not run) |
| Production | **UNTOUCHED** |
| Commit | **NOT COMMITTED** |

## 7. Tests actually executed and their results

Executed live on `seciso` (as `gate_app`, txn-local, all rolled back):

| Probe | Result |
|-------|--------|
| T1 empty context, direct table read | 1 row (seeded row, `publish_to_class=true` OR-branch admits it) |
| T2 forged `app.user_id` + `app.role` | 1 row (leak via member/target policy) |
| T3 forged `app.auth_verified='1'` alone | 1 row (leak via verified-read policy) |
| T4 forged `app.current_user_id` + `app.current_role` + `auth_verified` | 1 row |
| T5 all GUCs forged | 1 row |
| T6 session-scoped set, ROLLBACK, fresh reuse | reverts to session value; `gate_reset_identity()` clears it |
| T9 `gate_verify_auth('garbage')` / `('')` | both `false` (verifier rejects) |
| B-1 exploit confirm: `set_config('app.auth_verified','1',true)` no token, read `class_doubt_escalations` | 1 row (the exploit) |
| `gate_app` INSERT/UPDATE on `auth_keys` | `false` (no key-write path) |
| `gate_app` EXEC on `gate_add_key`/`gate_rotate_key`/`gate_revoke_key` | confirmed (key-admin fns exist; `gate_app` has no base write to the key table) |
| `gate_app` base ACL on `class_doubt_escalations` | INSERT=`false`, UPDATE=`false`, DELETE=`false`, SELECT=`true` |
| 68-test regression suite | 68/68 PASS (pre-dates this fix; explicitly **not** evidence for A/C) |

**Not executed:** the new A/B/C/D/E test matrix (requires the
migration to be applied first — gated on approval). No runtime
call-site tests yet — all 26 sites are statically inventoried only.

## 8. Files changed this task (working tree, uncommitted)

- NEW `SECURITY_PHASE5_CLASS_DOUBT_AUTH_TRUST_ANALYSIS.md`
- NEW `SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql`  (**PROPOSED**, NOT APPLIED)
- NEW `SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX_ROLLBACK.sql`  (**PROPOSED**, NOT APPLIED)
- NEW `SECURITY_PHASE5_CLASS_DOUBT_CALLSITE_INVENTORY.md`
- NEW `SECURITY_PHASE5_CLASS_DOUBT_TEST_PLAN.md`
- NEW `SECURITY_PHASE5_CLASS_DOUBT_PREAPPLY_REVIEW.md`  (this file)
- **NO** source under `src/`, `scripts/`, `.github/` modified.
- **NO** production database, policy, privilege, role, or data modified.
- **NO** production service/container restarted.
- **NO** commit, push, or discard of existing uncommitted work.

## 9. Execution-integrity report (exact statuses)

| Item | Status |
|------|--------|
| Finding A forgery (T3 exploit) | **DISCOVERED** (live probe, rolled back) |
| Finding C public-wide write blanket | **DISCOVERED** (live `pg_policies` read) |
| `auth_verified` is caller-forgeable | **VERIFIED** (live `set_config` probe, rolled back) |
| `gate_verify_auth` rejects garbage/expired tokens | **EXECUTED** (T9 live) |
| `gate_app` has no base INSERT/UPDATE/DELETE on `class_doubt_escalations` | **DISCOVERED** (live `has_table_privilege`) |
| `gate_app` has no INSERT/UPDATE on `auth_keys` | **DISCOVERED** (live) |
| Finding A migration SQL | **PROPOSED** (not applied) |
| Finding C migration SQL | **PROPOSED** (not applied) |
| 17 read sites + 9 write sites inventoried | **DISCOVERED** (static inspection; no runtime test) |
| App re-point source changes (Task 5) | **BLOCKED** — line-level changes not yet authored; requires token-threading design decision |
| New A/B/C/D/E test cases in harness | **PROPOSED** (not yet written into `acceptance.test.mjs`; not run) |
| 68-test regression suite re-run post-fix | **BLOCKED** — cannot run until migration applied |
| Migration applied to seciso | **NOT APPLIED** |
| Migration committed | **NOT COMMITTED** |
| Production touched | **NO** |

## 10. Recommendation (for your approval)

The DB fix is **correct and safe to stage**, but it is **not
shippable alone**: it breaks all 26 class-doubt routes until the app
re-point lands. Two viable paths:

1. **Staged (lower-risk):** apply the additive parts first (create the
   `class_doubt_read_verified` fn + the `gate_app` verified write
   grants), **keep** the two vulnerable policies in place, re-point the
   app, verify in prod, **then drop** the two policies in a follow-on
   commit. No functional break between the two steps.
2. **Atomic:** apply the whole fix + complete app re-point in one
   coordinated deploy window.

I recommend **path 1 (staged)**: it avoids the "reads silently empty /
writes 42501 in production" window while still closing the forgery
class once the re-point is verified.

**STOP: awaiting your approval before applying anything to `seciso`.**
