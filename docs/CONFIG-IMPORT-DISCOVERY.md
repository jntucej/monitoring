# CEJOS — Configuration & CSV Import Discovery (GROUNDED)

**Repo:** `/Users/akarsh/monitoring` · **Branch:** `main` · **HEAD:** `17354ed5`
**Date:** 2026-12-27 · **Method:** direct source inspection (no archive needed — the
repository is present in this environment).

> The prior discovery report was blocked because it ran in an environment without
> the source tree. This report supersedes it: every finding below has a real file
> path and is classified from code, not documentation.

---

## 0. Headline correction

The prior report marked almost everything `UNKNOWN`. **Most of it is already
implemented.** The repo contains a working validate-first CSV import architecture
in **three parallel stacks**, plus a staged-batch pipeline with DB persistence.

| Requirement (prior status) | Actual status | Evidence |
|---|---|---|
| Class creation/editing APIs | **EXISTS** | `/api/classes` (POST), `/api/classes/[id]` (GET/PATCH/DELETE) |
| Class update validation | **EXISTS** (partial) | `/api/classes/[id]/route.ts:127-175` — per-field checks, no Zod |
| Class config UI | **EXISTS** | `src/app/(sysadmin)/sysadmin/classes/page.tsx` |
| CSV upload implementation | **EXISTS** | `CsvBulkImporter.tsx`, 4 role wizards, provisioning imports |
| Column detection / mapping | **EXISTS** | `src/lib/user-import.ts` (roll-driven decode), roll_format_rules |
| Row-level staging | **EXISTS** | `import_batches` + `import_batch_rows` (migration 20271225000009) |
| Row-level validation | **EXISTS** | validate routes return per-row `errors[]`/`warnings[]` |
| Preview / diff engine | **PARTIAL** | `CsvValidationPreview.tsx` table preview; `ImportDiffEntry` in academic-config-import |
| Atomic commit | **EXISTS** | `withTransaction` in academic-config-import; per-route commit |
| Rollback | **PARTIAL** | `import_batches.status` tracks PARTIAL_FAILED; no generic undo API found |
| Import history / audit | **EXISTS** | `import_batches`, `identity_import_batches`, `addAudit` calls |
| Faculty assignment config | **EXISTS** | `sysadmin/faculty-assignments`, `/api/admin/academic-config/bulk` (assignments mode) |
| Roll-number rule config | **EXISTS** | `/api/admin/config/roll-formats` (GET/POST/PATCH) + `roll_format_rules` table |
| Student master config | **EXISTS** | `/api/admin/students/import`, `/api/admin/imports/students/*` |
| Academic semester config | **EXISTS** | migration 20270131000036 (semesters/courses/AY lifecycle), `/api/admin/curriculum` |
| RBAC enforcement | **EXISTS** | `withAuthorization`/`withMutationGuard`/`withAdminMutation` + `TIER` |
| Export functionality | **EXISTS** | `/api/faculty/attendance/export`, `/api/movements/csv`, `/api/users/me/export` |

---

## 1. The three parallel import stacks (real, in code)

### Stack A — Role import wizards (user-assisted, 4 groups)
- Component: `src/components/import-wizard/RoleImportWizard.tsx`
- Groups: `ADMIN`, `FACULTY_HOD`, `HOSTEL_OPS`, `STUDENT_PARENT`
- Pages: `src/app/faculty/imports/wizard`, `src/app/hostel/imports/wizard`,
  `src/app/family/imports/wizard`, `src/app/(sysadmin)/sysadmin/staff-import`
- Pipeline: upload → validate → preview → commit (4-step, deterministic)
- CSV path reuses `/api/users/bulk/{validate,commit}`; document paths hit
  `/api/admin/imports/*`

### Stack B — Admin bulk import (students/staff)
- `src/app/api/users/bulk/{route,validate,commit}` — roll-driven, admin/sysadmin
- `src/app/api/admin/students/import` — POST `{rows:[{roll,name,email}]}`
- `src/app/api/admin/imports/students/{validate,commit}` — stages into
  `import_batches` + `import_batch_rows` (quarantine, **no domain writes on validate**)
- `src/app/api/admin/imports/staff/{validate,commit}` — sysadmin/admin/hod/principal
- Engine: `src/lib/user-import.ts` — roll number (H.T NO.) is source of truth;
  year/batch/entry/branch **derived** from roll, never hardcoded
- Roll decode: `src/lib/rollNumber.ts` — 10-char JNTUH schema
  (`25|JJ|5A|12|03` = year|college|entry|dept|serial)

### Stack C — Academic config import (validate-first, diff-aware)
- Service: `src/server/services/academic-config-import.ts`
  - `validateAcademicConfig(raw, mode)` → dry-run, **zero writes**
  - `commitAcademicConfig(raw, mode, auth)` → `withTransaction` upsert + audit + cache flush
  - Modes: `all | regulations | courses | assignments`
  - Emits `ImportIssue {path,message}`, `ImportDiffEntry {field,from,to}`,
    `ImportAction = CREATE|UPDATE|SKIP|ERROR` per item
- Routes: `/api/admin/academic-config/bulk/{validate,commit}` (admin/sysadmin)
- Related: `/api/admin/curriculum/import` (sysadmin/admin/hod/principal)

### Stack D — Identity provisioning imports (IAM v1)
- Routes: `/api/v1/identity/provisioning/imports` + `/validate`, `/preview`,
  `/commit`, `/[id]`, `/[id]/errors` — gated by `withIamAuth("view_users")`
- Service: `src/lib/identity/services.ts` (`importService`)
- Persistence: `identity_import_batches` (migration 20271230000010) —
  created/updated/unchanged/rejected/duplicates/requires_review counts
- This is the closest match to the documented `UPLOADED→…→ROLLBACK_AVAILABLE`
  lifecycle, but it is **IAM-scoped**, not the academic-config lifecycle.

---

## 2. Staging + history tables (migration 20271225000009)

`public.import_batches`:
`id, batch_code, uploaded_by, source_filename, rule_version_id, total_rows,
valid_rows, warning_rows, error_rows, status (STAGED|VALIDATED|COMMITTED|
PARTIAL_FAILED), error_detail, created_at, committed_at`

`public.import_batch_rows`: per-row staging keyed to batch (`row_no`, …).

`public.roll_format_rules`: stable `rule_code`, `pattern_regex`,
`segment_map` JSONB, `allowed_academic_statuses`, academic_year/regulation/
program/branch/entry scope.

`public.identity_import_batches` (IAM): per-batch counters + `status` + `errors`.

**Validation never writes domain records** — `/api/admin/imports/students/validate`
explicitly stages into quarantine ("no domain writes"), matching the spec rule.

---

## 3. Class update — actual validation & the "raw JSON" cause

`/api/classes/[id]` PATCH (`src/app/api/classes/[id]/route.ts:120-175`):
- Auth: `withMutationGuard`, `requiredRole: ["hod","admin"]` (GET allows faculty)
- **No Zod schema.** Body is `body as Partial<UpdateClassInput>` — an unchecked cast.
- Per-field manual checks only: `capacity` non-negative integer; `name`/`roomNumber`
  stringified; `isActive` coerced; `classTeacherId` passed through as `::uuid`.
- HOD scope enforced: caller's `departmentId` must own the class's `department_id`
  (admin/sysadmin bypass). NOT_FOUND checked before scope.

**Concrete cause of the raw-JSON validation experience:** the update route has no
declarative schema, so invalid shapes surface as runtime type errors / raw DB
errors rather than structured field messages. The validate-first CSV stacks
*do* produce structured `errors[]`/`warnings[]` — the gap is specifically the
**single-record class-update path**, not the bulk path.

---

## 4. Preview / diff engine — what exists vs the spec

| Spec capability | Exists? | Where |
|---|---|---|
| Per-row verdict (OK/WARN/ERROR) | YES | `CsvValidationPreview.tsx` (Valid / error / warning per row) |
| Stable rule codes | PARTIAL | `roll_format_rules.rule_code` exists; row errors are free-text messages, not coded |
| Plain-English + suggested fix | PARTIAL | messages are readable; no explicit "suggested fix" field |
| Before/after diff | YES (config only) | `ImportDiffEntry {field,from,to}` in academic-config-import |
| Editable column mapping | PARTIAL | roll-driven decode + template download; no interactive remap UI found |
| Transactional commit | YES | `withTransaction` (academic-config), per-route commits |
| Rollback pointer | PARTIAL | `import_batches.status=PARTIAL_FAILED` + `error_detail`; no undo endpoint |
| Audit history | YES | `addAudit` in commit paths; `identity_audit_events` for IAM |

---

## 5. RBAC enforcement (verified per route)

| Surface | Roles |
|---|---|
| `/api/users/bulk/{validate,commit}` | admin, sysadmin |
| `/api/admin/imports/students/validate` | sysadmin, admin |
| `/api/admin/imports/students/commit` | sysadmin, admin, hod |
| `/api/admin/imports/staff/{validate,commit}` | sysadmin, admin, hod, principal |
| `/api/admin/academic-config/bulk/{validate,commit}` | admin, sysadmin |
| `/api/admin/curriculum/import` | sysadmin, admin, hod, principal |
| `/api/staff/import` | admin, sysadmin, hod |
| `/api/admin/config/roll-formats` | admin, sysadmin |
| `/api/admin/class-sections` | admin, sysadmin |
| `/api/classes/[id]` PATCH/DELETE | hod, admin (GET: + faculty) |
| `/api/v1/identity/provisioning/imports/*` | `withIamAuth("view_users")` |

Department scope is enforced in-route (HOD `departmentId` match), not only by role.

---

## 6. Existing reusable components / services

- `src/components/sysadmin/CsvBulkImporter.tsx` — file read → validate → commit, skip-errors toggle
- `src/components/sysadmin/CsvValidationPreview.tsx` — dry-run table (row/name/email/role/id/status + errors/warnings)
- `src/components/import-wizard/RoleImportWizard.tsx` — one component, 4 role groups
- `src/lib/user-import.ts` — roll-driven bulk engine (existing-roll → skipped; email-collision defense)
- `src/lib/rollNumber.ts` — roll parser/decoder
- `src/server/services/academic-config-import.ts` — validate/commit with diff + transaction
- `src/lib/identity/services.ts` — `importService` (IAM provisioning)

---

## 7. Existing vs missing (honest)

**Existing & working:** all five first-release import targets (classes/sections,
faculty assignments, roll-number rules, student master, semesters) have at least
one implemented path; staging + history tables; validate-first (no domain writes
on validate); RBAC; diff-aware academic-config commit.

**Missing / partial (gaps, not fabrications):**
1. **Single-record class update has no schema** → raw-JSON errors (Section 3).
2. **No interactive column-remap UI** — mapping is roll/template-driven, not a
   drag-to-map step.
3. **No generic rollback/undo endpoint** — only status flags + error_detail.
4. **Row errors are free-text**, not stable coded rule IDs with suggested fixes.
5. **Three overlapping stacks** (A/B/C/D) with different verbs/tables — no single
   unified import workspace or shared lifecycle surface.
6. **No before/after diff for student/staff imports** (only academic-config has it).

---

## 8. Recommended direction (minimal, reuse-first)

Do **not** build a fourth stack. The cheapest path to the documented lifecycle:

1. **Add a Zod schema to `/api/classes/[id]` PATCH** (and `/api/classes` POST) —
   closes the raw-JSON gap with the smallest possible diff. Reuse existing
   `fail("VALIDATION_ERROR", …)` shape.
2. **Unify the preview** — extend `CsvValidationPreview` to accept the
   `ImportDiffEntry` shape so student/staff imports get before/after like
   academic-config already does.
3. **Add coded rule IDs** to the existing `errors[]` entries (a `code` field +
   message) rather than a new validation layer.
4. **Surface history** — `import_batches` already has the rows; add a read-only
   history view rather than a new table.
5. Rollback/undo: defer until a concrete operation needs it (YAGNI) — the
   `status`/`error_detail` columns already support partial-failure reporting.

This keeps the agreed constraints: validate-first, no live writes during
upload/stage/validate/preview, transactional commit, RBAC untouched, Principal
Step-Up/quorum untouched.

---

## 9. Verification commands (offline, no server)

```bash
# Confirm the stacks exist
grep -rln "validateAcademicConfig\|commitAcademicConfig" src/app/api
grep -rln "import_batches" database/migrations/ src/app/api
ls src/components/import-wizard src/components/sysadmin/Csv*.tsx

# Confirm RBAC per route
grep -nE "requiredRole|withIamAuth" src/app/api/users/bulk/*/route.ts \
  src/app/api/admin/imports/*/route.ts src/app/api/admin/academic-config/bulk/*/route.ts

# Confirm the raw-JSON gap (no Zod in class update)
grep -nE "z\.|safeParse|UpdateClassInput" "src/app/api/classes/[id]/route.ts"
```

---

## 10. Status

**DISCOVERY COMPLETE** (grounded in source). No source files modified, no services
started, no live endpoints called. Production untouched.

**Next step:** pick the smallest first edit — add the Zod schema to the class-update
route (Section 8.1) — and I'll implement it TDD with a non-vacuous test.
