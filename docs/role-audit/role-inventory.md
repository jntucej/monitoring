# Role Inventory — Complete

## All 36 Role Keys (from `src/lib/roles.ts`)

| # | Role Key | Display | Route Group | Pages | Privileged? |
|---|----------|---------|-------------|-------|-------------|
| 1 | `admin` | Admin | `(admin)` | 79 | ✅ |
| 2 | `sysadmin` | Sysadmin | `(sysadmin)` | 101 | ✅ |
| 3 | `principal` | Principal | `(approver)` | ~40 | ✅ |
| 4 | `vice_principal` | Vice Principal | `(approver)` | ~30 | — |
| 5 | `dean` | Dean | `/dean/*` | ~10 | — |
| 6 | `hod` | HOD | `(approver)` | ~25 | — |
| 7 | `faculty` | Faculty | `(approver)` + `/faculty/*` | ~15 | — |
| 8 | `staff` | Staff | `/staff/*` | ~5 | — |
| 9 | `worker` | Worker | `(operator)` | ~10 | — |
| 10 | `operator` | Operator | `(operator)` + `(ops)` | ~15 | — |
| 11 | `supervisor` | Supervisor | `(supervisor)` | ~20 | — |
| 12 | `guardian` | Guardian | `(approver)` + `(family)` | ~12 | — |
| 13 | `parent` | Parent | `(family)` | ~10 | — |
| 14 | `student` | Student | `(student)` | 66 | — |
| 15 | `visitor` | Visitor | `/visitor/*` | ~5 | — |
| 16 | `caretaker` | Caretaker | `(approver)` | ~10 | — |
| 17 | `deputy_warden` | Deputy Warden | `(approver)` | ~15 | — |
| 18 | `hostel_manager` | Hostel Manager | `(approver)` | ~10 | — |
| 19 | `hostel` | Hostel (legacy) | — | 0 | — |
| 20 | `oie` | OIE | `(approver)` + `/oie/*` | ~10 | — |
| 21 | `exam_branch` | Exam Branch | `/exam/branch/*` | ~10 | — |
| 22 | `exam_superintendent` | Exam Superintendent | `/exam/superintendent/*` | ~10 | — |
| 23 | `mess_incharge` | Mess Incharge | `(mess)` + `/mess-incharge/*` | ~18 | — |
| 24 | `emo` | EMO (Examination Management Officer) | `(approver)` | ~5 | — |
| 25 | `chief_warden` | Chief Warden | `/warden/*` | ~5 | — |
| 26 | `controller_examinations` | Controller of Examinations | `/exam/*` | ~10 | — |
| 27 | `addl_controller_academic` | Addl. Controller (Academic) | `/academic/*` | ~5 | — |
| 28 | `addl_controller_results` | Addl. Controller (Results) | `/results/*` | ~5 | — |
| 29 | `addl_controller_automation` | Addl. Controller (Automation) | `/automation/*` | ~5 | — |
| 30–36 | (remaining) | — | — | — | — |

## Privileged Roles

`PRIVILEGED_ROLES = ["sysadmin", "admin"]` (`src/lib/roles.ts` line 48)

These two roles:
- Get MFA gate (historical; MFA subsystem removed but the flag remains)
- Access all `/api/admin/*` routes
- Can delegate roles (with restrictions)
- Can suspend/reactivate any user

## Super-Admin Role

`SUPER_ADMIN_ROLES = ["sysadmin"]` (`src/lib/roles.ts` line 51)

Only sysadmin:
- Can grant `sysadmin` role (via `/api/admin/users/{id}/roles` — requires second sysadmin approval)
- Can access `/sysadmin/*` workspace (101 pages)
- Can lift campus lockdown (break-glass)
- Can view "All" audit log scope (admin sees "Campus" scope)

## Role Hierarchy (Numeric Tiers)

From `src/lib/alert-hierarchy.ts` (`getRoleTier`):

| Tier Range | Roles |
|------------|-------|
| 100 | `sysadmin` |
| 80–90 | `admin` |
| 60 | `principal`, `vice_principal` |
| 40–50 | `dean`, `hod`, `supervisor`, `controller_examinations` |
| 30 | `faculty`, `staff`, `oie`, `exam_branch` |
| 20–30 | `caretaker`, `deputy_warden`, `hostel_manager`, `mess_incharge` |
| 10–20 | `operator`, `worker`, `guardian`, `parent` |
| 5–10 | `student`, `visitor` |

> Exact tier values are in the alert catalogue `minTier` fields. The `getRoleTier` function in `alert-hierarchy.ts` resolves these at runtime.
