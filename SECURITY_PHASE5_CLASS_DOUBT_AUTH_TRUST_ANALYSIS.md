# SECURITY PHASE 5.1 — CLASS-DOUBT AUTH TRUST ANALYSIS

Status: **DISCOVERED / PROPOSED / BLOCKED (implementation gated on trust-mechanism decision)**
Scope: isolated `seciso` only. Production untouched. No migration applied. No commit.

## 1. The trust-boundary question (Task 1)

**Question:** can a `gate_app` session set `app.auth_verified = '1'` *without*
successful signed-token verification?

**Answer: YES. Confirmed by live probe on `seciso` (txn-local, rolled back).**
A `gate_app` session can directly `set_config('app.auth_verified','1',true)`
and immediately read rows that the verified-read policy is supposed to
withhold. The forgery class is real and live, not hypothetical.

### 1.1 Evidence (all as `gate_app` on seciso, txn-local, always ROLLBACK)

| # | Probe | Observed |
|---|-------|----------|
| T1 | empty GUC context | direct table read via the OR-branch policy admits rows seeded with `publish_to_class=true` |
| T2 | forged `app.user_id` + `app.role` (no `auth_verified`) | row visible — member/target read policy trusts the two forgable GUCs |
| T3 | **forged `app.auth_verified='1'` alone, no token** | row visible — the verified-read policy admits it |
| T4 | forged `app.current_user_id` + `app.current_role` + `auth_verified` | row visible |
| T5 | all GUCs forged together | row visible |
| T6 | session-scoped set, ROLLBACK, reuse | txn-local value reverts to the *session* value; `gate_reset_identity()` clears all six `app.*` GUCs — pool hygiene holds only because the reset runs on release |
| T9 | `gate_verify_auth('garbage')`, `gate_verify_auth('')` | both return `false` (verifier rejects empty/malformed input) |

Seeded data note: `class_doubt_escalations` on seciso carries exactly one row
(`asked_by=22222222-…`, `target_role='faculty'`, `publish_to_class=false`).
The probes above are meaningful because that single row is the leak surface:
it is visible to a gate_app session under T1/T2/T3/T5 but should not be
visible to an unauthenticated or cross-department caller.

### 1.2 Why the GUC is forgeable

- `app.auth_verified`, `app.user_id`, `app.role`, `app.current_user_id`,
  `app.current_role` are **custom GUCs**. PostgreSQL custom GUCs are
  **caller-settable by any connected role** via `SET` / `set_config()`
  with no privilege gate. There is no `SET` privilege on them.
- The application itself writes these GUCs on the shared pool
  (`src/lib/postgres.ts:215-244`): `query()` sets
  `app.current_user_id` / `app.user_id` / `app.current_user_role` /
  `app.role` / `app.current_role` (session-scoped), and sets
  `app.auth_verified='1'` **only when the caller passes
  `authVerified: true`**. That flag is a *caller-supplied assertion*
  that a signed token was verified; the database cannot distinguish that
  assertion from a forged `SET app.auth_verified='1'`.
- Therefore **no GUC-anchored predicate can be a trustworthy
  authentication boundary** while the app pool role (`gate_app`) can
  run arbitrary SQL against the shared pool. This is a structural
  property, not a fixable-by-tightening-predicates property.

### 1.3 What IS trustworthy (the honest verification path)

- `gate_verify_auth(token text) RETURNS boolean` is **STRICT STABLE**,
  owned by `supabase_admin`, with pinned
  `search_path = public,pgsodium,pg_temp`. It reads
  `auth_keys` (public Ed25519 keys only — **no private key material is
  stored**, and `gate_app` has **no INSERT/UPDATE/DELETE on
  `auth_keys`**), verifies the detached signature via
  `pgsodium.crypto_sign_verify_detached`, enforces the claim
  contract (alg/iss/aud/sub/role/jti/exp/iat window), checks subject
  liveness in `public.users`, and checks the revocation table
  `public.auth_revoked`. It is **pure: no GUC side-effects**; it
  returns a boolean and nothing else.
- `gate_app` **can** call `gate_verify_auth` (EXECUTE granted) and
  **can** read `auth_keys.pub`, but it holds **no private signing
  key**: it cannot mint a token that verifies. The trust gap is in
  *flag propagation* (`auth_verified`), not in the signature itself.
- So the **only** database-verifiable "this request authenticated"
  signal is: **`gate_verify_auth(the_token) = true` for a token the
  caller presents, in the same transaction, before the read.**

## 2. Consequence for Finding A (the read policy)

The originally-proposed fix — re-anchor
`class_doubt_member_or_target_read` on `app.auth_verified='1'` — is
**BLOCKED** by Task 1: it substitutes one caller-settable GUC for
another and does not remove the forgery class. A gate_app session (or
any SQL path on the shared pool) can still `SET app.auth_verified='1'`
and read protected rows.

**Decision (per Task 1 instruction): do NOT ship a GUC-only predicate.**
The secure design below uses a **database-verifiable authentication
context** — a trusted, non-public, `SECURITY DEFINER` verifier-gated
function that (a) requires a presented token, (b) calls
`gate_verify_auth(token)` (the honest Ed25519 check), (c) only then
admits the read, and (d) exposes **no** caller-settable stand-in.

## 3. Selected authentication-trust mechanism (proposed)

### 3.1 A trusted verifier-gated read function

Introduce a `SECURITY DEFINER` function owned by a trusted admin role
(`supabase_admin`), **NOT** `TO public`, **NOT** `gate_app`-
executable by default:

```sql
CREATE FUNCTION public.class_doubt_read_verified(p_token text)
RETURNS SETOF public.class_doubt_escalations
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.gate_verify_auth(p_token) THEN
    RAISE EXCEPTION 'class_doubt_read_verified: unauthenticated request refused'
      USING ERRCODE = '42501';
  END IF;
  -- identity is taken from the *verified token's* claims, not a GUC:
  RETURN QUERY
    SELECT e.*
    FROM public.class_doubt_escalations e
   WHERE e.asked_by   = <sub from token>        -- member (owner) read
      OR e.publish_to_class = true               -- published-to-class
      OR e.target_role = <role from token>;     -- target-role read
END;
$$;
```

**Why this is secure (and the GUC version was not):**
- The admission predicate is the **output of `gate_verify_auth`**
  (an Ed25519 signature check against public keys that `gate_app`
  cannot add to or alter — no INSERT/UPDATE on `auth_keys`), **not a
  GUC**. `gate_app` cannot make `gate_verify_auth` return `true`
  without a validly-signed token.
- The identity used for member/target scoping is **the token's
  `sub`/`role` claims** (recovered from the verified payload), not the
  caller's `app.user_id`/`app.role` GUCs. Forged GUCs are never read.
- The function is **not public-executable and not `gate_app`-
  executable** (no `GRANT`), so no SQL path on the shared pool can
  call it with a forged context.

### 3.2 Policy replacement

```sql
-- retire the forgery-vulnerable read policy
DROP POLICY class_doubt_member_or_target_read ON public.class_doubt_escalations;
-- retire the public-wide write blanket (Finding C)
DROP POLICY class_doubt_write_all ON public.class_doubt_escalations;
-- the gate_app table-level read fails closed; access is via the DEFINER fn
CREATE POLICY class_doubt_gate_app_read_failclosed
  ON public.class_doubt_escalations FOR SELECT TO gate_app
  USING (false);
```

The `USING(false)` makes the *table-level* read fail-closed for
`gate_app`; the only read path is the trusted DEFINER fn, which runs
as its owner and is not subject to the invoker's table policy.

## 4. Cross-user / cross-department checks (seeded data)

| Probe (as `gate_app`) | Expected | Observed pre-fix |
|---|---|---|
| owner (`user_id = asked_by`) unverified | 1 row (member) | 1 (leak) |
| other user (`user_id ≠ asked_by`), unverified, `publish=false`, `target≠role` | **0 rows** | **1 row (leak)** |
| cross-department (`role = student` vs `target_role = faculty`) unverified | **0 rows** | **1 row (leak)** |

Post the proposed fix (verifier-gated fn), all three require a valid
signed token; with no/invalid token → `42501` (a refusal, not an
empty success), so cross-user and cross-department reads never return
a silent empty result that masks a denial.

## 5. Residual / open items carried forward

- **Finding B (4 PUBLIC-exec read helpers):** caller inventory not yet
  done; tracked by the posture gate. Not part of this fix.
- **App re-point:** every one of the 17 read sites must switch from a
  direct `SELECT … FROM public.class_doubt_escalations` to
  `SELECT * FROM public.class_doubt_read_verified($token)` and pass the
  request's signed token. The 9 write sites must move off the retired
  public-wide write path onto the `gate_app`-scoped write policy
  (Finding C). This is the functionality-risk the user flagged — it
  is the required app change, not a DB weakening.
- **Trust-mechanism approval:** the DEFINER-fn approach (vs. a
  trusted-identity table the app populates, vs. a Supabase-Auth-style
  JWT-verified GUC set by a trusted trigger) is the design decision to
  approve before implementation. The GUC-only approach is rejected.
