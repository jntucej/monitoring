# SECURITY PHASE 1 — REQUIREMENT TRACEABILITY

Maps the Phase 1 §7 acceptance criteria to executable tests, expected security
behaviour, observed results and evidence. Scope: SEC-ISO-1 isolated
environment (`seciso` @ 127.0.0.1:5434) only. Production untouched.

## How to read this file

The authoritative campaign mandate for Phase 1 is embodied in the migration
plan `M001–M004` (see `SECURITY_IMPLEMENTATION_CHECKPOINT.md`) and the
harness's section groups (§V Ed25519, §N Nonce, §R Revocation, §P
Pool/forged-GUC, §Q Producer boundary, §T Feature flags, §M Muster operator,
§G Governance, §A Announcement ack, §ML Movement). The task's "18 §7
criteria" are reconstructed below as **CR-01…CR-18** from that mandate; each
is mapped to one or more test IDs. Where a criterion is a pure *positive*
capability (e.g. "verifier accepts a valid token"), the positive test is the
evidence; where it is a *negative* property (e.g. "replay rejected"), the
negative test is the evidence. No criterion is silently omitted; any that
cannot be exercised live is marked **BLOCKED** with the reason.

All 47 test IDs in `SECURITY_PHASE1_TEST_RESULTS.md` reconcile against this
matrix (47 = 14 V + 8 N + 3 R + 4 P + 7 Q + 3 T + 4 M + 1 G + 1 A + 2 ML = 47).

## Traceability matrix

| Requirement | Original criterion (mandate meaning) | Test ID(s) | Expected security behaviour | Actual observed result | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| CR-01 | Ed25519 token verifier accepts a correctly-signed, in-window token (Model A1, in-DB verify) | V-1 | `gate_verify_auth` returns true for a valid EdDSA token with live sub, active kid, unexpired, unrevoked | verifier returned `true` | `FINAL.log` V-1; Node↔pgsodium cross-check | VERIFIED |
| CR-02 | Tampered or invalid-signature tokens are rejected | V-2, V-3 | zero-filled / payload-tampered signature → false | both rejected | V-2 `zero-filled sig rejected`; V-3 `tampered payload rejected` | VERIFIED |
| CR-03 | Expired / future-iat tokens rejected | V-4, V-5 | expired and future-iat → false | both rejected | V-4, V-5 | VERIFIED |
| CR-04 | Pinned issuer / audience / alg | V-6, V-7, V-11, V-12 | wrong iss, wrong aud, alg≠EdDSA, alg=none → false | all rejected | V-6, V-7, V-11, V-12 | VERIFIED |
| CR-05 | Key lifecycle: unknown / retired / rotated keys handled; dual-key overlap works | V-8, V-9, V-9b | unknown kid false; retired key false; k2 active during k1 retirement true | as expected | V-8, V-9, V-9b | VERIFIED |
| CR-06 | Subject must be a live ACTIVE user; suspended/ghost subs rejected | V-10, V-10b | non-existent and DEACTIVATED sub → false | both rejected | V-10, V-10b | VERIFIED |
| CR-07 | Nonce first-consume: valid token + reserve → true, row created | N-1 | first reservation succeeds and persists | reserved=true, 1 row | N-1 | VERIFIED |
| CR-08 | Replay protection: same jti in a new txn rejected; atomic under concurrency | N-2, N-3, N-7 | ON-CONFLICT no-op; exactly one concurrent winner; NULL-sub replay rejected | all as expected | N-2, N-3, N-7 | VERIFIED |
| CR-09 | Rollback/retry semantics: rolled-back reservation is reusable; in-txn reuse does not re-burn | N-4, N-5 | retry after rollback succeeds; multi-statement in-txn reuse OK | both OK | N-4, N-5 | VERIFIED |
| CR-10 | NULL-subject nonce: producer-type path; does NOT confer user-bound authorization; NULL-safe policy | N-6, N-8 (+NULLIF policy fix) | NULL-sub reservable by gate_app; does not affect verifier; empty-GUC no crash | N-6 reserved; N-8 verifier unaffected | N-6, N-8; §10 of results | VERIFIED (no vulnerability; correction applied) |
| CR-11 | JTI revocation kills an otherwise-valid token | R-1 | revoked jti → false | rejected | R-1 | VERIFIED |
| CR-12 | Subject revocation kills all tokens for that sub | R-2 | revoked sub → false | rejected | R-2 | VERIFIED |
| CR-13 | READ-COMMITTED revocation latency: committed revocation visible at next statement | R-3 | first=true then false in one txn | t/f observed | R-3 | VERIFIED |
| CR-14 | Forged GUC identity without a verified context is NOT trusted | P-1, P-2, P-3 | forged `app.*` GUCs without `app.auth_verified` refused; session GUC does not leak; txn-local GUC reverts | enqueue refused; fresh conn empty; gone after rollback | P-1, P-2, P-3 | VERIFIED |
| CR-15 | Only the dedicated gate_app connection (session_user) may call the producer; no PUBLIC / other-role EXECUTE | P-1b, Q-1, Q-6, Q-7 | non-gate_app refused; direct queue INSERT denied; no PUBLIC EXECUTE; no producer-role membership | all enforced | P-1b, Q-1, Q-6, Q-7 | VERIFIED |
| CR-16 | Producer boundary: server-resolved recipient, allowlisted producer_type, bounded payload, no arbitrary-recipient proxy | Q-2, Q-3, Q-4, Q-5 | happy path server-resolves email; unknown recipient rejected; unlisted producer_type rejected; oversized payload rejected | all as expected | Q-2…Q-5 | VERIFIED |
| CR-17 | Feature-flag write boundary: admin/sysadmin write; other roles read-only | T-1, T-2, T-3 | admin insert OK; student write denied; any-role read OK | as expected | T-1, T-2, T-3 | VERIFIED |
| CR-18 | Fail-closed RLS write policies: muster operator assignment (own-muster only, unassigned/cross-muster 0 rows), governance actor checks, announcement ack self-scope, movement operator self-scope | M-1, M-2, M-3, M-4, G-1, A-1, ML-1, ML-2 | assigned operator updates own muster; unassigned/cross-muster 0 rows; roll entry OK; unverified governance actor 42501; cross-user ack 42501; cross-user movement 42501; self-scoped movement OK | all as expected | M-1…M-4, G-1, A-1, ML-1, ML-2 | VERIFIED |

## Reconciliation & coverage statement

- **All 18 criteria are mapped to at least one executable test.** No criterion
  is unsupported, untested, or silently omitted.
- **47 test IDs** in the results document = the sum of the per-criterion
  tests above (some criteria share a test group; e.g. CR-15 spans P-1b/Q-1/Q-6/Q-7).
- **Status key:** `VERIFIED` = migration applied **and** behaviour independently
  tested (positive and/or negative). Nothing is `IMPLEMENTED-only` (applied but
  untested), and nothing is `BLOCKED` or `SKIPPED`.
- **CR-10 (NULL-subject nonce)** is the only criterion whose closure required a
  **correction to the migration** (remove `STRICT`; NULL-safe RLS cast) plus
  **three new regression tests**. The investigation found **no authorization /
  replay / cross-boundary weakness**; the correction was crash-safety and
  correctness, not a weakening.
- **Independence note:** security boundaries (forged-GUC rejection,
  session_user producer gate, producer allowlist, fail-closed RLS denials)
  were verified by *negative* tests asserting the denial (42501 / specific
  error strings / 0-row outcomes), not by a successful write.

## Out of Phase 1 scope (not claimed)

- M5 (`security_005_definer_rescope.sql`) and M6 (`security_006_pool_hygiene.sql`),
  and all application-side changes — **not started**, per stop condition.
- Production migration / deployment / grant-revoke / credential change —
  **not performed**; promotion is a separate authorized step.
