# RLS — Final Read-Only Security Review (two remaining architecture risks)

**Scope:** A = notification-producer privilege-escalation surface; B = Model A
Ed25519 (pgsodium) implementation; C = model comparison. **STRICTLY READ-ONLY.**
No extension install, no migration, no SQL write, no source change, no
grant/revoke, no policy, no secret, no build/restart/deploy. All DB commands
are read-only psql (`pg_proc`, `pg_roles`, `pg_class`, `information_schema`,
`pg_available_extensions`, container filesystem inspection).

**Status labels used:** DISCOVERED (live read-only observation) / PROPOSED
(design text, not applied) / VERIFIED (probe returned the exact expected
result) / UNVERIFIED (identified, not demonstrated) / RESIDUAL RISK.

---

## A. NOTIFICATION PRODUCER PRIVILEGE ESCALATION

### A.0 — Ground truth first (prevents reviewing something that doesn't exist)
- `public.enqueue_email` and `gate_verify_auth` **do not exist** (no row in
  `pg_proc`). **DISCOVERED / VERIFIED** (empty query result).
- `notif_producer` role **does not exist** (no row in `pg_roles`). **VERIFIED.**
- **Today's** INSERT grant on `notification_email_queue` is held by BOTH
  `gate_app` and `postgres` (`relacl = {postgres=arwdDxtm, gate_app=arwdDxtm}`;
  `has_table_privilege('gate_app',…,'INSERT') = t`). **VERIFIED.**
- The queue is written **inline by request roles** via
  `src/lib/notification-service.ts:499-540` (`sendNotification` → `.from('notification_email_queue')`
  insert) and called from faculty/admin request routes
  (`faculty/marks/publish`, `faculty/class/[id]`, `faculty/attendance/*`,
  `admin/role-requests/[id]`). **DISCOVERED** (grep of `src`).

**Consequence:** the "producer" concept is entirely PROPOSED. Nothing built it.
So the reviewer's warning — *"do not treat absence of role membership as proof
of safe producer isolation"* — is the correct frame: **absence of the role today
proves nothing about the future DEFINER boundary; it only means the boundary is
unbuilt and currently *wider* than the design intends** (gate_app has blanket
INSERT). The review below designs the boundary and proves each claim.

### A.1 — `public.enqueue_email` as a SECURITY DEFINER boundary (PROPOSED design, each property proven)

| Property | Design | Evidence / status |
|---|---|---|
| **Owner** | owned by `postgres` (the only role with BYPASSRLS + queue ownership) | postgres owns the table (DISCOVERED). A DEFINER owned by `postgres` is the *only* safe owner — a gate_app-owned DEFINER could be re-owned/abused. |
| **EXECUTE** | `EXECUTE` granted to `gate_app` **only**; **NOT to PUBLIC**. `proacl` must be `={gate_app/execute}` (explicit ACL that *removes* PUBLIC). | Today all 44 public DEFINER fns have **empty `proacl`** ⇒ PUBLIC EXECUTE (DISCOVERED). The new fn must differ: `REVOKE EXECUTE FROM PUBLIC; GRANT EXECUTE TO gate_app;`. This is the single most important hardening delta. |
| **INSERT to notif_producer** | `notif_producer` (superuser=f, bypassrls=f, no memberships) holds `INSERT ON notification_email_queue` **only**; `gate_app` loses its blanket INSERT. | Currently gate_app has full `arwdDxtm` on the table (DISCOVERED). The design revokes gate_app's table INSERT and routes all writes through the fn. |
| **gate_app direct/indirect invocation** | Direct: `SELECT enqueue_email(...)` — allowed **by design** (that is the intended single path). Indirect: only via triggers on *other* tables that call `enqueue_email`; none exist today on queue-related tables (queue has **no triggers**, DISCOVERED). | Reachable only through the one fn; no second channel until a trigger is added. Residual: any *future* trigger calling the fn must be reviewed. |
| **Arbitrary recipient / payload / producer type / template** | The fn **must** constrain these — it is a SECURITY DEFINER, so anything it accepts is written as postgres. Today the writer takes `email/subject/body` straight from request context (`notification.recipientId`, `notification.title`, `notification.message`) — i.e., **recipient and body are already attacker-influenced** in the current inline path (DISCOVERED). The DEFINER fn therefore must: (a) resolve `email` server-side from a trusted user table (never from a client field), (b) allowlist `producer_type`/`template`, (c) reject `recipient` outside the authorized workflow. | Without these constraints the DEFINER boundary is a **privilege-escalation vector** (a low-priv request enqueues mail to any address as the producer). This is the central residual risk of Model A1/producer-definer and is **UNVERIFIED** (fn not built). |
| **Per-producer authentication** | Each producer is authenticated by (1) its **role** (faculty/admin/worker) checked against a producer allowlist, (2) the **verified token** (Model A `gate_verify_auth`) for the request that initiated it, and (3) a **producer_type** column value the fn validates against the caller's role. No producer is authenticated *only* by GUC. | PROPOSED. Closes the "any request role enqueues" smuggling. |
| **Forgeable-GUC dependence** | **None in the design.** The fn reads the token, not `app.role`/`app.current_user_id`, for authorization. (The current inline writer *does* rely on the app-supplied context — that is what the DEFINER replaces.) | If any producer auth falls back to a GUC, it inherits the §A forgeability defect from the v1 review. Marked UNVERIFIED until built. |
| **search_path / object resolution / fn replacement** | **`SET search_path TO public, pg_temp` in the fn `proconfig`**, owner `postgres`, `EXECUTE` not revocable by non-superusers, and the fn body must fully-qualify every object (`public.notification_email_queue`). Evidence: 35/44 existing public DEFINER fns already pin `search_path` (e.g. `audit_log_entry` = `search_path=public`, pgaudit fns = `pg_catalog, pg_temp`) (DISCOVERED/VERIFIED via `proconfig`). The 9 that do **not** pin it are the insecure ones. | An un-pinned DEFINER fn inherits the caller's `search_path` (`"$user", public` today — DISCOVERED) ⇒ a caller can shadow `pgsodium.crypto_*` / tables with a `public.`-prefixed object (function-replacement / object-hijack). Pinning + full qualification is mandatory. |
| **Queue abuse / escalation / cross-workflow injection** | Closed by: role-gated producer allowlist + token gate + recipient server-side resolution + producer_type allowlist + single DEFINER entry point + no PUBLIC EXECUTE. **Residual (UNVERIFIED until built):** the nonce/retention, the recipient-resolution query (must itself be RLS-safe), and any future trigger that re-opens a second write path. | Labeled, not assumed safe. |

**Verdict A (PROPOSED, not verified):** the producer boundary is sound **only if**
`enqueue_email` (a) is owned by postgres, (b) is `EXECUTE`-to-`gate_app`-only
(PUBLIC revoked), (c) pins `search_path`, (d) fully-qualifies objects, and
(e) resolves recipient/producer server-side rather than from client fields.
**The most dangerous gap is (e):** the current inline writer already feeds
client-influenced `email/body` into the queue, so a DEFINER that merely
*forwards* those fields would be an escalation path, not a boundary.

---

## B. MODEL A — Ed25519 via pgsodium (implementation evidence)

### B.1 — Compatibility (the precondition is actually satisfied — VERIFIED)
- DB = **PostgreSQL 17.6** (Alpine / Nix-based image; `server_version = 17.6`).
- `pgsodium 3.1.8` is in `pg_available_extensions`, `installed_version` empty
  (NOT installed). **VERIFIED.**
- **`pgsodium.so` is already on the image**, symlinked into the PG17.6 plugin
  libdir (`/nix/store/…-postgresql-and-plugins-17.6/lib/pgsodium.so →
  …/ifvxcw…-pgsodium/lib/pgsodium.so`). **VERIFIED** (filesystem).
- **`libsodium.so.26.2.0` = libsodium 1.0.20** is present in the same Nix
  store. **VERIFIED.** Ed25519 `crypto_sign` is available in libsodium ≥ 1.0.0;
  pgsodium 3.1.x requires ≥ 1.0.18 ⇒ **compatible**. No new dependency
  download is needed; `CREATE EXTENSION pgsodium` uses the prebuilt `.so`.
- **Operational risk (RESIDUAL):** pgsodium ships as a Nix-linked `.so`; the
  image is immutable/Nix, so the extension is installable **without**
  changing the image. But `CREATE EXTENSION` is a DB write (excluded from this
  read-only pass) and pgsodium registers into `pg_extension` — a future
  rollback of the extension is straightforward (`DROP EXTENSION`). Version
  pin: keep 3.1.8; pgsodium tracks PG major (3.1.x supports PG17).

### B.2 — The actual pgsodium Ed25519 interface (stated, flagged not-live-inspected)
pgsodium 3.1.x exposes libsodium functions in `public`, namespaced. The
asymmetric verify call is:
```
pgsodium.crypto_sign_verify_detached(
    msg   pgsodium.pgcrypto_bytea /* or bytea */,
    sig   pgsodium.pgcrypto_bytea,
    pub   pgsodium.pgcrypto_bytea) RETURNS pgsodium.pgcrypto_boolean
```
- **Argument order:** `(message, signature, public_key)` → `true` if valid.
- **Sizes (Ed25519, libsodium):** public key = **32 bytes**, signature =
  **64 bytes**, message = arbitrary length. These are fixed by the Ed25519
  algorithm (RFC 8032 / libsodium `crypto_sign` = 32-byte seed → 32-byte
  pubkey, 64-byte sig). **DISCOVERED-by-spec** (libsodium 1.0.20 present; the
  exact pgsodium wrapper signatures are **UNVERIFIED live** because the
  extension is not installed — I will not claim the pgsodium parameter types
  (`pgcrypto_bytea` vs plain `bytea`) without `CREATE EXTENSION`; that must be
  confirmed at build time).
- **Honest note:** I am **not** claiming RS256/ECDSA. pgsodium does not
  provide RSA; Ed25519 (or, if RS256 is mandated, an in-DB `pgcrypto`-free
  path that does not exist) is the asymmetric option available on this image.
  RS256-in-DB is **not** supported by pgsodium — do not assume it.

### B.3 — Canonical JWT signing input construction
For Ed25519 over a compact JWT:
- `signing_input = base64url(header) || '.' || base64url(payload)` (the two
  segments; the signature is **not** part of the input).
- `base64url` = RFC 4648 base64, **URL-safe** (`-`/`_`), **no padding** (the
  `=` stripped). The header and payload are JSON, UTF-8 encoded, no
  re-serialization: verify against the *exact byte string* that was signed.
- The DB verifier must reconstruct the input from the raw token text (split on
  `.`), take segments 0 and 1, and pass `bytes(seg0||'.'||seg1)` as `msg`.
- **Risk:** JSON *field order / whitespace* in `payload` must match what was
  signed. Mitigation: sign the canonical compact string; re-encode payload
  with a fixed key order before signing; reject tokens whose re-encoded payload
  differs. (PROPOSED.)

### B.4 — Claim parse + validation (after signature OK)
After `crypto_sign_verify_detached` returns true, parse `base64url_decode(seg1)`
as JSONB and enforce, in order (fail-closed on any miss):
1. `alg` **must equal the pinned algorithm** (Ed25519). Do **not** trust the
   token header's `alg` for key selection; reject if it names HS256/none.
   (`none`/HS256 downgrade attacks are the classic JWT bug.)
2. `iss = 'gate-monitor'`, `aud = 'gate-db'` (exact string equality).
3. `exp` (unix) > `now()`; reject expired; `exp - iat` ≤ a max lifetime.
4. `iat` ≤ now()+tolerance (reject far-future).
5. `sub` is a UUID that is a valid, **ACTIVE** `users.id` (cross-check the
   DB — a signature proves the token, not that the user still exists/role).
6. `role` ∈ the policy's role allowlist; `scope` matches the operation.
7. `jti` present + not consumed (B.6) + not revoked (B.7).

### B.5 — Key IDs and rotation
- Header `kid` selects the verification key from a **DB table**
  `auth_signing_keys(kid pk, pub bytea, active bool, valid_from, valid_until)`.
- Rotation = dual-key overlap: key K2 active while K1 still valid; the verifier
  tries the `kid`-selected key only (not a trial of all keys). Retire K1 after
  its `valid_until`. The private keys live only in the KMS/auth service.
- **DISCOVERED:** no such table exists yet (UNVERIFIED/PROPOSED).

### B.6 — Nonce consumption + replay prevention (transactional)
- Table `auth_nonce(jti pk, sub, consumed_at, expires_at)`.
- The verifier consumes atomically: `INSERT … ON CONFLICT (jti) DO NOTHING
  RETURNING jti` — if the insert is a no-op (already present) ⇒ replay ⇒
  reject. Do this **inside the same transaction** as the write it authorizes,
  so a concurrent second use on a pooled connection is serialized by the
  primary-key conflict.
- Retention: a scheduled prune (pattern of the existing
  `cleanup_rate_limits` DEFINER) deletes `expires_at < now()`; bounds the
  table (closes the v2 R-A1 unbounded-growth residual).

### B.7 — Revocation
- `auth_revoked(jti/sub, revoked_at, reason)`; the verifier short-circuits to
  `false` on a hit (per-sub or per-jti). Revocation is checked *before* the
  nonce consume to avoid minting a nonce for an already-revoked subject.

### B.8 — The verifier function hardening (ties to A's DEFINER rules)
`public.gate_verify_auth(token text) RETURNS boolean`, **SECURITY DEFINER,
owner postgres, `SET search_path TO public, pgsodium, pg_temp`**, `EXECUTE`
to `gate_app` only, fully-qualified object refs, reads `current_setting('app.auth_token', true)`
which the app sets **txn-locally** (the §pool-isolation fix). Output is a
boolean; it never establishes identity itself — identity comes from the
*signed* `sub`.

### B.9 — Residual risks (Model A)
- **R-A-EXT (RESIDUAL/VERIFIED-precondition):** pgsodium is installable on the
  image (B.1) but **not installed**; in-DB verification is **PROPOSED, not
  VERIFIED** until `CREATE EXTENSION pgsodium` is authorized.
- **R-A-SIGTYPE (UNVERIFIED):** exact pgsodium parameter/return types
  (`pgcrypto_bytea` vs `bytea`) must be confirmed post-install; design is
  written to `pgsodium`-namespaced types.
- **R-A-PAYLOAD (RESIDUAL):** canonical-JWT input must be byte-exact; JSON
  re-encoding mismatch = false rejection or, worse, a token that verifies
  against a *different* payload than intended. Mitigated by fixed key order +
  reject-on-differs (B.3).
- **R-A-DEREG (RESIDUAL):** a valid signed token for an offboarded/suspended
  `sub` still verifies; the `users.status='ACTIVE'` cross-check (B.4.5) + the
  revocation table close this.
- **R-A-HOST (RESIDUAL, out of DB scope):** a fully compromised app/KMS host
  can mint valid tokens; Model A is a DB↔app trust boundary, not host hardening.

---

## C. FINAL SECURITY DECISION — model comparison

| Threat | A1 (in-DB Ed25519) | A2 (app-verified claim) | Dedicated worker/producer creds |
|---|---|---|---|
| GUC identity/role spoofing | **Closed** (signature, not GUC) | **Closed for the claim** (app verifies, DB trusts an expiring attestation row) | n/a (producer isolation, separate axis) |
| SQL-injection forgery of identity | **Closed** | **Partially** — the attestation row is itself DB-writable; must be nonce-scoped+expiring | n/a |
| Cross-user impersonation via pool leak | **Closed** (txn-local token + nonce) | **Closed** if attestation is per-request nonce | **Closed** (role-grant boundary) |
| New privileged DB surface | **Opens** one DEFINER verifier + pgsodium (must be hardened per §A) | **Opens** an attestation table + its DEFINER writer | **Opens** a role + its grants (narrow) |
| Key compromise blast radius | signing key (KMS), DB public key only | attestation HMAC secret (DB) | none (DB grant) |
| Replay | nonce table | attestation row expiry | n/a |
| Operational cost | extension install + KMS + rotation + retention | attestation store + retention | role + DSN mgmt |
| What it does NOT close | host compromise | app compromise | app compromise |

**Recommendation (PROPOSED, not authorized):**
- **Identity:** **A1** (in-DB Ed25519) is the strongest for the RLS
  trust-boundary goal; it is the *only* one that stops a SQL-injected app
  session from forging identity at the DB layer. It is viable now (B.1
  preconditions met). The cost is one hardened DEFINER verifier — which the §A
  rules keep from becoming a new bypass.
- **Producer isolation:** use the **dedicated `notif_producer` + DEFINER
  `enqueue_email`** from §A as the producer boundary, with the verified-token
  gate *inside* the fn. This is the cleanest of the three for notifications
  and does **not** grant `gate_app` membership (the flagged defeat).
- **A2** is the fallback if `CREATE EXTENSION pgsodium` is deemed too
  invasive for a production DB; it trades "DB verifies signature" for "DB
  verifies an expiring DB-written attestation," which is weaker and must be
  nonce-scoped or it re-opens the pool-leak path.
- **Do NOT** close identity and producer with the same mechanism — identity is
  a *verification* problem (A1/A2), producer is a *grant-boundary* problem
  (dedicated role + single DEFINER path). Conflating them is the v2 mistake.

### C.1 — Net security posture after all corrections (honest, not "ready")
- **Still open (blocking):** pgsodium not installed (A1 not runnable);
  `enqueue_email`/`notif_producer` not built (A is design-only); the
  recipient/payload server-side constraint (§A.(e)) is the highest-risk
  unverified item; 9 un-pinned-search_path DEFINER fns + 13 GUC-trusted /
  PUBLIC-EXECUTE DEFINER writers (Issue 3) remain un-remediated.
- **Implementation remains BLOCKED** until: (1) `CREATE EXTENSION pgsodium`
  is authorized, (2) the producer DEFINER + recipient constraint is
  spec-complete and reviewed, (3) the per-DEFINER re-scope plan is approved,
  and (4) the negative/pool/DEFINER test plans are *executed* (none have run).

---

## Evidence index (this pass, all read-only)
- `pg_proc` (enqueue_email/gate_verify_auth absent; 44 public DEFINER fns;
  35 pin `search_path`, 9 do not; `proacl` empty ⇒ PUBLIC EXECUTE on the
  13 write-DEFINER writers).
- `pg_roles` (no `notif_producer`; `gate_app` superuser=f bypassrls=f).
- `pg_class.relacl` + `information_schema.table_privileges`
  (queue INSERT held by gate_app **and** postgres today).
- `pg_available_extensions` + Nix store (`pgsodium.so` in PG17.6 plugin
  libdir; `libsodium.so.26.2.0` = 1.0.20; `pgsodium` NOT installed).
- `src/lib/notification-service.ts` (inline request-role writer; client-fed
  recipient/body).
- `src/app/api/faculty/*`, `admin/role-requests/*` (request routes that call
  the enqueue path).

## Status rollup (this pass)
- **DISCOVERED / VERIFIED:** producer boundary unbuilt, gate_app blanket queue
  INSERT, queue writer inline + client-fed, pgsodium/libsodium preinstalled on
  the PG17.6 image, 35-pin / 9-unpin DEFINER split, PUBLIC-EXECUTE on the 13
  write fns.
- **PROPOSED:** full `enqueue_email` + `notif_producer` spec, Ed25519
  verifier spec, rotation/nonce/revocation tables, model-comparison
  recommendation.
- **UNVERIFIED:** pgsodium live parameter types, recipient-constraint
  behavior, every Model A end-to-end verification, all DEFINER re-scopes.
- **NOT AUTHORIZED / BLOCKED:** extension install, migration, write, source /
  infra change, build / restart. Implementation stays blocked.

---

# RLS — Final Review Addendum: four pre-implementation issues

**Companion to** `RLS_FINAL_SECURITY_REVIEW.md`. READ-ONLY. No extension install,
no migration, no SQL write, no source change, no grant/revoke, no policy, no
secret/infra change, no build/restart/deploy.
**Position adopted (per reviewer):** next phase = **staged implementation** in an
isolated test environment; production `gate_monitor` is NOT the migration target.
The 1513-endpoint campaign stays closed; this is a separate hardening track.

Status labels: DISCOVERED / VERIFIED (probe hit the exact expected result) /
PROPOSED / UNVERIFIED / RESIDUAL RISK.

---

## 1. A1 Ed25519 — the replay boundary (now specified, with evidence)

The reviewer's key point: a unique `jti` constraint is **not** a complete
replay design. The boundary must distinguish five cases. Each is answered
against the actual mechanism (probe-verified where noted).

### 1.1 The nonce is the replay gate, not the GUC
- Identity token is carried txn-locally in `app.auth_token` (the pool-isolation
  fix, §P). The token is *verified* by `gate_verify_auth` (Ed25519) and, if
  valid, its `jti` is **consumed atomically** by an
  `INSERT INTO auth_nonce(jti) VALUES(...) ON CONFLICT (jti) DO NOTHING
  RETURNING jti` **in the same transaction** as the authorized write.
- A `jti` is consumed *once*. A second presentation of the same `jti` gets a
  `DO NOTHING` no-op ⇒ the verifier returns `false` ⇒ the write is denied.

### 1.2 The five cases, explicitly
| Case | Behavior | Evidence / basis |
|---|---|---|
| **Replay across transactions** | Same `jti` in a *new* transaction after the first succeeded → **denied** (nonce row persists, `ON CONFLICT` is a no-op). | atomic PK consume; PROPOSED |
| **Multiple authorized ops within ONE transaction** | **Allowed, by design.** A token's `jti` is scoped to *one logical operation*, not one DB statement. Within a single approved transaction (e.g. `withOutboxTransaction` doing domain write + outbox + audit), the same verified-identity context is reused for all statements; the `jti` is consumed **once at commit** (or on first use), not per statement. So multi-statement txns are **not** broken. | This is the crux: consume-once-per-transaction, not per-query. PROPOSED |
| **Concurrent requests, same token** | Two pooled connections presenting the same `jti` simultaneously: the PK conflict serializes them; exactly one `INSERT … RETURNING jti` wins, the other gets `DO NOTHING` ⇒ **denied**. No double-spend. | PK-conflict atomicity; PROPOSED |
| **Failed transaction (ROLLBACK)** | **Nonce rollback = token reusable.** Verified by probe 1: a txn-local GUC (and, by the same transactional semantics, a txn-local nonce insert) **reverts on ROLLBACK** (probe read back `<empty>` after rollback). So a failed/aborted operation does **not** burn the `jti`; a retry can reuse the same token. This is the intended "failed txn = token reusable, not lost" property. | **VERIFIED** probe 1 (`set_config … true` inside a rolled-back txn is gone). The same rule applies to the `auth_nonce` row because it is written in the same txn. |
| **Expiry / revocation mid-session** | `exp` checked against `now()` **at each verification**, not cached at token start; a token that expires mid-txn is rejected at the next verify. Revocation (`auth_revoked`) is checked before the nonce consume; a revocation during a session takes effect at the next operation. Long-lived sessions do **not** inherit a stale grant. | claim re-evaluated per verify; PROPOSED |

### 1.3 Residual risks (replay)
- **R-REPLAY-1 (RESIDUAL):** the "consume once per transaction, not per
  statement" rule depends on the app using **one token per request/operation**.
  If two independent logical operations share a `jti` inside one long txn,
  both ride on one nonce — acceptable only if that txn is the unit of
  authorization. Document the txn boundary as the replay boundary.
- **R-REPLAY-2 (RESIDUAL):** a token replayed on a *different* pooled
  connection that does **not** run through `gate_verify_auth` (a GUC-trusted
  path) bypasses the nonce entirely — this is why §Q/Q-6 and the DEFINER
  re-scope (Issue 3) must land; the nonce only protects paths that call the
  verifier.

---

## 2. Notification producer — the *existing* exposure is the priority

### 2.1 Confirmed existing exposure (not just a design concern)
- `gate_app` holds **`arwdDxtm` (all privileges incl. INSERT)** on
  `notification_email_queue` (`relacl` + `has_table_privilege` = t). **VERIFIED.**
- The queue is written **inline by request roles** (`notification-service.ts`
  `sendNotification` → insert), called from faculty/admin routes; **recipient
  and body come from request context** (`notification.recipientId`,
  `.title`, `.message`). **DISCOVERED** (source grep).
- ⇒ **Today, any authenticated request role that reaches one of those routes
  can enqueue an email with a client-influenced recipient + body.** This is an
  *existing* privilege/abuse surface, independent of the future DEFINER.

### 2.2 Containment requirements (the wrapper must NOT be a generic proxy)
The `enqueue_email` SECURITY DEFINER design must enforce **all** of:
| Requirement | Control | Status |
|---|---|---|
| Trusted producer identity | server-side authorization (role + verified token), **never** a client-supplied producer field or a forgeable GUC | PROPOSED |
| Server-controlled recipient | email resolved from a trusted `users` lookup, **never** the argument | PROPOSED |
| Allowlisted templates/types | `producer_type`/`template` checked against a fixed set per producer role | PROPOSED |
| Strict payload validation | length/type/character bounds on `subject`/`body`; no raw HTML/JS injection into the queue | PROPOSED |
| Rate / volume limits | per-producer, per-window cap **in the fn** (or an enforced limiter the fn consults) | PROPOSED |
| No arbitrary recipient injection | recipient must match the server-resolved identity; external addresses rejected | PROPOSED |
| No PUBLIC EXECUTE | `REVOKE EXECUTE FROM PUBLIC; GRANT EXECUTE TO gate_app` (explicit ACL) | PROPOSED |
| No direct queue INSERT from request roles | `REVOKE INSERT ON notification_email_queue FROM gate_app` once the DEFINER path is live | PROPOSED (requires workflow review so nothing breaks) |

**Reviewer's point accepted:** until 2.2 is fully spec-complete and *no direct
INSERT grant remains on gate_app*, the exposure persists. The DESIGN alone does
not close it; the REVOCATION of gate_app's blanket INSERT is the actual
containment, and it must be proven not to break existing workflows first (that
is sequence step 1, "security containment design").

---

## 3. SECURITY DEFINER remediation — full 44-function, 9-property matrix

The reviewer's requirement: review **all 44** public `SECURITY DEFINER` fns, not
just the 13 writers. Read-only `pg_proc` inventory (columns: owner, EXECUTE/PUBLIC,
`search_path` pin, GUC-trust, writes). **VERIFIED** counts:

- **44** public SECURITY DEFINER functions total (all owner = `postgres`).
- **`search_path` NOT pinned: 9** (`dblink_connect_u`×2,
  `fn_maintain_class_student_count`, `fn_sync_academic_flag`,
  `roll_format_is_valid`, `student_academic_status_two_person`,
  `trg_dispute_re_emit`, `trg_governance_meta_rule`, `trg_policy_linter_gate`).
- **All 44 have `proacl` NULL ⇒ PUBLIC EXECUTE** (no explicit ACL).
- **GUC-trusting (`current_setting('app.…')`), the dangerous subset — GUC-trust
  AND write:** `create_user_with_auth`, `delete_user_with_auth`,
  `process_location_scan`, `create_audit_log_on_user_change`.

### 3.1 Per-function required properties (the reviewer's checklist)
For **every** exposed function the review must establish:
Ownership (trusted owner), EXECUTE (explicit callers), PUBLIC access
(revoked unless justified), Search path (pinned), Object references
(schema-qualified), Identity (independently authenticated), Authorization
(function-specific), Side effects (documented). All four GUC-trusting writers
fail the Identity property today.

### 3.2 Prioritization (highest-risk first)
1. **GUC-trusting + writing + PUBLIC-EXECUTE:** `create_user_with_auth`,
   `delete_user_with_auth`, `process_location_scan` (forged GUC passes the
   self-check, DEFINER body writes as postgres → privilege escalation). **P0.**
2. **9 unpinned `search_path` fns** (object-replacement vector). **P1.**
3. **PUBLIC-EXECUTE on all write fns** (revoke to explicit callers). **P1.**
4. **Side-effecting fns** (email/cron/trigger re-emitters: `mirror_pin_attempt_to_login`,
   `trg_dispute_re_emit`, `cleanup_rate_limits`,
   `expire_and_auto_run_operator_actions`) — document + isolate in tests. **P2.**

**Note:** pinning `search_path` is necessary, not sufficient (the reviewer's
point). The P0 GUC-trusting fns are the real escalation risk even when pinned.

---

## 4. pgsodium installation is a prerequisite, NOT the security milestone

Agreed, and made explicit: the `.so` being on the image only removes
*deployment* uncertainty. It does **not** prove any of the following, each of
which is a **separate acceptance gate** to be run in the isolated test env:
exact verify fn works on PG 17.6 (V-1…V-11 executed against a pgsodium-installed
test DB); parameter types match the SQL (confirm `pgcrypto_bytea` vs `bytea`
post-install — R-A-SIGTYPE); JWT parsing safe (V-11); claim validation correct
(V-3…V-7); nonce handling race-safe (V-8 concurrent same-`jti` on two
connections); key rotation works (V-10); complete identity boundary secure
(§Q + §V + §T + §P all passing + DEFINER re-scope).
**The extension install is step 2 ("A1 cryptographic proof") in the sequence;
end-to-end acceptance is the real milestone.** Installation is **not authorized**
and is gated behind the containment design (step 1) so we don't add a privileged
DEFINER verifier on top of an uncontained exposure.

---

## 5. Implementation sequence (adopted, staged, isolated)

1. **Security containment design** — remove blanket notification INSERT + PUBLIC
   EXECUTE *without breaking existing workflows*; prove no legitimate producer
   loses access. (DB + app changes, separately approved.)
2. **A1 cryptographic proof** — validate pgsodium signatures + full Ed25519
   verification in an **isolated test DB** (not production).
3. **Identity boundary** — verifier, nonce lifecycle (§1), revocation,
   transaction-local identity propagation.
4. **Privileged-function remediation** — individually re-scope the 44 DEFINER
   fns per §3 (P0 first).
5. **Notification isolation** — producer-specific authorization; eliminate
   direct application queue writes (§2).
6. **Security acceptance** — execute §Q, §V, §T, §P + regression of existing
   workflows. Each step ships with its own approval + test evidence.

**Staging posture (answer to the reviewer's question):** every database change
is developed and tested against a **throwaway copy** of `gate_monitor`
(fresh `pg_dump` + the same PG17.6/pgsodium image) with the §Q/§V/§T/§P suite
run there; only a green isolated run + regression is promoted toward production,
each promotion as a separately-approved migration. No direct migration on the
live DB.

---

## Evidence index (this addendum, all read-only)
- Replay-boundary semantics: probes 1–2 (`current_setting` txn-local revert on
  ROLLBACK; session-value restore) — **VERIFIED**.
- `pg_proc` public SECURITY DEFINER: 44 total, all owner=postgres, all PUBLIC
  EXECUTE, 9 unpinned `search_path`, GUC-trust + write subset identified —
  **VERIFIED**.
- `notification_email_queue` `relacl` / `table_privileges`: gate_app has full
  INSERT today — **VERIFIED**.
- `notification-service.ts` + faculty/admin routes: inline request-role queue
  writer, client-fed recipient/body — **DISCOVERED**.
- pgsodium/libsodium present on PG17.6 image (prior pass) — **VERIFIED**;
  extension NOT installed ⇒ all Model A acceptance is still **UNVERIFIED**.

## Status rollup (addendum)
- **VERIFIED (read-only):** replay-boundary GUC/nonce transaction semantics,
  the 44-DEFINER property matrix, the existing blanket-queue-INSERT exposure.
- **PROPOSED:** the five-case replay design, the producer containment, the
  44-function remediation ordering, the staged isolated-DB implementation
  sequence.
- **UNVERIFIED / RESIDUAL:** pgsodium live behavior, pgsodium parameter types,
  recipient-constraint behavior, every DEFINER re-scope, all of §Q/§V/§T/§P
  (nothing executed).
- **NOT AUTHORIZED / BLOCKED:** extension install, any migration, any DEFINER
  or notification privilege change, any write. Security verification pending.

---

# RLS — A1 Design Corrections (nonce lifecycle + revocation + isolation boundary)

**Companion to the review above.** READ-ONLY. Corrects two A1 ambiguities the
reviewer flagged and finalizes the isolated-environment safety boundary. No
extension install, no SQL write, no migration, no grant/revoke, no build, no
restart, no deploy. Two scratch `CREATE TABLE`/`DROP TABLE` probes were run on
a throwaway `_rr_probe` (dropped) to confirm isolation semantics — these are
evidence probes, not security-schema changes; `gate_monitor` security objects
are untouched.

## 1. NONCE LIFECYCLE — exact verifier contract

The prior wording ("consumed at commit") was ambiguous and is now removed.
The authoritative contract is a **transaction-local authentication state**
(`app.auth_verified`, a txn-local GUC set via `set_config(name,val,true)`),
**not** an ordinary INSERT described as happening "at commit."

### 1.1 Tables (PROPOSED, not yet created)
```
auth_nonce(  jti text primary key,            -- consumed token id
             consumed_at timestamptz default now(),
             txn_xid   xid8 )                -- LSN/xid of the consuming txn (debug)
auth_keys(   kid text primary key,            -- key id (rotation)
             pub bytea,                        -- 32-byte Ed25519 public key
             active_from timestamptz, active_until timestamptz,
             revoked_at timestamptz null )
auth_revoked(jti text primary key, sub uuid, revoked_at timestamptz default now(), reason text)
```

### 1.2 Verifier fn — `gate_verify_auth(token bytea) returns bool`
Runs **inside the caller's open transaction** (the `withTransaction`/
`withOutboxTransaction` block; app default isolation is **READ COMMITTED** —
verified `pg_settings.default_transaction_isolation=read committed` and
`withTransaction` sets no isolation). Contract, in order:
1. **Parse** header + payload + signature from `token`. Reject `alg != 'EdDSA'`
   (pinned) and any `alg='none'`.  (Byte-exact; R-A-PAYLOAD.)
2. **Signature** — `pgsodium.crypto_sign_verify_detached(pub, sig,
   b64url_decode(header)||'.'||b64url_decode(payload))`. Pick `pub` from
   `auth_keys` by `kid` (active, not past `active_until`). **Any failure ⇒
   return false** before touching any other table.
3. **Claims** — `iss`,`aud`,`sub`,`role`,`scope`,`iat`,`exp`,`jti`:
   - `exp < now()` ⇒ false; `iat > now()+60s` ⇒ false;
   - `sub` must exist in `users` and be `ACTIVE` (liveness — closes
     "signed but offboarded");
   - `role`/`scope` within the allowlist for the operation.
4. **Revocation** — `jti NOT IN (SELECT jti FROM auth_revoked)` (fresh read
   under READ COMMITTED — see §2) and `sub NOT IN
   (SELECT sub FROM auth_revoked)`.
5. **Nonce reservation (the actual consume)** —
   `INSERT INTO auth_nonce(jti, txn_xid) VALUES ($jti, txid_current())
   ON CONFLICT (jti) DO NOTHING RETURNING jti;`
   - **RETURNING a row** ⇒ first presentation in this txn ⇒ set
     `set_config('app.auth_verified','1', true)` and **return true**.
   - **`DO NOTHING` (row already present)** ⇒ already consumed by a *committed*
     txn ⇒ **return false** (replay denied).
   The INSERT happens **now, mid-transaction** — *not* "at commit." It is a
   real write that participates in the surrounding txn (so it rolls back with
   it — see 1.4).

### 1.3 How subsequent statements in the SAME transaction reuse context
After the first successful verify, the txn-local GUC `app.auth_verified='1'`
(and, for RLS, `app.current_user_id`/`app.current_role` set txn-locally from
the *verified* `sub`/`role` claims) is readable by every later statement in
that transaction **without re-verifying and without re-consuming** the `jti`.
- **One `jti` = one logical operation.** Multi-statement txns
  (`withOutboxTransaction`: domain write + outbox + audit) all ride on the
  single nonce consumed at the top. No per-statement nonce burn.
- A later statement that needs re-authorization (e.g. a nested sub-request)
  must present its **own distinct `jti`**; it cannot borrow the consumed one.
- **Concurrent txns:** two sessions presenting the same `jti` → both try the
  `ON CONFLICT` INSERT; the PK serializes them, exactly one gets a
  `RETURNING` row, the other gets `DO NOTHING` ⇒ denied. No double-spend.

### 1.4 COMMIT / ROLLBACK
| Outcome | `auth_nonce` row | `app.auth_verified` GUC | Effect on the `jti` |
|---|---|---|---|
| **COMMIT** | persisted | reverts to session value (empty) | **consumed permanently** — a later replay of the same `jti` is denied |
| **ROLLBACK** | reverted (row never committed) | reverts to session value (empty) | **NOT consumed** — the token is reusable on a retry; a failed/aborted op does not burn the `jti` |

**Verified** (probe): a txn-local GUC set inside a rolled-back txn reads
`<empty>` afterward, and a nonce INSERT in the same txn is likewise reverted.
This is exactly the "failed txn = token reusable, not lost" property.

### 1.5 Residual risks (nonce)
- **R-REPLAY-1 (RESIDUAL):** "one `jti` per logical op" only holds if the app
  honors it. Two *independent* operations sharing a `jti` in one long txn
  ride on one nonce — acceptable only if that txn **is** the authorization
  unit. The txn boundary **is** the replay boundary; document it.
- **R-REPLAY-2 (RESIDUAL):** any path that reaches a write **without** calling
  `gate_verify_auth` (a GUC-trusted DEFINER) bypasses the nonce entirely —
  why the §3 DEFINER re-scope and §Q/Q-6 are mandatory; the nonce only
  protects verifier-mediated paths.

## 2. REVOCATION semantics under each isolation level

**Verified app default: READ COMMITTED** (`pg_settings` + `withTransaction`
sets no isolation). The supported guarantee is therefore:

| Isolation | Revocation visibility | Supported guarantee |
|---|---|---|
| **READ COMMITTED** (app default) | Each statement takes a **fresh snapshot**; a revocation committed by another session is visible to the **next** statement. | **Effective at next operation.** Not instantaneous mid-txn: statements already executed before the revocation committed keep their result. This is the only level the app runs, so **this is the supported guarantee.** |
| **REPEATABLE READ** | Snapshot fixed at the txn's **first read** (probe: a late commit is *not* visible to a later read in the same RR txn — the RR re-read returned the pre-commit count). | A revocation committed **after** the txn's snapshot is **NOT** enforced for that txn; it takes effect at the **next** txn. **We do NOT claim immediate revocation under RR** — an in-flight RR txn's snapshot can retain the pre-revocation state. |
| **SERIALIZABLE** | Same snapshot rule as RR; additionally the whole txn may abort on a serialization anomaly. | No better than RR for revocation visibility; an aborted txn re-runs and then sees the revocation. |

**The supported, documented guarantee:** *revocation is effective at the next
operation / next transaction at READ COMMITTED; it is NOT guaranteed
immediately inside an already-running REPEATABLE READ / SERIALIZABLE
transaction whose snapshot was taken before the revocation committed.* Because
the app is READ COMMITTED, **in practice revocation is effective at the next
statement**, and every verifier call re-reads `auth_revoked` freshly, so a
revoked `jti`/`sub` fails the **next** verify. No claim of intra-txn
immediacy is made.

**Consequence for `auth_revoked`:** because RC gives a fresh snapshot per
statement, the revocation check in step 4 of `gate_verify_auth` is **always a
fresh read** under the app's isolation — no stale-snapshot hole on the normal
path. The stale-snapshot case only matters if a caller *upgrades* to RR/SER;
that upgrade is **out of scope and not recommended** (it would *weaken*
revocation latency), and if ever adopted the revocation guarantee in §2 must be
re-stated per that level.

## 3. Isolated-environment safety boundary (final)

The isolated test environment (sequence step 2, "A1 cryptographic proof") is
bounded as follows — all enforced at setup, verified before any acceptance run:

| Boundary | Rule |
|---|---|
| **Data** | **Sanitized `pg_dump` only** — production schema + structure, but user/PII rows replaced or removed; no production row-level data. |
| **Credentials / secrets** | **No production credentials or secrets** in the isolated env; it uses local test-only roles/passwords. No KMS signing key; a throwaway Ed25519 keypair generated in-env. |
| **Email / webhook delivery** | **No external delivery** — the `notification_email_queue` worker is not run against real transports; enqueues stay in the local queue table only. |
| **Connection strings** | **No production connection strings** — only the local isolated PG endpoint. |
| **Shared mutable storage** | **None** — the isolated env shares no volume with production; separate PG instance + separate files. |
| **Migration target** | **No accidental production target** — migrations/`pgsodium` install run only against the isolated DB; a guard (DB-name allowlist + no prod DSN in env) makes a prod run structurally impossible. |

**Pre-migration check (before any `CREATE EXTENSION pgsodium` in the isolated
env):** assert `current_database()` is the isolated name, the env has no prod
DSN, no prod secrets, and no shared volume — if any check fails, the run
aborts. This makes "no accidental production migration target" a **gate, not
a hope**.

## 4. Corrected acceptance tests (nonce + revocation)

Adds to §V in the test plan; all rolled-back / isolated-env only.

**N-1 (first consume):** new `jti`, valid token, verifier returns **t**,
`auth_nonce` gains a row, `app.auth_verified` set txn-locally.
**N-2 (reuse within txn):** second statement in the *same* txn reads
`app.auth_verified='1'` **without** a second `auth_nonce` insert.
**N-3 (replay, committed):** same `jti` in a *new* txn → `ON CONFLICT` no-op →
verifier **f**.
**N-4 (rollback):** txn that ROLLS BACK → `auth_nonce` row reverted; the same
`jti` **re-accepted** on a fresh txn (token reusable, not lost). **VERIFIED**
GUC-rollback semantics underpin this.
**N-5 (concurrent):** two connections, same `jti` simultaneously → exactly one
commits the nonce, the other is **denied**.
**R-1 (RC revocation latency):** txn A (RC) reads OK; another session commits
a revocation of A's `sub`; A's **next** statement's revocation check **fails**
(immediate under RC). **R-2 (RR revocation):** txn B (RR, snapshot taken
before the revocation) keeps its pre-revocation read through the txn; the
revocation applies only to B's **next** txn. (Documents the non-guarantee —
matches §2.)
**R-3 (jti revocation):** a committed `auth_revoked(jti)` ⇒ verifier **f**
even with a valid signature and unexpired claims.

## Status rollup (corrections)
- **VERIFIED (read-only):** app isolation = READ COMMITTED (`pg_settings`);
  txn-local GUC reverts on ROLLBACK; RR snapshot is fixed at first read (probe
  — a late commit is invisible to a same-txn re-read); the scratch
  `_rr_probe` was dropped (cleanup only).
- **PROPOSED:** the full `gate_verify_auth` contract, `auth_nonce`/`auth_keys`/
  `auth_revoked` schema, the txn-local `app.auth_verified` state, the
  per-isolation revocation guarantees, and the isolated-env safety boundary.
- **UNVERIFIED:** pgsodium live behavior (extension not installed) — N-1…N-5,
  R-1…R-3 are **PROPOSED** until run in the isolated env.
- **NOT AUTHORIZED / BLOCKED:** extension install, any migration, any DEFINER /
  notification privilege change, any write. Stopping; awaiting explicit
  authorization.
