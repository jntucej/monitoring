# Permission Catalog

Canonical permission vocabulary for Gate Monitor. Normalises every
capability to `resource_type : action : scope`. Generated from
`src/config/roles/*.ts capabilities[]` and `RBAC.md` (the authoritative
per-role capability matrix). Legacy `capability.id` strings are the stable
keys; do not invent new ids — add a row here + the config + a test.

## kind semantics
- `security` = fail-closed. The action is denied if the capability is absent.
- `ux` = fail-open. Presentation affordance; authoritative enforcement is the
  server API `withAuthorization` (not the cap).

## Catalogue (from `02-matrices/role-permission-matrix.yaml`, the canonical source)

| capability.id | resource : action : scope | kind | eligible roles | when (predicate) |
|---|---|---|---|---|
| campus.entry | campus : entry : own | security | student | always |
| campus.exit | campus : exit : own | security | student | always |
| credential.view | credential : view : own | security | student | always |
| movement.view | movement : view : own | ux | student | always |
| classes.view | classes : view : own | ux | student | always |
| attendance.view | attendance : view : own | ux | student | always |
| day.out.request | dayout : request : own | security | student | isDayScholar |
| hostel.leave.apply | hostel.leave : apply : own | security | student | hosteller + in-campus |
| hostel.leave.view | hostel.leave : view : own | ux | student | hosteller |
| curfew.view | curfew : view : own | ux | student | hosteller |
| hostel.occupancy.view | hostel.occupancy : view : own | ux | student | hosteller + in-campus |
| expected-return.view | expected-return : view : own | ux | student | hosteller-out-with-leave |
| overstay.view | overstay : view : own | security | student | overstay |
| return-gate.view | return-gate : view : own | ux | student | hosteller-out-with-leave |
| mess.off.request | mess : off-request : own | security | student | hosteller + in-campus |
| assignment.view / mess.view / marks.view / exams.view / fees.view / scholarships.view | *(each)* : view : own | ux | student | always |
| guardian.child.status/movement/attendance/mess.view | child : view : own-child | ux | guardian, parent | always |
| guardian.pass.request | pass : request : own-child | security | guardian, parent | always |
| guardian.pass.status.view | pass : status-view : own-child | ux | guardian, parent | always |
| guardian.visit.schedule | visit : schedule : own-child | security | guardian, parent | always |
| guardian.alerts.view | alerts : view : own-child | ux | guardian, parent | always |
| guardian.contact.otp | contact : otp : own-child | security | guardian, parent | always |
| faculty.class.confirm/review, roll.call, mark.amend, swap.request | class : * : assigned | security | faculty | assigned courses |
| hod.class.confirm.on_behalf, hod.exam.approve | *(dept)* : approve : dept | security | hod | `auth.departmentId` lock |
| oie.exam.manage, oie.dispute.resolve, oie.result.publish | exam : * : exam-scope | security | oie | exam stage |
| principal.quorum, principal.class.confirm.on_behalf, principal.emergency.command | governance/class/emergency : * : institution | security | principal | — |
| admin: gates/users/classes.manage, attendance.amend, complaints.route, audit.view, policy.draft | *(each)* : manage : institution | security | admin | — |
| sysadmin: users.manage, rbac.manage, audit.view, policy.publish, outbox.view, llm.circuit, emergency.command, retention.manage, drift.resolve | *(each)* : governance : system | security | sysadmin | — |
| operator.scan/exception.log/cctv.fault/manual-entry | gate : scan/log/fault : assigned-gate | security | operator | assigned gate/shift |
| supervisor.shift.manage/handover.log/ticket.escalate | shift/handover/ticket : * : supervised-area | security | supervisor | supervised area |
| deputy_warden: dw.curfew.manage/incident.ack/pass.approve/escalate | hostel : * : assigned-hostel | security | deputy_warden | assigned hostel |
| hostel_manager: hm.occupancy.manage/leave.approve/incident.resolve/escalate | hostel : * : assigned-hostel | security | hostel_manager | assigned hostel |
| mess_incharge: mess.menu.manage/special.approve | mess : manage : assigned-mess | security | mess_incharge | assigned mess |
| caretaker.ticket.create/assign/close | ticket : * : assigned-area | security | caretaker | assigned area |
| staff.duties.log/request.submit | duties/request : log/submit : own | security | staff | own |
| worker.tasks.complete/handover.log | tasks/handover : complete/log : assigned | security | worker | assigned task/shift |
| visitor.check-in | visit : check-in : own | security | visitor | own visit |
| learner.dashboard/courses/progress/assessments/resources | learning : view/take : own | ux | learner | always (view-only) |

## Not in this catalogue (deliberate)
- **T0 committees:** permission keys are `UNKNOWN` — registered only, no API
  route lists them. Do not add ids here until the per-API RBAC follow-up lands.
- **API-boundary-only roles** (dean, emo, exam_branch, exam_superintendent,
  controller_examinations, 3 addl_controller_*, hostel, chief_warden) have no
  explicit `capabilities[]` array; their access is enforced at the API boundary
  via `withAuthorization`/RLS. Add a row only when a capability id is actually
  introduced in `src/config/roles/*.ts`.
- **No speculative scopes.** `own`, `assigned-gate`, `assigned-hostel`,
  `exam-scope`, `dept`, `institution`, `system` are the only scopes used;
  each is backed by an authoritative attribute (`auth.departmentId`,
  `guardian_id`, `faculty_assignments`, `entity_scopes`, RLS).
