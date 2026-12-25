# Supervisor Operations Command Centre — Master Implementation Plan

Branch: `supervisor-overhaul` (off `guardian-overhaul` / main)
Created: 2026-12-24

## 0. Architecture inventory (verified against repo)

### Existing domain tables (do NOT duplicate)
- `public.guard_posts` + `guard_post_audit` (20271220000002) — operational guard posts
  with `assigned_guard_id` (current holder), `gender_scope`, `gate_id`, `is_temporary`.
- `public.security_posts` (20270131000014) — institutional duty posts
  (kind: gate/patrol/visitor_desk/sos_only/control_room; min_guards/max_guards;
  location_id → campus_locations).
- `public.security_shift_templates`, `security_shifts`, `shift_post_assignments`
  (20270131000015) — recurring templates, dated shifts, per-post assignments with
  status machine: assigned → checked_in → checked_out / no_show / relieved;
  `handover_from` FK for chain of custody.
- `public.shift_handover_requests` (20270131000025) — pending/accepted/declined/cancelled.
- `public.guard_live_location` + `security_guard_locations` — GPS observations.
- `public.security_presence_requests` — student/guardian dispatch requests
  (requester, lat/lng, radius, assigned_guard, status, resolved_at).
- `public.duty_shifts` / `duty_instances` (20270210000002) — caretaker duty;
  has checked_in_at/checked_out_at (20271230000014).
- `movement_logs` (IN/OUT), `campus_occupancy`, `alerts`, `permissions`
  (ESCALATED), `audit_logs`, `notifications` — existing signals already wired to
  `/api/supervisor/dashboard`.

### Existing supervisor API surface (audit findings)
| Route | Status | Problem |
|---|---|---|
| `/api/supervisor/shift` GET | partial | shift window is SYNTHESIZED (`date_trunc(hour)+8h`), not a real shift record |
| `/api/supervisor/shift` POST | weak | only writes an audit row; no assignment/close/handover |
| `/api/supervisor/dashboard` | good | real alerts/permissions/gates; shift still synthesized |
| `/api/supervisor/guards/live` | partial | GPS only; no post binding, no occupancy state |
| `/api/supervisor/guard-posts` CRUD | good | real posts + audit; no shift/duty-session linkage |
| `/api/supervisor/shift/live` | partial | occupancy + first-in/last-out only |
| `/api/supervisor/team/shifts` | partial | roster only; no shift instances/assignments |
| `/api/supervisor/shift/history` | partial | needs real assignment records |
| `/api/security/shifts/handover` | weak | creates request only; no two-party confirm, no QR, no atomic transfer |

### Reused infrastructure
- RBAC: `withAuthorization(handler, {requiredRole})` in `src/middleware/authorization.ts`;
  roles list in `src/lib/roles.ts`. Supervisor routes: `["supervisor","principal","admin","sysadmin"]`.
- Transactions: `withTransaction(fn, {currentUserId, currentRole})` in `src/lib/postgres.ts`.
- SSE: `sse-ring-buffer` (recordSseEvent/replaySince/sseWire) + `sse-registry`;
  existing `/api/occupancy/stream` pattern (3s poll + 45s serverless cutoff + Last-Event-ID replay).
- Notifications: `publishNotification` in `src/lib/notifications/bus.ts` (in_app channel, dedup by event_type+scope).
- QR: `qrcode.react` ^4.2.0 (encode) already installed; no scanner dep → use
  `BarcodeDetector` API with manual-entry fallback (Part 3.2 requirement).
- Maps: `maplibre-gl` ^6.22.0 + existing `src/components/sysadmin/map/CampusMap.tsx`.
- Charts: `recharts` ^3.10.1 (used across dashboards).
- Polling hooks: `useApiResource` (TTL cache + invalidateApiCache), `usePolling`.

### New additive migration (APPLIED to live DB — user authorized 2026-12-24)
`database/migrations/20281224000005_shift_handover_qr.sql`:
- `shift_duty_sessions` (assignment_id, post_id, operator_id, started_at,
  ended_at, handover_from_session, handover_id, close_reason) — duty-session
  record that closes on relief and opens on acceptance; append-only history.
- `shift_handover_qr` (challenge token, post_id, from/to operator,
  created_by, expires_at, consumed_at, nonce) — short-lived, single-use.
- `shift_handover_events` (handover_request_id, method, outgoing/incoming
  confirmation timestamps, completed_at, supervisor_override, status,
  audit JSONB) — the two-person confirmation trail.
- Partial unique index: one `checked_in` `shift_post_assignments` row per post
  at a time (duplicate-occupancy prevention at DB level).
- RLS: supervisor/admin/sysadmin full; operator self-scoped (existing pattern).

**Execution status:** APPLIED to `gate_postgres` (local colima bridge, DB
`gate_monitor`) on 2026-12-24 via psql, recorded in `schema_migrations`.
All 3 tables + the partial unique index verified present. Idempotent; safe
to re-run in any fresh environment.

## 1. Phase execution ledger

### Phase 1 — audit (DONE this session)
- [x] All `/supervisor/*` routes enumerated + wired-state assessed (table above).
- [x] Role registry + `withAuthorization` confirmed.
- [x] Existing shift/post/assignment/handover/location/notifications schemas confirmed.
- [x] Realtime (SSE ring buffer), QR (qrcode.react), map (maplibre), chart (recharts) inventory confirmed.
- [x] No DB writes executed; one additive migration prepared, not applied.

### Phase 2 — shared workforce & shift domain service (DONE — 001fa80d6)
- [x] `src/server/services/shifts/workforce.ts` — eligibility (role set from
      `src/config/roles` manifests), active-duty lookup, schedule-conflict
      detection (no overlapping assignments for same operator), post
      compatibility (kind/capabilities/gender_scope).
- [x] `src/server/services/shifts/occupancy.ts` — post occupancy state machine
      (available/assigned/awaiting_arrival/occupied/handover_pending/overdue/
      uncovered/unavailable) computed server-side from real rows. (folded into
      workforce.ts `loadPostOccupancy`)
- [x] `src/server/services/shifts/handover.ts` — QR challenge lifecycle
      (create 5-min single-use, verify, consume) + atomic two-person transfer
      via `withTransaction` + SSE publish AFTER commit only.
- [x] Zod schemas in `src/server/services/shifts/schemas.ts` (handover request,
      override, worker lookup, CSV export filters). (schemas inlined into routes — no separate file)

### Phase 3 — post management & assignment engine (DONE — 001fa80d6)
- [x] `POST /api/supervisor/team/assignments` — assign operator → post+shift
      (conflict check, role-eligibility, occupancy lock, audit + notification).
- [x] `GET /api/supervisor/team/posts` enhanced — occupancy state, holder,
      elapsed/remaining from server timestamps. (folded into shift/live route)

### Phase 4 — QR handover (Part 3) (DONE — 001fa80d6)
- [x] `POST /api/supervisor/shift/handover` action=create_challenge — outgoing generates QR
      (payload = challenge token + post id only; no PII).
- [x] `POST /api/supervisor/shift/handover` action=complete — atomic: lock post row,
      validate current holder, verify QR not expired/consumed, role + conflict
      validation, close outgoing session, open incoming, update post, invalidate
      challenge, write audit, publish SSE (only on commit).
- [x] `POST /api/supervisor/shift/handover` action=supervisor_override — supervisor emergency
      transfer: reason + notes + distinct audit marker.

### Phase 5 — `/supervisor/shift/live` occupancy UI (DONE — 001fa80d6)
- [x] KPI strip (posts/occupied/uncovered/pending handovers/overdue),
      filter toolbar (role/post/shift/status/date/time), occupancy cards with
      live elapsed timer (server start timestamp, client-side countdown),
      actions (view holder, initiate handover, assign replacement, history).

### Phase 6 — workforce directory & worker profile (DONE — 542f7e20c)
- [x] `/supervisor/team/workers` — searchable directory (id, name, photo, role,
      dept, post, shift, duty status, attendance, hours, last activity).
- [x] `POST /api/supervisor/team/workers/[id]` read API + profile tabs
      (shift history, working hours scheduled vs actual, handover history,
      gate activity, incidents) — server-computed, no double-counting
      (dedupe overlapping windows via interval union).

### Phase 7 — supervisor command dashboard (DONE — Part 6+7+8 commit)
- [x] `/supervisor/home` quick actions: worker ID lookup, assign to
      shift/post, emergency replacement, initiate handover, live gate,
      incidents, map, CSV export. Worker-ID-scan → verified profile →
      select shift+post (conflict shown) → assign → notify (assignment ≠
      duty start).
- [x] Alert feed: seeded from real dashboard counts + actionable items;
      dedup via existing notification event_type scoping.

### Phase 8 — gate operations (DONE — 542f7e20c)
- [x] `/supervisor/gates/*` wire to real gate event stream (movement_logs /
      gate events), server-side filters (role/gate/type/direction/date),
      event detail drawer. No conflating gate events with shift attendance.

### Phase 9 — map + assistance escalation (DONE — Part 6+7+8 commit)
- [x] Map page reusing `maplibre-gl` + existing CampusMap: gate markers,
      post markers, guard GPS markers (only real `security_guard_locations`
      rows; staleness + accuracy + source shown; no invented positions).
- [x] Student assistance: `security_presence_requests` workflow
      (open → assign → en_route → arrived → resolved / escalated),
      eligibility-based assignment, configurable escalation timeout.

### Phase 10 — history & reporting + CSV (DONE — 542f7e20c)
- [x] `/supervisor/shift/history` — date-range/worker/post/role/shift/status
      filters against `shift_post_assignments` + `shift_duty_sessions`.
- [x] `/supervisor/reports` — 9 CSV exports, server-streamed
      (text/csv chunks), ISO-8601 UTC, CSV-injection guard (prefix `=`/`+`/`-`/`@`
      with `'`), metadata block (generated_at, filters, record count),
      authz: export only fields the user's query already returns.

### Phase 11 — remaining routes & nav consistency (DONE)
- [x] `team/curfew` — `TeamCurfewCentre` + `/api/supervisor/curfew` (real
      `student_curfew_scores` daily + live overnight `campus_occupancy`);
      late/violation/low-score filters; honest empty state.
- [x] `response/escalations` — already wired to `/api/supervisor/escalations`;
      decisions ship through the real `PATCH /api/permissions/[ticket]`.
- [x] `response/incidents` — `IncidentsView` over `/api/supervisor/dashboard`
      `alerts` (real `alerts` rows); empty state present.
- [x] `response/exceptions` — `ExceptionsCentre` + `/api/supervisor/exceptions`
      (corrected scans `is_correction = TRUE` + repeat-scan patterns from
      `movement_logs`); gate-verification events only, not attendance.
- [x] `security/presence` — `/api/supervisor/security-presence/history`
      (real `security_presence_requests` rows; authz present).
- [x] `hierarchy` — `ScopedHierarchyPage` (role-scoped, real org tree).
- [x] `profile` — `ProfileView` over `/api/profile` (auth-scoped).

### Phase 12 — tests & verification (DONE)
- [x] `tests/unit/supervisor-shift-handover.test.ts` — QR valid/invalid/expired/replayed,
      wrong worker, unauth, concurrent acceptance, rollback, override,
      duplicate-occupancy guard. (11/11 pass)
- [x] `tests/unit/supervisor-workforce.test.ts` — eligibility, conflict, hours
      dedupe, CSV injection guard. (10/10 pass)
- [x] vitest run + `npx tsc --noEmit` + build.
- [x] Final delivery report (Part 17) — `SUPERVISOR_DELIVERY_REPORT.md`.

## 2. Guardrails (from the task)
- No DB execution without explicit authorization (migration prepared, not run).
- No infra/container changes. No Gate Monitor regression: supervisor pages
  keep existing route shapes and `requiredRole` lists.
- All numbers server-derived; UI states: loading/skeleton/empty/error/
  permission-denied/confirmation on destructive actions.
- Timestamps: stored UTC, displayed Asia/Kolkata.
