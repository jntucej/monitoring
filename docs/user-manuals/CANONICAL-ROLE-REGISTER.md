# Canonical Role Register

> One row per each of the 41 keys in `src/lib/roles.ts`. Reconciled against the
> live cejtest cluster 2026-12-18 (HEAD `c2cae7931`).
>
> **Lifecycle** ≠ **evidence_status** (G-13):
> - lifecycle ∈ `ACTIVE, CONTEXT, ALIAS, DB_ONLY, LEGACY, PARTIAL, REMOVED, UNKNOWN`
> - evidence_status ∈ `VERIFIED, PARTIALLY_VERIFIED, UNVERIFIED, CONFLICT`
>
> `assignable` = whether a user may be granted the key today (CHECK + active
> registry row + grant surface).

## Register

| key | display | tier | lifecycle | assignable | classification | manual-eligible | route evidence | API evidence | policy evidence | test evidence | evidence_status |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| student | Student | 1 | ACTIVE | yes | canonical RBAC | yes | `docs/roles/student.md` (49 routes, §Pages) | `/api/permissions`, family/gate APIs | `withAuthorization` + RLS | `tests/ui-all-roles.spec.ts` | VERIFIED |
| parent | Parent | 1 | ACTIVE | yes | canonical RBAC (config reuses GUARDIAN_CONFIG, presentation only) | yes | `(family)` group; `/guardian` console reused | `POST /api/permissions`, `/api/parent/leave/acknowledge` | family-scope via `student_details.guardian_id` | `tests/unit/role-register-guardian.test.ts` | VERIFIED |
| guardian | Guardian | 1 | ACTIVE | yes | canonical RBAC | yes | `(family)` group | `POST /api/permissions` | own-children scope (`guardian_id`) | `tests/unit/role-register-guardian.test.ts` | VERIFIED |
| visitor | Visitor | 1 | ACTIVE | yes | canonical RBAC | yes | `(family)` group | visit/pass APIs | own-visit scope | role tests | VERIFIED |
| faculty | Faculty | 2 | ACTIVE | yes | canonical RBAC | yes | person group | course/section APIs | own/assigned course scope | `tests/unit/role-register-faculty-hod.test.ts` | VERIFIED |
| staff | Staff | 2 | ACTIVE | yes | canonical RBAC | yes | person group | staff ops APIs | least-privilege default | role tests | VERIFIED |
| worker | Worker | 2 | ACTIVE | yes | canonical RBAC | yes | `(ops)` group | task/shift APIs | assigned-task scope | role tests | VERIFIED |
| hod | HOD | 3 | ACTIVE | yes | canonical RBAC | yes | department console | dept-scoped APIs | `auth.departmentId` / `entity_scopes` | `tests/unit/role-register-faculty-hod.test.ts` | VERIFIED |
| dean | Dean | 3 | ACTIVE | yes | canonical RBAC | yes | dept/academic approver | approval workflows | dept approver scope | role tests | VERIFIED |
| controller_examinations | Controller of Examinations | 4 | DB_ONLY | yes (registry) | API-only desk, no dedicated console | ref sheet | none (no console) | exam subsystem APIs | exam-scope SoD | UNVERIFIED (no console routes confirmed) |
| addl_controller_academic | Addl. Controller (Academic) | 4 | DB_ONLY | yes (registry) | API-only desk | ref sheet | none | exam academic APIs | exam-scope | UNVERIFIED |
| addl_controller_results | Addl. Controller (Results) | 4 | DB_ONLY | yes (registry) | API-only desk | ref sheet | none | exam results APIs | exam-scope + SoD (marks vs result) | UNVERIFIED |
| addl_controller_automation | Addl. Controller (Automation) | 4 | DB_ONLY | yes (registry) | API-only desk | ref sheet | none | exam automation APIs | exam-scope | UNVERIFIED |
| exam_superintendent | Exam Superintendent | 4 | ACTIVE | yes | canonical RBAC | yes | `src/app/superintendent/*` (dedicated console) | exam workflow APIs | exam-scope SoD | VERIFIED (console exists) |
| oie | OIE | 4 | ACTIVE | yes | canonical RBAC | yes | exam-branch console | exam APIs | exam-scope | VERIFIED |
| exam_branch | Exam Branch | 4 | LEGACY | yes (registry) | legacy coordination role, has console | legacy ref | `src/app/exam-branch/*` (13 pages) | exam APIs | backward-compat | PARTIALLY_VERIFIED (legacy + console coexist) |
| principal | Principal | 5 | ACTIVE | yes | canonical RBAC + hosts `chief_warden` context | yes | principal console | admin/approval APIs | institution scope; PII masking per policy | role tests | VERIFIED |
| vice_principal | Vice Principal | 5 | ACTIVE | yes | canonical RBAC; acts for principal via time-bounded delegation | yes | principal-adjacent console | delegation-aware APIs | delegation validity/expiry | UNVERIFIED (delegation enforcement detail) |
| chief_warden | Chief Warden | 5 | CONTEXT | no (context) | role-context on principal, not a user | context chapter | none (audit `role_context`) | hostel authority via principal | context activation is server-authorized + audited | UNVERIFIED (activation path) |
| hostel_manager | Hostel Manager | 5 | ACTIVE | yes | canonical RBAC | yes | hostel console | hostel assignment APIs | assigned-hostel/resident scope | role tests | VERIFIED |
| deputy_warden | Deputy Warden | 5 | ACTIVE | yes | canonical RBAC | yes | hostel console | hostel APIs | assigned-hostel scope | role tests | VERIFIED |
| mess_incharge | Mess In-Charge | 5 | ACTIVE | yes | canonical RBAC | yes | `(ops)` group | mess APIs | assigned-mess scope | role tests | VERIFIED |
| caretaker | Caretaker | 5 | ACTIVE | yes | canonical RBAC | yes | `(ops)` group | facility APIs | assigned-area scope | role tests | VERIFIED |
| operator | Gate Operator | 5 | ACTIVE | yes | canonical RBAC (kiosk default) | yes | gate kiosk | gate check-in/out APIs | gate/shift scope; kiosk PIN (`KIOSK_SESSION_REQUIRE_PIN`) | `tests/unit/…` kiosk | VERIFIED |
| supervisor | Security Supervisor | 5 | ACTIVE | yes | canonical RBAC | yes | `(ops)` group | incident APIs | supervised-area scope | role tests | VERIFIED |
| emo | EMO | 5 | ACTIVE | yes | canonical RBAC | yes | ops console | maintenance APIs | estate-scope | role tests | VERIFIED |
| admin | Administrator | 6 | ACTIVE | yes | privileged (business admin) | yes | admin console | `POST /api/admin/users/[id]/roles` etc. | `PRIVILEGED_ROLES=[sysadmin,admin]`; not unbounded by audit | `PRIVILEGED_ROLES` check | VERIFIED |
| sysadmin | System Administrator | 6 | ACTIVE | yes | privileged super-admin (governance) | yes | `(sysadmin)` workspace | system/governance APIs | `SUPER_ADMIN_ROLES=[sysadmin]`; independent review | `SUPER_ADMIN_ROLES` check | VERIFIED |
| council | University Council | 0 | PARTIAL | yes (registry) | T0 statutory committee, registered-only | ref sheet | none (no committee console) | grant via admin roles API | governance_matrix quorum; no data-mutation surface yet | UNVERIFIED (console absent) |
| senate | University Senate | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| board_of_studies | Board of Studies (BoS) | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| curricular_advisory | Curricular Advisory | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| iqac | IQAC | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| academic_audit | Academic Audit | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| anti_ragging_committee | Anti-Ragging | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| grievance_committee | Grievance / Redressal | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| timetable_committee | Timetable | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| estate_committee | Estate & Establishment | 0 | PARTIAL | yes (registry) | T0 committee, registered-only | ref sheet | none | admin roles grant | governance_matrix quorum | UNVERIFIED |
| hostel | Hostel (legacy) | 5 | ALIAS | yes (registry, inert) | re-export of `hostel_manager`; no app-code consumers | alias note | none | none (inert) | no privilege expansion | VERIFIED (inert confirmed) |
| learner | Learner (read-only) | 1 | ACTIVE | yes (registry + CHECK) | view-only audience (was `read_only_learner`) | yes | learner console (`learner.*` caps) | `learner.dashboard/courses/progress/assessments/resources.*` | view-only; no academic write | UNVERIFIED (caps are UX-kind, fail-open) |
| warden | Warden (REMOVED) | 5 | REMOVED | **no** | consolidated into principal 2026-11 | none | none | none | `users_role_check` excludes it; registry row inactive; 0 users | VERIFIED (removal confirmed live) |

### Notes on UNVERIFIED rows
- **T0 committees (10)**: registration + grant/revoke + governance quorum are
  wired (migrations `20271207000001`, `20280102000001`, `20270206000002`), but
  no dedicated committee console or committee-specific action endpoints exist
  yet — so capability is `PARTIAL`/`UNVERIFIED`, not `IMPLEMENTED`.
- **controller_examinations + 3 `addl_controller_*`**: DB-only desks; no
  dedicated console confirmed. Their enforcement lives in the exam subsystem
  APIs; exact SoD wiring not individually verified here.
- **vice_principal / chief_warden**: context + delegation enforcement details
  not traced to a specific policy function in this pass.
- **learner**: capability entries in `src/config/roles/learner.ts` are
  `kind: ux` (fail-open presentation) — they do not by themselves prove
  server-side authorization; the authoritative boundary is `withAuthorization`.
