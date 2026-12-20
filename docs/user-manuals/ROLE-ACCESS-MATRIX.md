# Role Access Matrix

> Summarises role × UI route-group × authoritative (server-side) access.
> UI route groups (AuthGuard `allowedRoles`) are **navigation** only; the
> authoritative boundary is `withAuthorization(handler,{requiredRole|requiredPermission})`
> at every API endpoint + RLS for row-level. Do **not** treat a visible nav
> item as proof of permission.
>
> Source: `product-delivery-roles/01-roles/_index.yaml` (route_groups),
> `product-delivery-roles/02-matrices/role-permission-matrix.yaml`,
> `RBAC.md`, `src/middleware/authorization.ts`.

## UI route groups (from AuthGuard allowedRoles)
- `(student)`: student, admin, sysadmin
- `(sysadmin)`: sysadmin, admin
- `(family)`: parent, guardian, visitor
- `(ops)`: mess_incharge, caretaker, supervisor, worker
- `(person)`: student, faculty, staff, worker, visitor, parent, guardian, hod, dean, principal, vice_principal, supervisor, admin, sysadmin

## Capability kind (fail-closed vs fail-open)
Per `src/config/roles/types.ts` `CapabilityEntry.kind`:
- `security` = fail-closed — the action is denied if the capability is absent.
- `ux` = fail-open — presentation affordance; authoritative enforcement is the
  API `withAuthorization`, not the cap.
The `02-matrices/role-permission-matrix.yaml` lists per-role `security`[] and
`ux`[] capability ids (generated from `src/config/roles/*.ts capabilities[]`).

## Role × authoritative access (summary)
| Role | Security caps (fail-closed) | Data scope | Console |
|---|---|---|---|
| student | campus.entry/exit, day.out.request, hostel.leave.apply, overstay.view, mess.off.request | own records (RLS) | student console (49 routes) |
| guardian / parent | guardian.pass.request, guardian.visit.schedule, guardian.contact.otp | own children (`guardian_id`) | family portal (parent reuses guardian config) |
| visitor | visitor.check-in | own visit/pass | (family) |
| faculty | faculty.class.confirm/review, roll.call, mark.amend, swap.request | assigned courses | person |
| hod | hod.class.confirm.on_behalf, hod.exam.approve | `auth.departmentId` lock | person/dept |
| dean | two-person DEBARRED approval | institution (academic) | dept approver |
| oie | oie.exam.manage, dispute.resolve, result.publish | exam scope | exam console |
| vice_principal | class.confirm.on_behalf | institution; delegation-aware | principal-adjacent |
| principal | principal.quorum, class.confirm.on_behalf, emergency.command | institution; chief_warden context | principal |
| admin | users.manage, gates.manage, classes.manage, attendance.amend, complaints.route, audit.view, policy.draft | institution (business admin) | admin console |
| sysadmin | rbac.manage, policy.publish, outbox.view, retention.manage, drift.resolve, emergency.command | system (governance) | (sysadmin) |
| operator | operator.scan, exception.log, cctv.fault, manual-entry | assigned gate/shift | gate kiosk |
| supervisor | shift.manage, handover.log, ticket.escalate | supervised area | (ops) |
| deputy_warden / hostel_manager | curfew/occupancy/leave/incident mgmt | assigned hostel | hostel console |
| mess_incharge / caretaker / staff / worker | mess/ticket/duties/task ops | assigned area | (ops) |
| emo | estate maintenance | estate | ops |
| exam_branch / exam_superintendent | exam logistics | exam scope | exam-branch / superintendent consoles |
| controller_examinations + 3 addl_controller_* | exam-subsystem APIs (no explicit cap arrays) | exam scope | **API-only (no console)** |
| hostel (legacy alias) | none — inert re-export of hostel_manager | n/a | none |
| T0 committees (10) | governance via `governance_matrix` + escalation (per-API RBAC follow-up) | institution governance | **no dedicated console** |
| learner | none security (view-only UX caps) | own learning data | learner console |
| warden | none — REMOVED (CHECK excludes; 0 holders) | n/a | none |

## Roles WITHOUT explicit capability arrays (API-boundary enforcement only)
From `02-matrices/role-permission-matrix.yaml` `api_enforced_only`:
exam_branch, exam_superintendent, emo, dean, controller_examinations,
addl_controller_academic, addl_controller_results, addl_controller_automation,
hostel, chief_warden. Their access is enforced at the API boundary via
`withAuthorization`/`withAdminMutation` + RLS, not client capability arrays.

## T0 committees — permission keys UNKNOWN
Registered in `config_roles_registry` only; per-API RBAC + escalation ladder +
quorum wiring lands in a follow-up. No API route lists them yet → they grant
**no** data-mutation surface today (additive, not permissive).
