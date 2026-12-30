# CEJOS — Domain-Based Integration & Integrity Workbenches: Acceptance Report

Date: 2026-12-29 · Scope: Phase B of the role-routed integration governance campaign.
This is an EXTENSION of the existing kernel (`integrity-center.ts` detectors,
`integrity/owner.ts` routing, `integrity/reconcile.ts` persistence, notification
triggers, DB-trigger outbox consumer). No separate engine was created.

Classification key: `PLANNED · ATTEMPTED · IMPLEMENTED · TESTED · VERIFIED · BLOCKED · NOT IMPLEMENTED`

---

## 1. Existing routes discovered / reused

| Existing surface | Reuse decision |
| --- | --- |
| `GET /api/sysadmin/integrity-center` (detection + persisted open counts) | RETAINED unchanged; domain workbenches layer on top |
| `POST /api/sysadmin/integrity-center/apply-reconcile` (on-demand) | RETAINED |
| `POST /api/cron/integrity-reconcile` (hourly, now accepts `{entityIds, source}`) | EXTENDED (scoped runs) |
| `GET /api/config/catalog` (zero-hardcode metadata: branches/regulations/bindings) | RETAINED; domain UIs hydrate from catalog where available |
| `GET /api/faculty/*`, `/api/admin/*`, `/faculty/assignments`, `/faculty/timetable`, `/admin/hostel-structure` | REUSED as correction destinations (registry `correctionHref`); no duplicate editors created |
| `domain_outbox` + `worker/jobs/outbox_relay.js` + thin DB triggers (`fn_enqueue_integrity_check`) | RETAINED (built in Phase 2 Step 1) |

## 2. New routes implemented

`GET|POST /api/integrity/[domain]/[capability]` — ONE registry-driven dynamic
route producing the full endpoint group for every domain:

| Capability | Method | Notes |
| --- | --- | --- |
| `summary` | GET | scoped counts (severity/owner/last-scan) |
| `records` | GET | distinct affected entities, paginated |
| `issues` | GET | paginated open issues, rule-scoped per domain |
| `owners` | GET | owner_role/scope roll-up + workbench roles |
| `details?record=` | GET | entity + relationships + integrity + history + correction link (`include=` supported) |
| `history?record=` | GET | governance ledger events (`integrity_issue_events`) |
| `verify?record=` | POST | re-runs detectors; CLEAN/STILL_OPEN/NO_DETECTOR — never click-resolve |
| `scan` / `reconcile` | POST | ledger-only writes via `reconcileIntegrity` (detect → persist → route → notify → verify-resolve) |

Domains: students, faculty, departments, classes, subjects, timetables,
periods, attendance, hostel, complaints (10 = the full proposed set).

Status: **IMPLEMENTED** (type-check clean); **BLOCKED** for live HTTP verification
(user stop-order on deploy; scripts ready).

## 3. Domain → domain dependency registry

`src/lib/integrity/domains.ts` — single source of truth. Per domain: entity
table, rule families, relationship projection, default owner role, workbench
roles, correction link, and `dependents` (spec §6). `revalidateTargets(x)`
gives the reverse map (class change → students/attendance revalidation).
Status: **IMPLEMENTED + TESTED** (registry integrity, rule-id drift guard,
dependency assertions).

## 4. Automatic change-event coverage

| Path | Status |
| --- | --- |
| Raw `psql` insert/update on users, student_details, faculty_assignments, class_rosters | **VERIFIED** — thin triggers enqueue `INTEGRITY_CHECK_REQUIRED` (deterministic `idempotency_key`, `WHEN`-scoped UPDATEs, `to_jsonb(NEW)`). Live smoke test: bare psql user insert → outbox row confirmed |
| Outbox consumer (30s worker job, SKIP LOCKED, backoff + DEAD_LETTER) | **IMPLEMENTED** on disk (`worker/jobs/integrity_check_consumer.js`, registered in `worker/index.mjs`, excluded from transport relay). **BLOCKED** for live run (deploy stop-order) |
| API mutations via `withOutboxTransaction` (faculty.imported, class.updated, …) | **PLANNED** — the kernel exists (`src/lib/kernel/outbox.ts`); wiring every domain mutation to enqueue is the next increment |
| Periodic reconciliation (hourly cron + on-demand + DB-trigger scoped runs) | **IMPLEMENTED** |
| Direct-DB writes on other tables (classes, subjects, timetable_slots, complaints) | **NOT COVERED by triggers** — covered by hourly reconcile + `I-08` stale-outbox watch; reported honestly, not claimed as fully detected |

## 5. Reconciliation coverage & uncovered paths

- Covered: all 15 detector rules I-01…I-15 (students/faculty/departments/
  classes/subjects/timetables/periods/attendance/hostel) + outbox staleness.
- Uncovered: complaints domain has **no detectors yet** (registry entry is
  honest-zero: `ruleIds: []` → capabilities return zero, UI says "no detectors
  registered", `verify` returns NO_DETECTOR). Complaints detectors are PLANNED.
- `subject_faculty_wirings` is currently empty in prod (0 rows) — I-11 counts
  faculty with no subject wiring **and** no class assignment (15 live
  findings), avoiding thousands of rows of noise.

## 6. Workbenches implemented

- Central hub: `/sysadmin/integrity-center` + `IntegrityDomainGrid`
  (10 domain cards, open counts, last-scan, links). **IMPLEMENTED**
- Per-domain workbench: `/sysadmin/integrity-center/[domain]` — registry-driven
  single page for all 10 domains: Issues (paginated) / Records / Owners /
  History tabs + record drill-down (relationship statuses, verify, correction
  link, `DB_TRIGGER` provenance badge). **IMPLEMENTED**

## 7. Existing pages reused / extended

Correction links point at the real configuration pages (verified to exist):
faculty → `/faculty/assignments?focus=`, hostel → `/admin/hostel-structure?focus=`,
timetables → `/faculty/timetable?focus=`; domains without a dedicated page yet
fall back to the workbench drill-down (marked, not invented). No generic
table-editors created.

## 8. Scan/history

- Scan identifiers: `scanId` (ISO timestamp) returned by scan/reconcile.
- Issue lifecycle in `integrity_issue_events`: NEW / ASSIGNED / NOTIFIED /
  REOPENED / RESOLVED with actor + details.
- No new history tables — the existing governance ledger is used (per spec).
- Resolved issues are NEVER deleted (retention).

## 9. Role routing & correction links

`owner.ts` now routes I-10…I-15 (admin/hod with canonical dept scope;
`hostel_manager` replaces the removed `warden` role — fixed a latent invalid
role). HOD workbench views are department-scoped (`owner_scope`), faculty
self-scoped, hostel_manager block-scoped; admins see all. Notification
receiving grants no data access (separate gate per domain).

## 10. Notifications

Existing transition-based notifications (`integrity_issue` /
`integrity_resolved` to the owning role, deep-links to the workbench) remain
the only notification path — no per-scan spam; delivery is idempotent by
issue transition. **IMPLEMENTED** (Phase 2), pending deploy.

## 11. Performance

No full-table unbounded reads on page loads: summaries are 3 aggregate
queries; lists are LIMIT-bounded (max 200); detectors run only in
scan/reconcile/verify (background/interactive separation). Relationship
statuses come from one grouped query per entity (no N+1).

## 12. Test results

- `tests/unit/integrity-domains.test.ts` (new, offline, no services):
  **8/8 pass** — registry integrity, rule-id drift guard, scope-leak
  (HOD-without-dept → zero), admin full-view, per-domain rule scoping,
  verification-driven verify (CLEAN/STILL_OPEN/NO_DETECTOR).
- Detector SQL I-11…I-15 executed read-only against live DB: all valid;
  I-11 = 15 real findings, I-12…I-15 = 0 (clean).
- Full-project `tsc`: **0 errors in any file touched by this work**.
  14 pre-existing error files remain (stale `.next/types/validator.ts`,
  admin/identity, mcp, mess, RosterTableView) — none in scope, unchanged.

## 13. Remaining integration gaps (honest list)

1. **Deploy** of worker+web images containing the consumer + scoped reconcile
   (stop-ordered by user) → then run the live acceptance loop.
2. **Per-domain detector selection** in the consumer (currently runs the full
   detector suite scoped to the mutated entity — correct but coarser than
   the dependency map suggests).
3. **Complaints detectors** (domain exists, zero rules).
4. **API-mutation outbox events** (faculty.imported etc. via
   `withOutboxTransaction`) — kernel ready, wiring PLANNED.
5. **UI live verification** of the workbench against real data (blocked on
   deploy; read-only paths are exercised against the live schema).
6. Scan retention policy for `integrity_issue_events` (bounded growth —
   retention job PLANNED).

## 14. Constraint compliance

- No services started, no application stack launched. ✓
- No production migrations/backfills/writes executed by this phase
  (the Step-1 trigger migration was applied earlier under explicit
  authorization; re-runs are idempotent). ✓
- Gate Monitor not inspected or modified (read-only `gate_monitor` schema
  queries for verification only). ✓
- Nothing committed. ✓
