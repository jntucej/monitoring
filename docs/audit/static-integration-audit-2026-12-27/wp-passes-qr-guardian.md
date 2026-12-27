# WP-PASS — Passes/QR/Guardian Static Integration Findings

- Date: 2026-12-27 · Auditor: WP-PASS subagent (static, no-runtime) · Status: COMPLETE
- HEAD at start: `c1d1e9d86 docs: external MCP security implementation evidence report` (parallel session moved HEAD to `ccc0f8a52` during the audit; all line:file anchors were read at start-of-audit commit state)
- Mode: read-only grep/read; no services started, no mutations.
- Scope: passes, tokens, QR, visitor-passes, guardian/parent, leave chain, gate consumption.

## 1. Wiring matrix

| ID | Surface | Handler file:line | Service / tables | Consumers | Status |
|---|---|---|---|---|---|
| W01 | GET/POST /api/passes | src/app/api/passes/route.ts:26/216 (exports 376/383) | Supabase `location_passes` via `createGatePass`/`findGatePasses` (src/lib/db.ts:606/751), `permissions` mirror | my-passes page, admin/operator UIs | WIRED, audit gap on create (F-P2-06) |
| W02 | /api/passes/[passId] GET/PUT | src/app/api/passes/[passId]/route.ts:27/89 (166/173) | `location_passes` + `permissions` sync (db.ts:351/464) | approver UIs | WIRED; hostel-scope enforced |
| W03 | /api/passes/[passId]/action | src/app/api/passes/[passId]/action/route.ts:24 (133) | `approvePass`/`rejectPass`/`escalatePass` (db.ts:351/464/525) | supervisor/caretaker UI | WIRED, audited (db.ts:432/497/556) |
| W04 | /api/passes/[passId]/status | src/app/api/passes/[passId]/status/route.ts:18 (77) | `permission_requests` (NOT `permissions`!), `guardian_relations` (table absent), `movement_logs` | PassLiveTracker | BROKEN: F-P1-02 |
| W05 | /api/passes/[passId]/feedback | src/app/api/passes/[passId]/feedback/route.ts:17 (58) | `pass_feedback` (no migration) | star-rating UI | SILENT LOSS: F-P2-07 |
| W06 | GET /api/qr/me/identity | src/app/api/qr/me/identity/route.ts:6 (16) | `student_qr_salts`, HMAC(MESS_TOKEN_SECRET‖AUTH_JWT_SECRET) via src/lib/student/qr.ts:4-8 | StudentQrCredentials.tsx:67 | WIRED |
| W07 | GET /api/qr/me/rotating | src/app/api/qr/me/rotating/route.ts:22 (46) | `generateQrToken` (src/lib/qr-token.ts:32), 90s TTL | StudentQrCredentials.tsx:92 | WIRED |
| W08 | POST /api/qr/verify | src/app/api/qr/verify/route.ts:9 (32) | `verifyIdentityQr` (student/qr.ts:65), log `student_qr_scan_log` | NO in-repo consumer | ORPHAN: F-P1-04 |
| W09 | GET /api/students/qr-token | src/app/api/students/qr-token/route.ts:18 (69) | `generateQrToken`, ttl clamp 30–300s (line 47-51) | DashboardIdTokens.tsx:40, DigitalIdCard.tsx:37/47 | WIRED |
| W10 | GET/POST /api/gate/verify-pass | src/app/api/gate/verify-pass/route.ts:91/173 (284/289) | `permissions`, `location_passes`, `scan_nonces` (qr-token.ts:70-85) | PassPreview.tsx:137 (GET only); POST = external kiosks | WIRED, open access: F-P2-01 |
| W11 | POST /api/permissions/[ticket]/qr | src/app/api/permissions/[ticket]/qr/route.ts:35 (92) | `permissions`; HMAC 2-seg token, 900s exp (line 74-82) | ActivePassCard.tsx:44, PassQrModal.tsx:51 | WIRED |
| W12 | GET /api/gate/verify-leave-chain | src/app/api/gate/verify-leave-chain/route.ts:23 (77) | `leave_requests` (timestamps only, no window check: line 30-48) | external gate UI; no in-repo consumer | WIRED, gap: F-P1-05 |
| W13 | POST /api/cron/leave-chain | src/app/api/cron/leave-chain/route.ts:22 | `leave_requests`, unsigned "gate_jwt" (123-136) | cron token (requireCronAuth) | WIRED, gaps: F-P1-05/P2-08 |
| W14 | POST /api/cron/expire-passes | src/app/api/cron/expire-passes/route.ts:9 | `permissions`, `location_passes` sweep (48-58), consumption sync (62-70) | cron | WIRED |
| W15 | POST /api/gate/scan | src/app/api/gate/scan/route.ts:31 (127) | `recordScan` (src/server/services/scan/record.ts:537/630-660) + `movement_logs` | operator gate UI | WIRED |
| W16 | /api/visitor-passes POST/GET | src/app/api/visitor-passes/route.ts:26/61 (104/105) | `issueVisitorPass`/`listVisitorPasses` (src/lib/visitor-pass.ts:122/288) → `visitor_passes.location_id`, `location_visitor_token_pools` | operator UI | BROKEN vs schema: F-P0-01 |
| W17 | /api/visitor-passes/validate | src/app/api/visitor-passes/validate/route.ts:12 (114) | ad-hoc `visitor_passes.token` lookup (39-46), roleless | kiosk | DIVERGENT: F-P2-09 |
| W18 | /api/visitor-passes/[passId]/scan | src/app/api/visitor-passes/[passId]/scan/route.ts:23 (95) | `scanVisitorPass` (visitor-pass.ts:400) | gate UI | WIRED (service enforces roles) |
| W19 | /api/visitor-passes/[passId]/photo POST | src/app/api/visitor-passes/[passId]/photo/route.ts:21 (105) | S3 or local disk, gate-scoped (64-72) | gate UI | WIRED |
| W20 | /api/visitor-passes/photo/[...key] GET | src/app/api/visitor-passes/photo/[...key]/route.ts:14 (66) | S3/local; gate-scoped for non-admin (28-36) | UI img tag | WIRED, cache PII: P3 |
| W21 | /api/guardian/verify | src/app/api/guardian/verify/route.ts:16 (66) | `guardian_links` OTP verify (40-53) | guardian UI | GAPS: F-P1-03 |
| W22 | /api/guardian/links/reverify | src/app/api/guardian/links/reverify/route.ts:14 (51) | `student_details.guardian_id` | guardian UI | WIRED (shallow, P3) |
| W23 | /api/student/guardian-link POST/GET | src/app/api/student/guardian-link/route.ts:17/78 (92/98) | `guardian_links` insert + SMS queue (44-66) | student UI | WIRED; dead-end: F-P1-03 |
| W24 | /api/student/leave GET/POST | src/app/api/student/leave/route.ts:60/171 (151/205) | `leave_requests` DRAFT insert (190-196, no expires_at) | student leave page | WIRED; expiry gap: F-P1-05 |
| W25 | /api/warden/leaves POST | src/app/api/warden/leaves/route.ts:109 (195) | DRAFT→WARDEN_APPROVED, scoped (117-138), audited (155-161) | warden UI | WIRED |
| W26 | /api/parent/leave/acknowledge | src/app/api/parent/leave/acknowledge/route.ts:25 (68) | wardIds via `student_details.guardian_id` (17-23); WARDEN_APPROVED→PARENT_ACKNOWLEDGED (48-60), audited | parent UI | WIRED |
| W27 | /api/parent/child-activity | src/app/api/parent/child-activity/route.ts:62 (217) | `guardian_links WHERE parent_id/child_id` (68-71) — columns don't exist | family UI | BROKEN: F-P1-01 |
| W28 | /api/parent/now, /weekly-digest | src/app/api/parent/now/route.ts:27, weekly-digest/route.ts:45 | `student_details.guardian_id` / linked persons | family UI | WIRED |
| W29 | /api/admin/visitors/[id] | src/app/api/admin/visitors/[id]/route.ts:26/84 (136/137) | `visitor_logs`; JWT `generateQrToken` on approve (123) | admin approval UI | WIRED; audit gap P3 |
| W30 | /api/admin/passes GET/POST | src/app/api/admin/passes/route.ts:23/30 (40/41) | `public.passes` (schema.sql:1485) | admin UI | POST un-audited: F-P2-06 |
| W31 | /api/operator/passes/batch-verify | src/app/api/operator/passes/batch-verify/route.ts:13 (54) | `public.passes` queried on `p.code`/`p.expires_at` (24-27) — columns don't exist | operator UI | BROKEN: F-P1-06 |
| W32 | /api/me/passes | src/app/api/me/passes/route.ts:12 (26) | `permissions` self-scoped | /my-passes page | WIRED |
| W33 | /api/hostel/passes (GET dir only) | src/app/api/hostel/passes/action/route.ts | 5-step `location_passes` chain driver | hostel UI | GET route file ABSENT (P3) |
| W34 | /api/supervisor/visitors/overstay | src/app/api/supervisor/visitors/overstay/route.ts:14 (45) | `visitor_logs` only — not `visitor_passes` | supervisor UI | GAP: F-P2-10 |

## 2. Master chain trace + multi-user flows

### 2.1 Gate-pass chain (location_passes / permissions)
1. Create: POST /api/passes → `handlePost` (passes/route.ts:216) → role/owner check (257-286) → `createGatePass` (db.ts:606, Supabase `location_passes` + `permissions` mirror, no audit) → optional GATE_PASS case (route.ts:323-355, swallows errors).
2. Approve: PUT /api/passes/[passId] (route.ts:89, roles admin/sysadmin/principal, hostel-scope 132-149) or POST .../action (action/route.ts:24, +operator/supervisor/caretaker, 74-91) → `approvePass` (db.ts:351) flips `location_passes.final_status` and mirrors `permissions` (db.ts:412-457, non-fatal catches).
3. Token issue: GET /api/permissions/[ticket]/qr (route.ts:35) — 2-seg HMAC token `payload.sig`, exp=issue+900s (74-82), shown as `mycampus:pass:` QR (ActivePassCard.tsx:44).
4. Pre-scan check: operator UI GET /api/gate/verify-pass?roll&reason (route.ts:91) → modern `permissions` (107-120: APPROVED, unused, NOW() window) → legacy `location_passes` fallback (123-138).
5. Token verify: POST /api/gate/verify-pass {token} (route.ts:173): 3-seg → `validateQrToken` (qr-token.ts:56: HS256 + `scan_nonces` jti replay guard 70-85) → user ACTIVE check (187-193); 2-seg → HMAC re-check (163-171, 215) + ticket row checks (229-259: status/used_at/window). **No jti/nonce check for 2-seg** (F-P2-02).
6. Entry/exit: POST /api/gate/scan → `recordScan` (scan/route.ts:31; record.ts): exit-flow check `validateStudentExitFlow` (record.ts:537, student-exit-flow.ts:96), movement_log insert via RPC (560-584), **consumption: OUT only marks `permissions.used_at`/`used_at_gate`/`used_at_scan` (record.ts:630-660) — matched `location_passes` rows are never marked used** (F-P1-07).
7. Revocation/expiration: POST /api/cron/expire-passes (route.ts:9): PENDING/ESCALATED auto-cancel (15-26), APPROVED+grace auto-expire (29-44), `location_passes` sweep (48-58), consumption sync (62-70). Audit: `PASS_AUTO_EXPIRED` (74-86).
8. Audit: approve/reject/escalate audited (db.ts:432/497/556); scan consumption `PASS_CONSUMED_ON_SCAN` (record.ts:655); **creation not audited** (F-P2-06).

### 2.2 Leave chain (multi-user: student → warden → parent → gate)
- Student: POST /api/student/leave → `leave_requests` DRAFT (student/leave/route.ts:190-196, **no `expires_at`**).
- Warden: POST /api/warden/leaves (route.ts:109) → DRAFT→WARDEN_APPROVED, block+gender scoped (124-138), audited (155-161).
- Parent: POST /api/parent/leave/acknowledge (route.ts:25) → ward check via `student_details.guardian_id` (17-23), WARDEN_APPROVED→PARENT_ACKNOWLEDGED (48-60), audited (61-64).
- Cron: /api/cron/leave-chain (route.ts:22) → PARENT_ACKNOWLEDGED→GATE_ISSUED with unsigned JSON `gate_jwt` (123-136); auto-expiry (34-40) **dead for student-created rows** (F-P1-05).
- Gate: GET /api/gate/verify-leave-chain (route.ts:23) checks the three timestamps + gate_jwt presence (30-62) — **never checks `to_ts` against now** (F-P1-05). Referenced override path `/api/supervisor/gate-exceptions` (comment line 13) does not exist (route name is `supervisor/exceptions`, which lists corrections, not leave overrides — F-P2-11).

### 2.3 Visitor day-pass flow (registration → pass → entry → exit)
- Register/request: /api/visitors + /api/visitors/me/check-in (visitor/registration/page.tsx:67) → `visitor_logs`; admin approve POST /api/admin/visitors/[id] (route.ts:84) → status active + one-shot 900s JWT `qrToken` (120-127, **not persisted, not invalidated on re-issue**).
- Day-pass: POST /api/visitor-passes (route.ts:26) → `issueVisitorPass` (visitor-pass.ts:122): role+gate checks (126-149), token-pool cap (166-186), `VPASS-<uuid32>` token (161), insert (189-216), audit (261-275).
- Validate: POST /api/visitor-passes/validate (route.ts:39-77) — roleless, ad-hoc, PII-in-response (F-P2-09); service twin `validateVisitorPassToken` (visitor-pass.ts:335) has role+gate checks but is NOT what the route calls.
- Scan/exit: POST /api/visitor-passes/[passId]/scan (route.ts:52) → `scanVisitorPass` (visitor-pass.ts:400): movement_log with visitor_name/visitor_pass_id (444-461), use-consumption + status transitions (464-491), audit (510-523). Dead code: raw-id fallback (414-428) unreachable because the token lookup above it throws NotFound first.

### 2.4 Guardian relationship flow
- Authoritative mapping: `student_details.guardian_id` (set by /api/parents/link (route.ts:11, admin/sysadmin only) and admin import routes).
- OTP flow: POST /api/student/guardian-link (route.ts:17) inserts `guardian_links` + SMS OTP (44-66) → POST /api/guardian/verify (route.ts:16) sets `verification_status='verified'` (45-54). **Nothing ever promotes a verified link into `student_details.guardian_id`** → verified guardians remain invisible to `getParentChildren`/acknowledge/pass-creation (F-P1-03).
- Consumer divergence: parent/child-activity queries `guardian_links(parent_id, child_id)` (route.ts:68-71) — columns absent (table has `student_id`, 20261022000000_complaints_master.sql:271-290); passes/[passId]/status queries `guardian_relations` (route.ts:48-56) — table defined in no migration.

## 3. Findings

### P0 (0)
None confirmed; the visitor_passes column drift (F-P1-01 below) is the closest and is graded P1 pending runtime confirmation against a live DB.

### P1

**F-P1-01 | P1 | UNVERIFIED | visitor-passes code targets `location_id`/`location_visitor_token_pools`; final schema keeps `gate_id`**
- Evidence: src/lib/visitor-pass.ts:192 (`INSERT ... location_id`), :298-309 (`vp.location_id`), :369-374 (gate check), :223-232 (pool upsert on `location_visitor_token_pools`). Migrations: 20280101000001_visitor_day_pass_system.sql:38 (`gate_id UUID ... REFERENCES gates`), 20280120000001_rename_gates_to_locations.sql:49-70 renames 18 tables/columns — `visitor_passes` absent; grep of all 478 migrations: no `ALTER TABLE public.visitor_passes RENAME COLUMN`. `visitor_passes` also absent from database/schema.sql (grep: 0 hits). The 20280101 RLS policy `vp_select_staff` (line 126-135) still references `users.gate_id`, which the same rename turned into `users.location_id` → policy expression is stale.
- Expected: visitor-day-pass issue/list/validate/scan/token-pool all resolve on one consistent column name matching the migrations' final state.
- Observed: every service query in visitor-pass.ts references columns that the migration chain never created on `visitor_passes`.
- Impact: entire visitor day-pass subsystem fails at the SQL layer on any install built from these migrations; RLS policy evaluation may also error for app roles.
- Recommended correction: add migration `ALTER TABLE public.visitor_passes RENAME COLUMN gate_id TO location_id;` (+ pool/RLS policy fixups), re-assert final state in schema.sql; or switch code back to `gate_id`. Verify at runtime first.

**F-P1-02 | P1 | BROKEN | parent/child-activity queries `guardian_links` columns that do not exist**
- Evidence: src/app/api/parent/child-activity/route.ts:68-71 (`SELECT child_id::text FROM guardian_links WHERE parent_id = $1 AND child_id = $2`); table DDL in 20261022000000_complaints_master.sql:271-290 has `student_id`, no `parent_id`/`child_id`.
- Expected: guardian scope check against the relationship actually used by the rest of the system (`student_details.guardian_id`).
- Observed: 500 "column parent_id does not exist" for every parent/guardian call; feature dead.
- Impact: guardian activity review (gate log, hours, heatmap) unusable; not an IDOR (fails closed) but the intended parent/child guard is absent.
- Recommended correction: scope via `student_details.guardian_id = auth.userId` (same source as W25/W26/W28) or add the missing columns + backfill.

**F-P1-03 | P1 | BROKEN | verified guardian_links never promote to `student_details.guardian_id`; verify endpoint has no OTP expiry and no link ownership**
- Evidence: src/app/api/guardian/verify/route.ts:45-54 sets only `guardian_links.verification_status`; grep shows no writer copying into `student_details.guardian_id` except admin `linkParentToStudent` (src/lib/db.ts:2832-2880, exposed at /api/parents/link admin-only). `verification_sent_at` is SELECTed (route.ts:31) but never compared (OTP valid indefinitely; SMS text claims "15 minutes" — student/guardian-link/route.ts:65). Any role in [guardian,parent,admin,sysadmin] may verify any `linkId` given the OTP (47-53); OTP hash compared with `!==` (line 41).
- Expected: verify requires the link's own OTP within a TTL, binds the verifying user to the link (phone-last4 match or guardian account ownership), and on success promotes the link into the mapping the rest of the system reads.
- Observed: OTPs never expire; unowned links can be verified; a verified guardian still cannot acknowledge leaves (acknowledge checks `student_details.guardian_id`, parent/leave/acknowledge/route.ts:17-23) or create passes (passes/route.ts:273-280 via `getParentChildren`).
- Impact: the multi-user leave chain is unreachable for OTP-linked guardians; unlimited OTP replay window; link-hijack surface (any of 4 roles + linkId + OTP).
- Recommended correction: add TTL check (`verification_sent_at + 15min`), require `auth.userId` match against link (e.g. link a guardian user id), promote into `student_details.guardian_id` transactionally, use `timingSafeEqual` for hash compare.

**F-P1-04 | P1 | ORPHAN | two divergent QR verifier logics: static `ID|roll|sig` (qr/verify) vs JWT/HMAC (gate/verify-pass)**
- Evidence: /api/qr/verify (route.ts:9-30) validates only the daily-salt HMAC identity QR from W06 (student/qr.ts:65-109); /api/gate/verify-pass (route.ts:173-279) accepts only 3-seg JWTs and 2-seg HMAC tokens and rejects the static format as "Malformed token" (single segment, line 279). No in-repo consumer of /api/qr/verify (grep). StudentQrCredentials.tsx comment claims the scanner verifies via /api/gate/verify-pass (line 9) — false for the identity QR.
- Expected: one canonical token+identity logic shared by qr/verify, gate/verify-pass, and visitor-passes/validate per package brief (divergence = P1).
- Observed: three token shapes (salted static, JWT, 2-seg HMAC, VPASS- opaque) with two verifier implementations; the static identity QR is unverifiable on the gate path, and the UI text contradicts actual behavior.
- Impact: gate kiosks scanning static identity QRs will fail; maintenance hazard — any fix to one verifier silently drifts from the other.
- Recommended correction: fold `verifyIdentityQr` into the gate/verify-pass token dispatcher (or deprecate qr/verify), and add the missing 2-seg replay guard (see P2-02).

**F-P1-05 | P1 | GAP | hostel leave: `expires_at` never set on student-created rows; verify-leave-chain has no window/overstay check**
- Evidence: student/leave/route.ts:190-196 INSERT without `expires_at`; cron/leave-chain/route.ts:34-39 auto-expiry requires `expires_at IS NOT NULL AND expires_at < now()` → never fires for DRAFT rows; verify-leave-chain/route.ts:30-48 filters only by optional fromTs/toTs params and status, and lines 58-74 return `valid:true` purely on the three timestamps being set — a GATE_ISSUED leave whose `to_ts` passed still validates.
- Expected: leave validity bounded by `to_ts` regardless of status; overstay detectable.
- Observed: an acknowledged+issued leave stays gate-valid indefinitely after its window; auto-expiry loop is dead for the common path.
- Impact: overstay of hostel leave passes undetected; gate "chain complete" flag wrong past `to_ts`.
- Recommended correction: set `expires_at = to_ts` on insert (or a DB default/trigger), and add `AND to_ts >= NOW()` (or `expires_at`) to verify-leave-chain's valid computation.

**F-P1-06 | P1 | BROKEN | operator batch-verify reads non-existent `public.passes.code`/`expires_at`**
- Evidence: batch-verify/route.ts:24-27 (`WHERE p.code = $1 AND p.status = 'ACTIVE' AND p.expires_at > now()`); table DDL schema.sql:1485-1497 has `pass_type/status/valid_from/valid_to`, no `code`, no `expires_at`; the only writer (admin/passes/route.ts:33-37) inserts `valid_from/valid_to`, status `'active'` (lowercase).
- Expected: batch-verify matches the table's actual columns and status case.
- Observed: guaranteed SQL error → every call 500; even fixed to `valid_to`, `status='ACTIVE'` (upper) would never match the writer's `'active'`.
- Impact: peak-hour batch gate verification feature dead.
- Recommended correction: query `valid_from/valid_to`, normalize status case, and define how a `public.passes` row gets a verifiable code (or migrate batch-verify to `permissions`/`location_passes`).

### P2

| ID | Title | Evidence | Correction |
|---|---|---|---|
| F-P2-01 | gate/verify-pass GET+POST open to ALL authenticated roles: any user can probe any roll's pass status (GET line 99-148) and verify/drain another user's rotating QR nonce (POST 173-202: `validateQrToken` inserts jti globally) | gate/verify-pass/route.ts:284-289 (GET `auth:"user"`, no `requiredRole`; POST `withMutationGuard` no `requiredRole`) | Add `requiredRole: TIER.OPERATOR`-class to both; scope GET to gate operators |
| F-P2-02 | 2-seg pass token has `jti` but verify never checks it against `scan_nonces` → unlimited replay within 15-min exp (read-only, bounded by `used_at` consumption, so P2 not P1) | qr-token.ts:45 (issuer sets jti), gate/verify-pass/route.ts:204-277 (no nonce insert for 2-seg) | Reuse the nonce insert on `claim.jti` in the 2-seg branch |
| F-P2-03 | legacy `location_passes` matched at exit are never marked used by the scan path → a windowed legacy approved pass authorizes unlimited exits; only the modern `permissions` row is consumed | record.ts:630-660 (UPDATE only on `permissions`), student-exit-flow.ts:182-200 (legacy fallback returns `passId` of the legacy row) | On consumption, mirror to `location_passes.used_at/final_status` (cron only does it post-hoc at 60-min grace, cron/expire-passes/route.ts:62-70) |
| F-P2-04 | exit-flow legacy match: pass with `reason NULL` satisfies ANY pass-required reason (`p.reason !== rawReason` is false when both null); legacy pass with no `from_datetime/to_datetime` is valid forever | student-exit-flow.ts:184-198 | Require reason match when pass has a reason; treat missing window as invalid |
| F-P2-05 | `GET /api/passes` visitor branch queries `parentId=<visitor>` → `getParentChildren` returns [] → visitors can never list "their" passes despite the comment | passes/route.ts:71-74, db.ts:777-790 | Query passes granted to the visitor user explicitly, or drop the branch |
| F-P2-06 | pass/visitor-pass mutation audit asymmetry: `createGatePass` writes no audit; admin/passes POST inserts `'active'` rows with no audit and unvalidated `studentId`; visitor-pass POST/GET routes carry no `requiredRole` at the route layer (service enforces it — acceptable) but no rate limit | db.ts:606-750 (grep: no addAudit in range), admin/passes/route.ts:30-39, visitor-passes/route.ts:104-105 | Add audit writes; validate student FK; add rate limits |
| F-P2-07 | `pass_feedback` table defined in no migration; upsert `ON CONFLICT (pass_id)` assumes a PK on pass_id; all errors swallowed and response still `{success:true}` → silent data loss | passes/[passId]/feedback/route.ts:43-53; grep migrations: 0 hits | Create table + unique constraint, stop returning success on write failure |
| F-P2-08 | cron "gate_jwt" is an unsigned JSON string, not a JWT; nothing in the repo cryptographically verifies `leave_requests.gate_jwt` | cron/leave-chain/route.ts:123-136 (comment "sign a leave-chain JWT" vs `JSON.stringify`) | Sign with QR_TOKEN_SECRET or rename to `gate_token_payload` to stop the misleading name |
| F-P2-09 | visitor-passes/validate: roleless route, divergent ad-hoc validation (no gate scoping, unlike service `validateVisitorPassToken`), response exposes `visitorPhone`+token to any authenticated caller | visitor-passes/validate/route.ts:39-46, 79-98 vs visitor-pass.ts:335-393 | Delegate to `validateVisitorPassToken` with role+gate enforcement; strip PII from response |
| F-P2-10 | overstay flagging covers `visitor_logs` only; `visitor_passes` checked-in-but-not-out beyond `valid_until` is never flagged | supervisor/visitors/overstay/route.ts:25-31 (visitor_logs only) | Union `visitor_passes` (status active, valid_until < now, checked_out_at IS NULL) into the query |
| F-P2-11 | gate/verify-leave-chain comment promises a Supervisor override at `/api/supervisor/gate-exceptions`; that route doesn't exist (`supervisor/exceptions` lists corrections only) | gate/verify-leave-chain/route.ts:12-13 vs src/app/api/supervisor/exceptions/route.ts:14-40 | Implement the override route with audit reason, or fix the doc |
| F-P2-12 | student POST /api/passes compares `profile.unique_id !== roll` without case normalization → a student whose roll case differs (UI sends lowercase) gets 403 | passes/route.ts:259-270 | Compare `.toUpperCase()` |

### P3 (compact)

- scan_nonces grows unbounded; no prune (qr-token.ts:72; index at 20261025000000_scan_nonces.sql:8).
- visitor photo GET sets `Cache-Control: public, max-age=86400` on PII (visitor-passes/photo/[...key]/route.ts:62).
- admin/visitors/[id] approve re-issues a fresh 900s JWT per call with no persistence/invalidation; 'deny' writes `status='completed'`; neither action audits (admin/visitors/[id]/route.ts:112-134).
- `GET /api/student/guardian` & `/api/students/me/guardian` have no `requiredRole`; handler self-scopes (student/guardian/route.ts:11) but `students/me/guardian` exposes the guardian's email+phone to any authenticated user who has a `student_details` row (route.ts:23-40).
- guardian/links/reverify "re-verifies" only status=ACTIVE of both parties, no 2nd factor (guardian/links/reverify/route.ts:36-40) — comment overstates.
- `hostel/passes` directory has only `action/` — GET /api/hostel/passes 404s (no route file).
- 2-seg verify returns `type:"pass"` roll from DB but doesn't cross-check `claim.sub` against the permission's `student_user_id` (gate/verify-pass/route.ts:239-247); safe today only because tokens are server-issued.
- OTP brute-force budget: 5/min per guardian at /api/guardian/verify against a 6-digit OTP (100k space) — slow but unbounded attempts with many linkIds; add lockout + TTL (covers F-P1-03 fix).
- `visitor_passes`/`location_visitor_token_pools` absent from schema.sql (consolidation drift, part of F-P1-01).

## 4. Theoretical test cases

| TC | Scenario | Actor/role | Preconditions | Expected API behavior | Expected DB change | Downstream effect | Static evidence | Runtime |
|---|---|---|---|---|---|---|---|---|
| TC-PASS-01 | Student creates gate pass for own roll | student | user active, unique_id set | 200, pass PENDING | location_passes + permissions mirror rows | Approver queue shows ticket | passes/route.ts:216-361 | no |
| TC-PASS-02 | Student creates pass for another's roll | student | roll ≠ own unique_id | 403 FORBIDDEN | none | none | route.ts:257-270 | no |
| TC-PASS-03 | Parent creates pass for non-linked child | parent | child roll ∉ getParentChildren | 403 | none | none | route.ts:271-280 | no |
| TC-PASS-04 | Principal approves in-scope pass | principal (block X) | student in block X | 200; final_status APPROVED | location_passes + permissions flip | ticket QR issuable | [passId]/route.ts:89-156 | no |
| TC-PASS-05 | Caretaker approves pass for other block | caretaker | scope excludes student | 403 FORBIDDEN_HOSTEL_SCOPE | none | no SoD bypass | [passId]/action/route.ts:74-91 | no |
| TC-PASS-06 | Issue QR for APPROVED unused ticket | student owner | ticket APPROVED, unused, in window | 200 token, exp 900s | none | gate verify returns valid | permissions/[ticket]/qr/route.ts:59-82 | no |
| TC-PASS-07 | Gate scans rotating JWT twice (replay) | operator | token jti T1 scanned | 1st 200; 2nd 401 replayed | scan_nonces row for T1 | 2nd gate attempt blocked | qr-token.ts:70-78 | no |
| TC-PASS-08 | 2-seg pass token replay within window | operator | valid 2-seg token | both calls 200 (no nonce check) | none | unbounded "valid" reads; actual entry still gated by used_at at scan | gate/verify-pass/route.ts:204-277 | no |
| TC-PASS-09 | Any authenticated user drains another's nonce | visitor | target's fresh rotating token | POST verify-pass 200 (attacker), target's own scan 401 | attacker's insert consumes jti | DoS of target's gate access | verify-pass POST no role (289); qr-token.ts:72 | no |
| TC-PASS-10 | OUT scan with home_out + approved modern pass | operator | permissions APPROVED window | 200; pass consumed | permissions.used_at set | subsequent scans NO_GATE_PASS | record.ts:630-660 | no |
| TC-PASS-11 | OUT scan with only legacy location_passes approved | operator | legacy row final_status APPROVED | scan allowed; legacy row NOT marked used | location_passes unchanged | unlimited re-entries while window open | student-exit-flow.ts:182-215; record.ts (no legacy update) | no |
| TC-PASS-12 | Student leave DRAFT → warden → parent → gate chain | student/warden/parent/operator | linked via student_details.guardian_id | DRAFT→WARDEN_APPROVED→PARENT_ACKNOWLEDGED→(cron) GATE_ISSUED; verify-leave-chain valid:true only when all 3 stamps set | leave_requests stamps | gate accepts chain | warden/leaves:143-153; parent/leave/acknowledge:53-60; cron:119-138; verify:30-74 | no |
| TC-PASS-13 | Same chain with OTP-linked guardian only | guardian (verified via OTP) | guardian_links verified, no student_details row | acknowledge 403 (not a ward) | none | chain stuck at WARDEN_APPROVED | acknowledge:17-47 vs verify:45-54 | no |
| TC-PASS-14 | Expired leave still validates at gate | operator | GATE_ISSUED, to_ts 3h ago, expires_at NULL | verify-leave-chain valid:true (window unchecked) | none | overstay accepted | verify-leave-chain:30-74 | no |
| TC-PASS-15 | Student issues leave; 30-min cron ticks | student + cron | DRAFT, created 2h/6h ago | low/medium alert rows | alerts inserts; EXPIRED never set | reminders only | cron/leave-chain:60-138 | no |
| TC-PASS-16 | Parent requests child-activity | parent | linked via student_details | 500 (unknown columns) | none | feature dead | child-activity:68-71 vs DDL 20261022:271 | no (column error deterministic) |
| TC-PASS-17 | Visitor day-pass issue + scan at own gate | operator (gate G) | pool row exists | 201 pass; scan IN/OUT 200, movement_log w/ visitor_pass_id | visitor_passes row + pool counter; movement_logs insert | use-cap + completion | visitor-pass.ts:122-277, 400-526 — **but see F-P1-01 column mismatch** | YES (schema-dependent) |
| TC-PASS-18 | Operator scans pass at foreign gate | operator (gate A) | pass issued at gate B | 403 VISITOR_PASS_WRONG_GATE | none | none | visitor-pass.ts:358-374 | no |
| TC-PASS-19 | Any authenticated user validates visitor token + reads phone | student | active VPASS token | 200 with visitorPhone+token | none | PII exposure | visitor-passes/validate:39-98 (no role) | no |
| TC-PASS-20 | Batch-verify codes at peak | operator | public.passes row created by admin | 500 (unknown columns p.code/p.expires_at) | none | batch verify dead | batch-verify:24-27 vs schema.sql:1485 | no |

## 5. RUNTIME_REQUIRED backlog
1. Confirm F-P1-01 against a live DB: `SELECT column_name FROM information_schema.columns WHERE table_name='visitor_passes'` (gate_id vs location_id) and `SELECT * FROM location_visitor_token_pools LIMIT 1`; exercise visitor-passes POST→validate→scan end-to-end.
2. Confirm RLS behavior of `vp_select_staff` under an app role post-rename (policy subquery references `users.gate_id`).
3. Reproduce batch-verify 500 (TC-PASS-20) — deterministic from DDL but needs one live call.
4. Confirm `pass_feedback` absence (`\dt pass_feedback`) and whether `ON CONFLICT (pass_id)` ever matched a constraint.
5. Verify `permission_requests` vs `permissions` split: passes/[passId]/status reads `permission_requests` — confirm which table the UI's pass ids actually live in.
6. Measure 2-seg token replay window behavior (TC-PASS-08/09) including nonce-drain across two gate clients.
7. Confirm legacy `location_passes` never marked used on scan (TC-PASS-11) by observing used_at after an OUT scan.
8. Overstay: check whether any nightly job outside this package flags `visitor_passes` overruns (W34 only found `visitor_logs`).
9. Cron token check: is /api/cron/leave-chain actually scheduled (requireCronAuth + cron-auth config).

## 6. NOT_INSPECTED (within package) + why
- `src/app/api/hostel/passes` GET route: file absent (only `action/` inspected); 5-step legacy chain driver read partially (header + action semantics only, not full transition table).
- `visitor/registration` → `/api/visitors` + `/api/visitors/me/check-in|check-out` internals (visitor_logs subsystem): only the admin approval + overstay edges inspected; freeze/watchlist/pre-register routes untouched.
- `supervisor/visitors/{watchlist,pre-register}` and `analytics/visitors`: out of WP-PASS control surface.
- RLS policies on `permissions`, `location_passes`, `leave_requests`: not read in full; findings rely on app-layer scoping only.
- UI pages `family/passes`, `student/gate-pass`, `operator/pass-verification`: API-wiring checked via grep only, no component-level review.
- `mess/my-qr` (mess token `MESS|...` mentioned in qr/me/rotating comment): different package (meal tokens).
- `cron-auth` internals (`requireCronAuth`): assumed token-checked; not read.
