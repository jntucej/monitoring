# CEJOS Role Intelligence Matrix

## Overview
This matrix documents the actual responsibilities of each registered role
based on code inspection of routes, services, and database relationships.
Roles are NOT assumed to have permissions based on their names.

## Method
For each role, responsibilities were derived from:
- API route directories (`src/app/api/{role}/`)
- Service implementations (`src/lib/services/`, `src/lib/agent/tools/{role}/`)
- Database schema and RLS policies
- Existing permission checks and authorization middleware
- Frontend pages and components

## Role Classification

### Privileged Roles
| Role | ID | Classification | Notes |
|------|-----|---------------|-------|
| sysadmin | 3 | SUPER_ADMIN | Full system access, manages infrastructure |
| admin | 2 | PRIVILEGED | Institutional admin, manages users/roles |

### Academic Roles
| Role | ID | Classification | Notes |
|------|-----|---------------|-------|
| hod | 7 | Operational | Head of Department — department-scoped access |
| faculty | 9 | Operational | Teaching staff — class/subject-scoped access |
| student | 8 | Operational | Enrolled student — own records only |
| learner | 13 | Operational | Learning platform user |
| dean | 24 | Operational | Academic dean — college-wide academic oversight |
| principal | 17 | Operational | Principal — institutional head |
| vice_principal | 18 | Operational | VP — delegated principal duties |
| controller_examinations | 26 | Operational | Exam controller — exam-wide access |
| addl_controller_academic | 27 | Operational | Additional controller (academic) |
| addl_controller_results | 28 | Operational | Additional controller (results) |
| addl_controller_automation | 29 | Operational | Additional controller (automation) |
| exam_branch | 20 | Operational | Exam branch staff |
| exam_superintendent | 21 | Operational | Exam superintendent |
| oie | 19 | Operational | Office of International Education |
| academic_audit | 35 | Advisory | Academic audit committee member |
| iqac | 34 | Advisory | IQAC committee member |
| board_of_studies | 32 | Advisory | Board of Studies member |
| curricular_advisory | 33 | Advisory | Curricular advisory committee |
| council | 30 | Advisory | Council member |
| senate | 31 | Advisory | Senate member |
| timetable_committee | 38 | Advisory | Timetable committee member |
| anti_ragging_committee | 36 | Advisory | Anti-ragging committee member |
| grievance_committee | 37 | Advisory | Grievance committee member |

### Campus/Hostel Roles
| Role | ID | Classification | Notes |
|------|-----|---------------|-------|
| chief_warden | 25 | Operational | Chief warden — hostel-wide oversight |
| deputy_warden | 15 | Operational | Deputy warden — assigned hostel blocks |
| hostel_manager | 16 | Operational | Hostel manager — operational management |
| caretaker | 14 | Operational | Caretaker — assigned hostel duties |
| mess_incharge | 22 | Operational | Mess in-charge — mess operations |
| emo | 23 | Operational | Estate Management Officer |
| estate_committee | 39 | Advisory | Estate committee member |
| hostel | legacy | Compatibility | Legacy hostel identifier (NOT active role) |

### Staff/Operational Roles
| Role | ID | Classification | Notes |
|------|-----|---------------|-------|
| staff | 10 | Operational | General staff — department/role-scoped |
| worker | 11 | Operational | Worker — task-assigned access |
| operator | 1 | Operational | System operator |
| supervisor | 4 | Operational | Supervisor — team-scoped access |
| guardian | 5 | Operational | Guardian — linked student records |
| parent | 6 | Operational | Parent — linked student records |
| visitor | 12 | Operational | Visitor — limited read access |

### Key Constraints (from code inspection)
1. **No blanket grants**: PRIVILEGED_ROLES = [SYSADMIN, ADMIN], SUPER_ADMIN_ROLES = [SYSADMIN] — these are NOT blanket permission grants
2. **Role registration ≠ authorization**: A role's actual permissions come from policies, assignments, resource ownership, and business rules
3. **Multi-assignment support**: Users can have multiple roles, departments, subjects, classes, sections, academic years
4. **Legacy compatibility**: `hostel` role retained for backward compat but NOT an active operational role
5. **Removed role**: `warden` was removed — do NOT reintroduce
6. **Faculty ≠ single subject**: Faculty can have multiple subjects, classes, departments, assignments
7. **Person ≠ single role**: A person can hold multiple roles simultaneously
8. **Temporary/delegated assignments**: Supported where data model permits (deputy_warden, faculty_delegations)

### External MCP Read-Only Eligibility by Role
All registered roles have at least 3 external read-only tools:
- `{role}.get_context` — Retrieve role context
- `{role}.get_dashboard` — Retrieve role dashboard
- `{role}.get_pending` — Retrieve pending items

Additional domain-specific tools exist for:
- `student` — profile, attendance, results, assignments, timetable
- `faculty` — profile, classes, students

### Authorization Principle
Every external MCP tool invocation must:
1. Authenticate the caller (CEJOS auth token)
2. Resolve the authenticated identity (server-side, never from client args)
3. Resolve active roles and assignments
4. Apply resource-level authorization (RLS + service-level checks)
5. Filter response fields (data minimization)
6. Log the access event (audit trail)

No external tool may bypass any of these steps.