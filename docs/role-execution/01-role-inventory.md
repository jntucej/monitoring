# Phase 1 — Role Inventory (CEJOS)

Source of truth: `src/lib/roles.ts` ROLES const + `src/config/roles/*.ts` configs + `docs/JNTUH_CEJ_ROLE_HIERARCHY.md`.

## Discovered Roles (32 active + 1 legacy)

| # | Role key | Display | Tier | Provisioned account | Config present |
|---|----------|---------|------|---------------------|----------------|
| 1 | operator | Gate Operator | 10-20 | OPERATOR | yes |
| 2 | admin | Admin | 80-90 | ADMIN | yes |
| 3 | sysadmin | SysAdmin | 100 | SYSADMIN | yes |
| 4 | supervisor | Security Supervisor | 40-50 | SUPERVISOR | yes |
| 5 | guardian | Guardian | 10-20 | GUARDIAN | yes |
| 6 | parent | Parent | 10-20 | PARENT | yes |
| 7 | hod | HOD | 40-50 | HOD | yes |
| 8 | student | Student | 5-10 | student roll (e.g. 23JJ1A0210) | yes |
| 9 | faculty | Faculty | 30 | FACULTY | yes |
| 10 | staff | Staff | 30 | STAFF | yes |
| 11 | worker | Worker | 10-20 | WORKER | yes |
| 12 | visitor | Visitor | 5-10 | VISITOR | yes |
| 13 | caretaker | Caretaker | 20-30 | CARETAKER | yes |
| 14 | deputy_warden | Deputy Warden | 20-30 | DEPUTY_WARDEN | yes |
| 15 | hostel_manager | Hostel Manager | 20-30 | HOSTEL_MANAGER | yes |
| 16 | hostel | Hostel (legacy) | — | — | yes (legacy) |
| 17 | oie | OIE | 30 | OIE | yes |
| 18 | exam_branch | Exam Branch | 30 | EXAM_BRANCH | yes |
| 19 | exam_superintendent | Exam Superintendent | — | — | yes |
| 20 | mess_incharge | Mess In-charge | 20-30 | MESS_INCHARGE | yes |
| 21 | emo | EMO | — | — | yes |
| 22 | chief_warden | Chief Warden (Principal context) | — | — (Principal context) | yes |
| 23 | vice_principal | Vice-Principal | 60 | VICE_PRINCIPAL | yes |
| 24 | principal | Principal | 60 | PRINCIPAL | yes |
| 25 | dean | Dean (Academic) | 40-50 | — (no provisioned account) | yes |
| 26 | controller_examinations | Controller of Examinations | 40-50 | — (no provisioned account) | yes |
| 27 | addl_controller_academic | Addl. Controller (Academic) | — | — (no provisioned account) | yes |
| 28 | addl_controller_results | Addl. Controller (Results) | — | — (no provisioned account) | yes |
| 29 | addl_controller_automation | Addl. Controller (Automation) | — | — (no provisioned account) | yes |
| 30 | learner | Learner (read-only) | — | — | yes |
| 31-39 | Statutory committee roles (council, senate, board_of_studies, curricular_advisory, iqac, academic_audit, anti_ragging_committee, grievance_committee, timetable_committee, estate_committee) | — | — | config? no | NO config, NO API surface |

## Notes
- 31 statutory committee roles are registered in ROLES but have NO config in src/config/roles and NO API routes. They are BLOCKED pending implementation (out of scope unless mission requires; document as NOT_APPLICABLE/BLOCKED).
- chief_warden is a role context on principal, not a separate account.
- exam_branch user was re-pointed to addl_controller_academic per hierarchy doc; 3 desk shell accounts created DISABLED.
- dean, controller_examinations, addl_controller_* have config but no provisioned accounts — need sysadmin provisioning or test via delegation.

## Privileged
PRIVILEGED_ROLES = [sysadmin, admin]. SUPER_ADMIN = [sysadmin].

