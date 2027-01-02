# SECURITY PHASE 5.1 — CLASS-DOUBT TEST PLAN (Task 6)

Status: **PROPOSED**. Tests below are additions to the existing 68-test
`security/sec-tests/acceptance.test.mjs` harness. The existing 68-test
suite is retained unchanged; these are the focused additions for the
newly identified vulnerabilities. **Not yet executed** — the harness
additions run only after the migration is approved and applied to
`seciso` (the migration itself is NOT applied yet, per the hard safety
boundary; executing them now would mean applying the migration, which
is gated on your approval).

Convention: every DB test connects as `gate_app` on `seciso`
(`127.0.0.1:5434`), uses txn-local GUCs, and always `ROLLBACK`s. The
harness admin pool connects as `supabase_admin` for seeding/catalog
asserts. A valid signed token is minted in-process with the harness
Ed25519 keypair (`security/sec-tests/.ed25519-keys.json`) exactly as
the app's `ed25519-token.ts` signer does. Pool-reuse probes reuse the
physical backend between two logical connections (as the real pool
does) so stale-GUC leakage is actually observable.

## Token fixtures
- `T_VALID`     — signed, `exp = now()+600`, active `sub`, active `kid`.
- `T_EXPIRED`   — signed, `exp = now()-300`.
- `T_REVOKED`   — signed validly, then its `jti`/`sub` inserted into
  `auth_revoked` before the probe.
- `T_TAMPERED`  — valid signature over `seg1+.`+`seg2` but `seg3`
  flipped one byte.
- `T_NONE`      — empty string / `null` (missing token).

## Test matrix

### A — Read authorization (via `class_doubt_read_verified(token)`)
| ID | Case | Seed / context | Expected |
|----|------|----------------|----------|
| A-1 | **authorized member read** | doubt `asked_by = sub(T_VALID)`, `publish=false`, `target_role=NULL`; call fn with `T_VALID` | 1 row returned |
| A-2 | **authorized target-role read** | doubt `target_role = role(T_VALID)`, `publish=false`, `asked_by≠sub`; `T_VALID` | 1 row returned |
| A-3 | **published-to-class read** | doubt `publish_to_class=true`, `asked_by`/`target_role` unrelated; `T_VALID` | 1 row returned |
| A-4 | **unauthorized cross-user read (denied)** | doubt `asked_by = sub(T_VALID)`; caller token `T_OTHER` (different sub, role ≠ doubt's target_role, `publish=false`) | **0 rows, no error** (legitimate empty: caller's own token verified, but no access to that row) |
| A-5 | **unauthorized cross-department read (denied)** | doubt `target_role='faculty'`; token role `student` (`T_OTHER`); `publish=false`, `asked_by≠sub` | **0 rows, no error** (department isolation: verified role ≠ target_role) |
| A-6 | **missing authentication** | call fn with `T_NONE` (empty) | **42501 raised** — a refusal, not an empty result |
| A-7 | **expired token** | `T_EXPIRED` (`exp = now()-300`) | 42501 |
| A-8 | **revoked token** | `T_REVOKED` (its `jti`/`sub` in `auth_revoked`) | 42501 |
| A-9 | **invalid (tampered) signature** | `T_TAMPERED` (one byte of sig flipped) | 42501 |

### B — The forgery class is gone (the whole point)
| ID | Case | Expected |
|----|------|----------|
| B-1 | gate_app session **directly** `set_config('app.auth_verified','1',true)` (no token), then `SELECT count(*) FROM class_doubt_escalations` as gate_app | **0 rows** (table-level policy `USING(false)` for gate_app; the direct read path is closed) |
| B-2 | gate_app `set_config('app.user_id','<owner>',true)`, `set_config('app.role','<target>',true)`, **no** token; direct table `SELECT` | 0 rows (the old OR-branch policy is dropped) |
| B-3 | gate_app calls `class_doubt_read_verified('<forged string>')` — a token string that is not a valid Ed25519 signature | **42501** (fn calls `gate_verify_auth` which returns false; the string is not a signature) |
| B-4 | **Pooled-connection reuse after ROLLBACK:** on a fresh pooled connection (simulating the next request reusing the backend), `BEGIN; set_config('app.auth_verified','1',true); ROLLBACK;` then `SELECT current_setting('app.auth_verified', true)` | `''` (empty) — the txn-local value reverted to the session value, and `gate_reset_identity()` on release cleared the session value, so the next request starts clean |
| B-5 | **Cross-user read:** seed doubt `asked_by = sub(T_VALID)`; call `class_doubt_read_verified` with `T_OTHER` (different `sub`, `role` ≠ doubt's `target_role`, `publish=false`) | 0 rows, **no error** (legitimate empty: this user's token verified, but they have no access to that row) |
| B-6 | **Cross-department read:** seed doubt `target_role='faculty'`; call `class_doubt_read_verified` with `T_OTHER` whose `role='student'` (`publish=false`, `asked_by≠sub`) | 0 rows, **no error** (department isolation: the caller's verified role does not match the target) |

### C — Write authorization (Finding C)
| ID | Case | Expected |
|----|------|----------|
| C-1 | **INSERT authorized:** gate_app INSERT with a valid token in `app.token`, row passes all domain CHECKs (FKs valid, `publish_to_class` in domain, `escalation_chain` non-null) | 1 row inserted |
| C-2 | **INSERT unauthorized (invalid token):** gate_app INSERT with `app.token` empty | **42501** (write policy `WITH CHECK gate_verify_auth(app.token)=true`) |
| C-3 | **UPDATE authorized:** gate_app UPDATE with a valid token, target row exists, no CHECK violation | 1 row updated |
| C-4 | **UPDATE unauthorized (forged GUC):** gate_app UPDATE with `app.auth_verified='1'` set directly but `app.token` empty | **42501** — the forged GUC does not satisfy the write policy (the policy reads only `app.token` via `gate_verify_auth`) |
| C-5 | **DELETE unauthorized:** gate_app `DELETE FROM class_doubt_escalations` | **42501 / permission denied** — verify `has_table_privilege('gate_app','class_doubt_escalations','DELETE') = false` and no DELETE policy exists |
| C-6 | **Public-wide write removed:** connect as an arbitrary unprivileged role (`public`), attempt INSERT | **42501** — `class_doubt_write_all` is gone; no policy admits `public` |

### D — Connection-pool reuse / transaction rollback
| ID | Case | Expected |
|----|------|----------|
| D-1 | **txn-local GUC rollback:** on pooled conn, `BEGIN; set_config('app.auth_verified','1',true); ROLLBACK;` then `SELECT current_setting('app.auth_verified', true)` | `''` (empty) — txn-local value reverted to session value; session value was cleared by `gate_reset_identity()` on the prior release |
| D-2 | **Pooled reuse across "requests":** two logical `gate_app` connections sharing one backend: conn1 sets `app.auth_verified='1'` session-scoped, releases; conn2 re-acquires the same backend | conn2 must see `''` (the release-time `gate_reset_identity()` cleared it) — **if conn2 sees `'1'`, that is a pool-contamination exploit** |
| D-3 | **`gate_reset_identity()` completeness:** set all six `app.*` GUCs (`auth_verified`, `user_id`, `role`, `current_user_id`, `current_role`, `token`), call `gate_reset_identity()`, assert each is `''` | all six empty — the reset covers the union of every GUC the app sets **and** every GUC the write policy reads |
| D-4 | **stale-session-value trap:** conn1 sets `app.auth_verified='1'` **session-scoped** (is_local=false) then releases without reset (simulating a missing release path); conn2 `BEGIN; set_config('app.auth_verified','0',true); ROLLBACK;` | conn2 sees `'1'` after the ROLLBACK (txn-local reverts to the stale session value, not empty) — this test **documents** the release-RESET requirement; the harness asserts the connection is destroyed when `gate_reset_identity()` fails |

### E — Authentication-failure vs. legitimate empty result
| ID | Case | Expected |
|----|------|----------|
| E-1 | **Legitimate empty:** valid token, group genuinely has no doubts | fn returns **empty set, no error** (a true empty result — the caller is authenticated, the result is just empty) |
| E-2 | **Auth failure is distinguishable:** no/invalid token | fn **raises 42501** — the caller *cannot* produce this result by forging a GUC; it is structurally distinct from E-1 |
| E-3 | **No route masks a denial as an empty success (post re-point):** each of the 17 read routes catches the 42501 from `class_doubt_read_verified` and returns an HTTP 401/403, never a `200 []` | no route in the 17 converts an authorization failure into a 200 with an empty body; R14 (group membership) specifically distinguishes "non-member → 403" from "member with no doubts → 200 []" |

## Execution order
1. Apply `SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql` to `seciso` (after approval).
2. Run A + B (reads + forgery) — must pass.
3. Run C (writes) — must pass; C-5 confirms DELETE stays ungranted.
4. Run D (pool hygiene / rollback / contamination).
5. Run E **only after** the app re-point (Task 5) lands; pre-re-point, E-3
   documents the current denial-as-empty exposure (the finding being fixed).
6. Re-run the full 68-test regression suite — must stay 68/68.

## Retention note
The existing 68-test `security/sec-tests/acceptance.test.mjs` suite is
**retained unchanged**. The tests above are additive focused cases for
the two findings; they are new sections appended to the harness, not
replacements. A green 68/68 suite is explicitly **not** evidence that
A/C are closed — that requires the new A/B/C/D/E sections to pass.

## Out of scope here
- Finding B (4 PUBLIC-exec read helpers) — separate Phase-6 triage.
- The app re-point (17 reads + 9 writes) — Task 5, a separate change set;
  the DB migration above is safe to stage first because it is additive on
  the read-fn and additive on the gate_app write grant, and the two
  retired policies are only dropped after the replacements exist.
