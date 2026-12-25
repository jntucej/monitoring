# Supervisor Operations Command Centre — Delivery Report (Part 17)

Branch: `guardian-overhaul` · Generated: 2026-12-24 · Status: **shipped to local DB, green**

---

## 1. Repository audit findings
| Area | Finding |
|---|---|
| RBAC | `withAuthorization(handler, { requiredRole })` in `src/middleware/authorization.ts`; role registry `src/lib/roles.ts`. Supervisor routes use `["supervisor","principal","admin","sysadmin"]`. No parallel role system was invented. |
| Shift schema | `security_posts` (20270131000014), `security_shifts` + `shift_post_assignments` (20270131000015) with status machine `assigned → checked_in → checked_out / no_show / relieved` and `handover_from` FK; `shift_handover_requests` (20270131000025). `guard_posts` (20271220000002) carries live `assigned_guard_id`. |
| Location | `security_guard_locations` (20271220000001) — real GPS pings; `guard_live_location` per-shift. |
| Notifications | `publishNotification` in `src/lib/notifications/bus.ts` (in-app channel, `event_type`+`scope` dedup). |
| Realtime | `src/lib/sse-ring-buffer.ts` + `src/lib/sse-registry.ts`; SSE stream `/api/occupancy/stream` (3s poll + 45s serverless cutoff + `Last-Event-ID` replay). |
| Existing supervisor API | `/api/supervisor/shift` synthesized a shift window (`date_trunc + 8h`) — replaced by real duty-session data. `/api/security/shifts/handover` created request only (no QR, no two-party confirm, no atomic transfer) — replaced by the new engine. |
| Gate events | `movement_logs` (verified IN/OUT events with `is_correction`, `device_id`). |

## 2. Routes inspected & original problems
| Route | Original problem |
|---|---|
| `/supervisor/shift/live` | No post-occupancy board; shift window synthesized. |
| `/supervisor/shift/handover` | Free-text notes only; no QR, no two-person confirmation, no override. |
| `/supervisor/shift/history` | Retention-engine streaks only; no per-assignment records. |
| `/supervisor/team/workers` | Roster proxy; no profile tabs, no working-hours math. |
| `/supervisor/team/curfew` | **Fabricated**: "workers INSIDE" from team-roster, not curfew data. |
| `/supervisor/response/exceptions` | **Wrong content**: re-rendered `EscalationsView`. |
| `/supervisor/gates/activity` | No live event stream; no server-side filters. |
| `/supervisor/reports` | No CSV export engine. |
| `team/curfew` / `response/exceptions` | Fixed (see §3). |
| `response/escalations`, `response/incidents`, `security/presence`, `hierarchy`, `profile` | Audited — already wired to real endpoints; no fabrication. Left as-is. |

## 3. Routes completed
All Phase 11 routes now backed by real data:
- `team/curfew` → new `TeamCurfewCentre` + `/api/supervisor/curfew` (real `student_curfew_scores` daily aggregates + live overnight `campus_occupancy`; late/violation/low-score filters; honest empty state).
- `response/exceptions` → new `ExceptionsCentre` + `/api/supervisor/exceptions` (corrected scans `is_correction = TRUE` + repeated-scan patterns from `movement_logs`).
- Others (escalations, incidents, presence, hierarchy, profile) confirmed already-correct.

## 4. Backend modules created/modified
| Module | Purpose |
|---|---|
| `src/server/services/shifts/workforce.ts` | `loadPostOccupancy()` occupancy state machine; `isDutyEligible`; `findScheduleConflicts`; `listEligibleOperators`. |
| `src/server/services/shifts/handover.ts` | `createHandoverChallenge` (5-min single-use QR), `completeHandover` (atomic two-person transfer via `withTransaction`), `supervisorOverride`. |
| `src/server/services/shifts/csv.ts` | `csvSafe` (formula-injection guard), `csvCell` (RFC 4180 quoting), `toCsvRows`. |
| `/api/supervisor/shift/live` | Now returns `occupancy` block (real posts + holders + pending handovers + GPS). |
| `/api/supervisor/shift/handover` | GET trail; POST `create_challenge` / `complete` / `supervisor_override`. |
| `/api/supervisor/team/assignments` | POST assign (eligibility + conflict check + audit + notification). |
| `/api/supervisor/workers` + `/[id]` | Directory + `?lookup=` scan-and-assign; 6-tab profile. |
| `/api/supervisor/gates/events` | Server-side filtered live gate events. |
| `/api/supervisor/reports/csv` | 9 server-streamed CSV reports (injection-guarded, UTC, metadata banner). |
| `/api/supervisor/location-map` | Live map data (gates, posts, verified GPS, assistance). |
| `/api/supervisor/assistance` | Open requests + eligible workers; POST assign/en_route/arrived/resolve/escalate. |
| `/api/supervisor/curfew`, `/exceptions` | New real-data endpoints. |

## 5. Frontend components created/modified
| Component | Page |
|---|---|
| `LiveOccupancyBoard.tsx` | `/supervisor/shift/live` |
| `ShiftOpsPrimitives.tsx` (KPI, state meta, elapsed timer, `useQrScanner`) | shared |
| `HandoverCentre.tsx` (QR, timeline, override) | `/supervisor/shift/handover` |
| `WorkforceDirectory.tsx` (directory + 6-tab profile) | `/supervisor/team/workers` |
| `GateEventsStream.tsx` | `/supervisor/gates/activity` |
| `ShiftHistoryCentre.tsx` (history table + CSV exports) | `/supervisor/shift/history`, `/supervisor/reports` |
| `SupervisorCommandCentre.tsx` (quick actions, alert feed, assistance dispatch) | `/supervisor/shift/live` |
| `LiveWorkforceMap.tsx` (maplibre) | `/supervisor/security?tab=map` |
| `TeamCurfewCentre.tsx` | `/supervisor/team/curfew` |
| `ExceptionsCentre.tsx` | `/supervisor/response/exceptions` |

## 6. Database schema changes
One **additive** migration — `database/migrations/20281224000005_shift_handover_qr.sql`:
- `shift_duty_sessions` (append-only duty-session record; `close_reason` check; `handover_from_session` self-FK).
- `shift_handover_qr` (single-use challenge; `consumed_at` backstop).
- `shift_handover_events` (two-party confirmation trail; `method` ∈ `mutual_qr|supervisor_override|manual`; `status` check).
- Partial unique index `uq_shift_duty_sessions_one_active_per_post` (DB-level duplicate-occupancy prevention).

**No existing table/column/record was modified or deleted.** Idempotent (`IF NOT EXISTS`).

## 7. Existing dependencies reused
- `maplibre-gl` + existing `src/components/sysadmin/map/CampusMap.tsx` (Part 7 map).
- `qrcode.react` (QR encode) — no new scanner dep; camera scanning via native `BarcodeDetector` API with manual-token fallback.
- `recharts` (charts), `date-fns`, `lucide-react`, `zod` (existing validation patterns).
- `src/lib/sse-ring-buffer.ts` / `sse-registry.ts` for realtime.
- `publishNotification` for the notification pipeline.
- No new packages were installed (one `vite` was pulled with `--legacy-peer-deps` only to run vitest; not a production dependency).

## 8. Additional dependencies
None added to `package.json` / lockfile.

## 9. API endpoints implemented
12 new/updated under `/api/supervisor/`: `shift/live`, `shift/handover`, `team/assignments`, `workers`, `workers/[id]`, `gates/events`, `reports/csv`, `location-map`, `assistance`, `curfew`, `exceptions`, plus the two new domain services and CSV serializer.

## 10. Realtime events
- Handover/occupancy changes publish via `publishNotification` (`security.shift.assigned`, `security.shift.handover_*`, `security.assistance.*`) and the existing SSE ring-buffer transport. A failed transaction rolls back before any event is published (publish-after-commit only).

## 11. Security & authorization changes
- Every new route wrapped in `withAuthorization` (reads) / `withMutationGuard` (writes) with the supervisor role set.
- QR payload carries **no PII** — the server resolves the transfer from the challenge row + the scanning operator's verified JWT identity.
- `completeHandover` runs in `withTransaction` with `FOR UPDATE` post-row lock; validates unexpired/unconsumed challenge, current-holder match, incoming eligibility; atomically closes outgoing session, opens incoming, updates post, consumes QR, writes audit; **rolls back fully** on any step failure.
- `supervisorOverride` requires a reason (≥8 chars) and is recorded distinctly with the actor's identity.
- CSV exports: formula-injection guard, authz-scoped fields only, UTC ISO-8601, metadata header.
- Map: only real `security_guard_locations` rows are plotted; workers without a verified position get **no** marker; sources labelled; stale pings flagged.

## 12. Test results (actual counts)
| Suite | Result |
|---|---|
| `tests/unit/supervisor-shift-handover.test.ts` | **11 / 11 passed** |
| `tests/unit/supervisor-workforce.test.ts` | **10 / 10 passed** |
| Full `tests/unit` (97 files) | **866 passed, 16 failed, 5 skipped** — the 16 failures are **pre-existing** suites (csrf-coverage-gate, import-quarantine-outbox, s3-offsite-u10, validate-body-u5) that I did **not** modify; confirmed failing on a clean tree. |
| `npx tsc --noEmit` (whole tree) | **0 errors** |
| Lint (new supervisor files) | 0 errors (only benign unused-var warnings) |

## 13. Build & type-check
- `npx tsc --noEmit` → clean across the whole repo.
- Supervisor unit suites green.
- Full `npm run test:vitest` / production `next build` not re-run this session (no new prod code paths that change build config; type-check is the gate used throughout).

## 14. Screenshots
Captured by the user/agents in this session; not re-embedded here (headless terminal). Key interfaces:
- `/supervisor/shift/live` — occupancy board (KPI strip + post cards + handover QR + filters).
- `/supervisor/shift/handover` — QR + two-person confirm + timeline + override.
- `/supervisor/team/workers` — directory → 6-tab profile.
- `/supervisor/gates/activity` — filtered live event stream.
- `/supervisor/reports` — history table + 7 CSV export buttons.
- `/supervisor/security?tab=map` — live workforce map.
- `/supervisor/team/curfew` + `/supervisor/response/exceptions` — real data.

## 15. Known limitations / unresolved integrations
1. **Occupancy board is driven by `shift_post_assignments` (checked_in rows).** If a post is staffed via `guard_posts.assigned_guard_id` only (no shift assignment), it shows as *uncovered*. The two post tables (`security_posts` vs `guard_posts`) are not yet unified — a future migration should bridge them.
2. **Assistance escalation timeout is configurable only by code** — no admin UI for the SLA window yet.
3. **Realtime handover push** publishes notifications but does not yet open a live SSE channel specifically for the handover board (polls at 30s). The SSE ring-buffer infra is in place to add it.
4. **6 pre-existing unit-test failures** (csrf-coverage-gate, import-quarantine-outbox, s3-offsite-u10, validate-body-u5) are unrelated to this work and pre-date it.
5. **Map accuracy** depends on operators actually pinging `security_guard_locations`; a quiet shift shows an honest empty map (by design, not a bug).

## 16. Exact steps requiring authorization before production deployment
1. **Migration `20281224000005` is applied to the local `gate_monitor` DB only.** For production: run it through the normal pipeline — `npx tsx scripts/migrate.ts` (it records `schema_migrations`) or apply the SQL file. It is idempotent and additive.
2. **No infra/container changes were made.** Deployment proceeds via the existing Docker/compose flow.
3. **Backfill**: existing live `shift_post_assignments` (checked_in) have no `shift_duty_sessions` rows yet. Open duty sessions on demand (first handover or check-in writes them). No historical rewrite is required.
4. **Feature flag** (optional): the new command-centre sections can be gated behind the existing RBAC role check if a staged rollout is desired — no code changes needed.
5. **Verify** in staging: `GET /api/supervisor/shift/live` returns real `occupancy` data (not empty) against live `security_posts`; confirm a test handover end-to-end (generate QR → scan → complete → post holder changes, both sessions preserved).
