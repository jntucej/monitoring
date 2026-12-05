# U1 — Role & Profile Architecture Audit

**Status:** Complete · Read-only · No production changes made

---

## 1. Role Inventory — 29 keys verified

All 29 role keys in `src/lib/roles.ts` are present and accounted for. No orphaned or duplicate keys found.

| Category | Roles |
|---|---|
| **Examination** | `oie`, `exam_branch`, `exam_superintendent`, `controller_examinations`, `addl_controller_academic`, `addl_controller_results`, `addl_controller_automation` |
| **Academic Leadership** | `principal`, `vice_principal`, `dean`, `hod`, `faculty`, `staff` |
| **Hostel** | `chief_warden`, `deputy_warden`, `hostel_manager`, `caretaker`, `mess_incharge`, `hostel` |
| **Operations** | `operator`, `supervisor`, `worker`, `emo` |
| **Institutional** | `admin`, `sysadmin` |
| **Individual** | `student`, `parent`, `guardian`, `visitor` |

---

## 2. Route Map (from `src/server/policy/routes.ts`)

| Role | Default Route | Route Status |
|---|---|---|
| `oie` | `/oie` | ✓ top-level page exists |
| `exam_branch` | `/exam-branch` | ✓ top-level page exists |
| `exam_superintendent` | `/exam/superintendent` | ✓ subroute exists |
| `controller_examinations` | `/oie` | ✓ reuses OIE dashboard |
| `addl_controller_academic` | `/exam-branch` | ✓ reuses exam-branch |
| `addl_controller_results` | `/exam-branch` | ✓ reuses exam-branch |
| `addl_controller_automation` | `/exam-branch` | ✓ reuses exam-branch |
| `dean` | `/sysadmin/academic-status` | ⚠️ no top-level `/dean/page.tsx`; only `/dean/spatial-map` exists |
| `chief_warden` | `/principal/approvals` | ✓ reuses principal |
| `hostel` | **no route entry** | ⚠️ no route target; no top-level `/hostel` dir; no config/roles file |
| `hostel_manager` | `/hostel-manager` | ✓ route target exists |
| `caretaker` | `/hostel/permissions` | ✓ subroute under `(approver)` group |
| `mess_incharge` | `/mess` | ✓ |
| `faculty` | `/faculty/permissions` | ✓ |
| `hod` | `/hod` | ✓ |
| `principal` | `/principal/approvals` | ✓ |
| `operator` | `/operator` | ✓ |
| `student` | `/student` | ✓ |
| `admin` | `/admin` | ✓ |
| `sysadmin` | `/sysadmin` | ✓ |
| remaining | various | ✓ all have route targets |

---

## 3. `config/roles/` — Per-Role Config Files

**21 of 29 roles have a dedicated `RoleConfig` file.** 8 roles fall back to the graphite baseline (`getRoleConfig` returns `undefined`).

| Missing config/roles file | Proposed base to inherit from |
|---|---|
| `controller_examinations` | clone `oie.ts` |
| `addl_controller_academic` | clone `exam_branch.ts` |
| `addl_controller_results` | clone `exam_branch.ts` |
| `addl_controller_automation` | clone `exam_branch.ts` |
| `dean` | clone `hod.ts` |
| `chief_warden` | clone `hostel_manager.ts` |
| `hostel` | resolve before creating — see §4 |
| `parent` | clone `guardian.ts` (routes already map parent→`/guardian`) |

Each new file only overrides what differs from the base. No permission inheritance — `RoleConfig` is presentation/vocabulary/layout metadata, not an authorization grant (per `config/roles/types.ts` design).

---

## 4. `hostel` Role — Resolution Required

**`hostel` is the only role with three gaps simultaneously:**

| Gap | Status |
|---|---|
| No route target in `routes.ts` | ⚠️ `getDefaultRouteForRole("hostel")` returns `/login` |
| No `config/roles/hostel.ts` | ⚠️ falls back to graphite baseline |
| No top-level `/hostel/page.tsx` | ⚠️ only subroutes exist under `(approver)/hostel` |
| Mock fixture exists (`hostel@gate.local`) | ✓ but lands on `/login` after auth |
| Not in `ALL_ROLES` list in `routes.ts` | ⚠️ missing from the 22-role canonical list |

**Recommendation:** `hostel` is semantically closest to `hostel_manager` (the canonical hostel-admin role). Do **not** merge silently. Two options:

1. **Treat as alias** — add `hostel: "/hostel-manager"` to `routes.ts`, add `hostel_manager` config as a re-export in `config/roles/hostel.ts`, keep the mock fixture.
2. **Resolve as its own role** — confirm with domain owner what `hostel` represents (hostel officer vs module identifier), then create a dedicated config.

**Decision needed from user before proceeding.**

---

## 5. `dean` — Route Correction Required

**Current state:** `dean` → `/sysadmin/academic-status`. This gives dean a sysadmin-branded route which is semantically wrong and a privilege-escalation risk (even if RBAC blocks the data, the URL exposes sysadmin context).

**Fix:**
- Add `dean: "/dean"` to `routes.ts`
- Create `src/app/dean/page.tsx` as a top-level academic-leadership dashboard (reuse HOD components, institutional scope)
- Create `src/config/roles/dean.ts` (clone `hod.ts`, override accent/vocabulary for institutional leadership)
- Keep `/dean/spatial-map` (already exists)

---

## 6. Existing Profile Infrastructure

| Layer | What exists | What's missing |
|---|---|---|
| **Universal profile** | `/profile` → `/profile/personal` (GET+PATCH `/api/profile`, student/employee detail tables, name/phone/photo fields, CSRF + RBAC) | No role-specific professional section; no workspace/appearance/notification tabs |
| **Role-specific profiles** | Per-role profile pages exist for `faculty`, `sysadmin`, `operator`, `worker`, `visitor`, `student`, `oie` | No `dean`, `controller_examinations`, `addl_controller_*`, `hostel` profile pages |
| **Config engine** | `config/roles/` — 21/29 RoleConfig files; `getRoleConfig()` + `hasCapability()` + `visibleNav()` pure resolvers; graphite baseline fallback | 8 missing config files; no admin-managed schema versioning; no widget registry; no nav template editor |
| **Admin config center** | `/api/admin/institutional-configuration` (GET only) | No profile-schema designer; no dashboard template editor; no field-permission editor; no config versioning/rollback |
| **DB schema** | `users`, `student_details`, `employee_details` tables | No `role_registry`, `role_profile_schemas`, `profile_field_definitions`, `user_dashboard_layouts`, `user_widget_preferences`, `profile_configuration_versions`, `profile_change_audit` |
| **RBAC** | `withAuthorization()` on all API routes; `assertCsrf()`; role-based field restrictions in PATCH | No field-level allowlist beyond the hardcoded 3 fields; no widget-level permission gating |
| **Audit** | `addAudit()` in multiple modules | No dedicated `profile_change_audit` table |

---

## 7. Mock Fixture Coverage

**16 of 29 roles have a mock account in `src/lib/mock/data.ts`.**

| Has mock | Missing mock |
|---|---|
| admin, sysadmin, principal, hod, faculty, staff, operator, student, mess_incharge, caretaker, dean, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation, hostel | chief_warden, deputy_warden, emo, exam_branch, exam_superintendent, guardian, hostel_manager, oie, parent, supervisor, vice_principal, visitor, worker |

Missing mocks are needed for U8 (regression testing all 29 roles).

---

## 8. Gap Register — All Six Target Roles

| Role | Config file | Route target | Top-level page | Mock fixture | Action required |
|---|---|---|---|---|---|
| `controller_examinations` | ✗ missing | ✓ `/oie` (reuses OIE) | ✓ via OIE | ✓ | Create `config/roles/controller_examinations.ts` |
| `addl_controller_academic` | ✗ missing | ✓ `/exam-branch` | ✓ via exam-branch | ✓ | Create `config/roles/addl_controller_academic.ts` |
| `addl_controller_results` | ✗ missing | ✓ `/exam-branch` | ✓ via exam-branch | ✓ | Create `config/roles/addl_controller_results.ts` |
| `addl_controller_automation` | ✗ missing | ✓ `/exam-branch` | ✓ via exam-branch | ✓ | Create `config/roles/addl_controller_automation.ts` |
| `dean` | ✗ missing | ⚠️ `/sysadmin/academic-status` (wrong) | ⚠️ no `/dean/page.tsx` | ✓ | Create config + route + page; fix `routes.ts` |
| `hostel` | ✗ missing | ✗ no route entry | ✗ no top-level page | ✓ | Resolve semantic status; add route + config |

---

## 9. No-Accidental-Inheritance Guard

`RoleConfig` is explicitly **metadata** (presentation, vocabulary, layout, nav conditions, capability conditions, approval stages). Permissions are enforced separately by `withAuthorization()` on each API route and by `hasCapability()` (which fails closed for security caps). Adding a config file for `dean` or `controller_examinations` does **not** grant them sysadmin or OIE permissions. The config only controls what the dashboard looks like and what nav items are visible.

---

## 10. Recommended Next Units

| Unit | Scope | Depends on |
|---|---|---|
| **U2** | Create 4 `config/roles` files (controller_examinations, addl_controller_academic/results/automation) cloning their base | U1 |
| **U3** | Create `dean` config + `/dean/page.tsx` + fix `routes.ts` | U1, user decision |
| **U4** | Resolve `hostel` semantic status; add route + config if confirmed | U1, user decision |
| **U5** | Add 13 missing mock fixtures for U8 testing | U2–U4 |
| **U6** | Profile API extension: role-specific professional section (config-driven schema) | U2–U4 |
