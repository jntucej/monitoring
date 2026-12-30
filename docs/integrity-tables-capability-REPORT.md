# `GET /api/integrity/[domain]/tables` — Evidence Report

Date 2026-12-29. Implements the registry-driven **Tables** capability on the
existing `/api/integrity/[domain]/[capability]` spine. No new hub, no new
roles, no duplicate engine, no new endpoints beyond one capability word.

## Files changed

| File | Change |
| --- | --- |
| `src/lib/integrity/table-registry.ts` | NEW — authoritative table+relationship registry (27 entries across 10 domains): PKs, relationship columns (verified FK vs logical), detector mapping, capture mode. Grounded in live `pg_constraint`/`pg_attribute` dumps |
| `src/lib/integrity/trigger-verify.ts` | NEW — live `pg_trigger` verification (60s in-process cache). A trigger in a migration file is NOT proof it is installed |
| `src/lib/integrity/domain-capabilities.ts` | `domainTables()` added; `tables` capability registered. Exact counts via one allowlisted UNION ALL (failures → `null`, never fake zeros); scoped grouped open-issue counts; derived coverage status/gaps |
| `src/app/api/integrity/[domain]/[capability]/route.ts` | `tables` dispatch (GET, role-gated per domain) |
| `src/app/(sysadmin)/sysadmin/integrity-center/[domain]/page.tsx` | **Tables tab** (rows/PK/detectors/capture/open/coverage/gaps) |
| `tests/unit/integrity-domains.test.ts` | +4 offline tests (counts, trigger non-inference, unavailable-count, HOD scoping) |
| `src/lib/integrity/owner.ts` | `scopeSectionDepartment` fixed — the real table is `class_sections` (there is no `public.sections`) |

## Request/response example

```
GET /api/integrity/faculty/tables          (auth: any faculty-workbench role)
→ 200 {
  success: true,
  data: {
    domain: "faculty",
    countedAt: "2026-12-29T…",
    countScope: "institution",
    triggerCapturedLiveCheck: true,
    issuesScopedToRole: "all",
    tables: [
      { table_name: "public.faculty_assignments", row_count: 12,
        primary_key: ["id"],
        relationship_columns: ["faculty_id → users.id (FK)", "class_id → classes.id (FK)",
                               "subject_code → subjects.code (LOGICAL)", "assigned_by → users.id (FK)"],
        detectors: ["I-07-…", "I-11-…", "I-12-…", "I-13-…"],
        trigger_captured: true, trigger_capture_verified: true,
        capture_mode: "TRIGGER",
        open_issue_count: N, open_issue_count_available: true,
        last_reconciled_at: "…", coverage_status: "COVERED", coverage_gaps: [] },
      { table_name: "public.subject_faculty_wirings", row_count: 0,
        trigger_captured: false, capture_mode: "RECONCILE_ONLY",
        coverage_status: "UNCOVERED",
        coverage_gaps: ["no detector", "reconcile-only (no live trigger)"],
        note: "0 rows in prod; faculty subject wiring is effectively unwired." }
    ]
  }
}
```

## Authorization / RLS verification

- Route gate: `withApiChain` superset role check + per-domain `workbenchRoles`
  (a faculty user cannot open the complaints workbench; HOD sees only their
  `owner_scope`'s issue counts via `scopeClause` — `AND owner_scope = $1`,
  HOD-without-department → `AND 1=0` = nothing).
- `row_count` is institution-wide **schema metadata** (documented in the
  response as `countScope: "institution"`); `open_issue_count` is
  always role-scoped. No record-level PII is returned.
- No dynamic SQL from request parameters: table identifiers come only from
  the version-controlled registry, validated against `/^[a-z_][a-z0-9_]*$/`
  before interpolation; unknown domains/tables are rejected upstream.

## Tests executed (offline, no services)

`npx vitest run tests/unit/integrity-domains.test.ts` → **12/12 pass**,
including the 4 new tables tests:
1. registered tables + exact counts + PKs + detector attribution ✓
2. trigger status NOT inferred from registry (dropped trigger → RECONCILE_ONLY) ✓
3. unavailable count → `null` + flag, never fabricated zero ✓
4. HOD issue query carries `owner_scope = $1` with the dept param ✓

Live read-only dry-runs against the real DB:
- faculty UNION-ALL count SQL executes (users 2791 / faculty_assignments 12 /
  subject_faculty_wirings 0 / faculty_profiles 1)
- `pg_trigger` check returns exactly {users, student_details,
  faculty_assignments, class_rosters} — matching the registry flags
- `tsc` clean on all touched files

## Coverage classification (from the live-verified registry)

**Trigger-captured (live-verified):** users, student_details, faculty_assignments, class_rosters
**Reconcile-only:** classes, subjects, curriculum_subjects, academic_regulations,
branch_regulation_bindings, course_offerings, course_registrations,
student_course_registrations, course_enrollments, timetable_slots, class_periods,
attendance_records, attendance_daily, hostel_*, complaints, class_sections,
faculty_profiles, subject_faculty_wirings

**Missing detectors (coverage gaps):** class_sections, academic config tables,
curriculum_subjects, course_* registration chain (no integrity rules yet),
complaints (zero rules), attendance_daily.
**Missing triggers:** everything not in the first list (18 tables) —
reconciliation-only today.

## Classification

| Requirement | Status |
| --- | --- |
| Registry-driven `tables` capability, exact counts | **TESTED** (offline) · live SQL dry-run **VERIFIED** |
| Live trigger verification (not migration-trust) | **TESTED + VERIFIED** (pg_trigger query run) |
| Role-scoped issue counts; institution counts flagged | **TESTED** |
| No fabricated zeros / error states | **TESTED** |
| Workbench Tables tab using existing API + authz | **IMPLEMENTED** (build not run — deploy stop-order) |
| Unknown domain/table rejection + identifier injection safety | **IMPLEMENTED** (registry allowlist + upstream 404; unit-covered via getDomain) |
| RLS/GUC context on counts | **PLANNED** — counts run through the standard `query()` helper which carries RLS GUCs; per-role row scoping of counts not implemented (documented as institution metadata) |
| Count timeout/operational safeguards for huge tables | **PLANNED** — domain tables are bounded (≤2.8k rows); audit_logs/notifications excluded from domain tables by design |
| Relationship map (paste-10) | **PLANNED** — `table-registry.relationships` now carries column-level FK/LOGICAL/VIEW edges; a `relationships` capability or graph endpoint is the next increment |

**Blocked / unverified:** live HTTP of `/api/integrity/[domain]/tables` and the
workbench tab (user stop-order on builds/deploys). Everything above is
verified at the code + offline-test + read-only-live-SQL level.
