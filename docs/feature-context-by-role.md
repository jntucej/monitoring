# Feature Context by Role

What each user can actually do in Gate Monitor, per role. **Source of truth:** the RBAC capability matrix in `RBAC.md` (generated from `src/config/roles/*.ts`). Each feature lists its capability id, whether it is enforced as a **security** capability (server-side gate) or shown/hidden as **ux** (presentation), and the condition under which it appears (**when**). "always" = shown to every user of the role; other conditions (e.g. `hosteller + in-campus`) mean the feature only exists in that state.

> Note: this replaces the earlier terse bullet version. Routes/screens are intentionally not listed here — see `docs/evidence/CHECKLIST.md` and `UI_ROUTE_CENSUS.md` for the screen inventory.

> **Changed on 2026-12-25 — platform capabilities that apply on top of every role below:**
>
> - **`workspace.switch` (ux)** — user holds MULTIPLE workspaces
>   (`GET /api/me/workspaces` state = MULTIPLE). Header `ProfileSwitcher` /
>   `WorkspaceSwitcher` renders; picking one `PATCH /api/me/active-context
>   { workspaceId }` persists it to `workspace_preferences`. Single-workspace
>   users see their dashboard directly, no switcher.
> - **`data.entry.via-agent` (security)** — institutional data entry is
>   agent-driven (validate → fill gaps → commit → auto-wire → notify).
>   No free-form admin forms. Surfaces: `/sysadmin/agent-command-center`
>   (7 tabs, incl. Telegram Gateway), `/api/admin/imports/*`,
>   `/api/v1/identity/provisioning/imports/*`.
> - **`accountability.gap-register` (ux)** — the accountable role sees
>   pending configuration gaps as in-app notifications
>   (`event_type='class_config_gap'`, `block_key` per gap): HOD-missing
>   (dept), faculty-missing (class), timetable-missing (class),
>   unclassified-students. Each auto-resolves once fixed.
> - **Multi-role accounts:** a user may hold several roles at once
>   (`user_roles` junction + `user_assignments`). Every capability row above
>   is resolved against the *active* workspace, not `users.role` alone.

## Student

### Gate & movement

- **Enter campus** (`campus.entry` · security)
- **Exit campus** (`campus.exit` · security)
- **See my credential/QR** (`credential.view` · security)
- **See my gate movement** (`movement.view` · ux)
- **See which gate to return at** (`return-gate.view` · ux) — **when:** hosteller-out-with-leave

### Academics

- **See today's classes** (`classes.view` · ux)
- **See my assignments** (`assignment.view` · ux)
- **See my marks** (`marks.view` · ux)
- **See my exam schedule** (`exams.view` · ux)
- **See my fees** (`fees.view` · ux)
- **See my scholarships** (`scholarships.view` · ux)

### Attendance

- **See my attendance** (`attendance.view` · ux)

### Leave & passes

- **Request a day out** (`day.out.request` · security) — **when:** isDayScholar
- **Apply for hostel leave** (`hostel.leave.apply` · security) — **when:** hosteller + in-campus
- **See my leave status** (`hostel.leave.view` · ux) — **when:** hosteller

### Hostel & curfew

- **See curfew** (`curfew.view` · ux) — **when:** hosteller
- **See hostel room/block** (`hostel.occupancy.view` · ux) — **when:** hosteller + in-campus
- **See expected return** (`expected-return.view` · ux) — **when:** hosteller-out-with-leave
- **See overstay/late state** (`overstay.view` · security) — **when:** overstay

### Mess & dining

- **Request mess off** (`mess.off.request` · security) — **when:** hosteller + in-campus
- **See my mess token** (`mess.view` · ux)

## Guardian / Parent (inherited from guardian config)

### Family / guardian

- **View child's last-seen status** (`guardian.child.status.view` · ux)
- **View child's mess balance** (`guardian.child.mess.view` · ux)
- **Schedule a visit** (`guardian.visit.schedule` · security)
- **View curfew/emergency alerts** (`guardian.alerts.view` · ux)
- **Receive OTP/telephonic clearance** (`guardian.contact.otp` · security)

### Gate & movement

- **View child's gate movement** (`guardian.child.movement.view` · ux)

### Attendance

- **View child's attendance** (`guardian.child.attendance.view` · ux)

### Leave & passes

- **Request outing/home pass** (`guardian.pass.request` · security)
- **View pass clearance status** (`guardian.pass.status.view` · ux)

## Faculty

### Attendance

- **View my assigned classes** (`faculty.classes.view` · ux)
- **Confirm a class session** (`faculty.class.confirm` · security)
- **Review my class-session** (`faculty.class.review` · security)
- **Take roll call** (`faculty.roll.call` · security)
- **Amend attendance (if unlocked)** (`faculty.mark.amend` · security)
- **Request swap/cancellation** (`faculty.swap.request` · security)

## HOD

### Academics

- **View department roll-up** (`hod.dept.view` · ux)
- **Confirm a faculty's class on behalf** (`hod.class.confirm.on_behalf` · security)
- **View department results** (`hod.result.view` · ux)
- **Approve exam coordination** (`hod.exam.approve` · security)

## Principal

### Gate & movement

- **View campus-wide roll-up** (`principal.campus.view` · ux)

### Admin & governance

- **Two-person quorum (high-risk)** (`principal.quorum` · security)
- **Confirm a class on behalf** (`principal.class.confirm.on_behalf` · security)
- **View approval pipeline** (`principal.approvals.view` · ux)
- **Issue emergency commands** (`principal.emergency.command` · security)

## OIE

### Other

- **View candidate attendance** (`oie.candidate.view` · ux)
- **Resolve spot disputes** (`oie.dispute.resolve` · security)

### Academics

- **Manage exam logistics** (`oie.exam.manage` · security)
- **Publish results** (`oie.result.publish` · security)

### Operations & incidents

- **View hall-ticket gates** (`oie.hall.ticket.view` · ux)

## Vice Principal

### Other

- **Flag item to Principal** (`vp.bridge.flag` · ux)
- **View Principal bridge** (`vp.bridge.view` · ux)
- **Annotate department/decision** (`vp.notes.create` · ux)
- **View my delegations** (`delegation.vp.view` · ux)
- **Confirm faculty's class on their behalf** (`class.confirm.on_behalf` · ux)

### Academics

- **View live class state** (`dashboard.live-classes.view` · ux)
- **View exam coordination** (`exam.coordination.view` · ux)

### Gate & movement

- **View hostel aggregate (no PII)** (`hostel.aggregate.view` · ux)

## Admin

### Gate & movement

- **View campus overview** (`campus.view` · ux)

### Other

- **View gate status** (`gates.view` · ux)
- **Manage gates & devices** (`gates.manage` · security)

### Admin & governance

- **Manage users & roles** (`users.manage` · security)
- **View audit logs** (`audit.view` · security)
- **View active policies** (`policy.view` · ux)
- **Draft policy changes** (`policy.draft` · security)

### Academics

- **Manage classes & cohorts** (`classes.manage` · security)

### Attendance

- **View campus attendance** (`attendance.view` · ux)
- **Amend locked attendance** (`attendance.amend` · security)

### Operations & incidents

- **View complaint queue** (`complaints.view` · ux)
- **Route complaints to owners** (`complaints.route` · security)

## SysAdmin

### Admin & governance

- **View fleet posture** (`fleet.view` · ux)
- **View cron jobs** (`cron.view` · ux)
- **View config drift** (`drift.view` · ux)
- **Resolve drift** (`drift.resolve` · security)
- **Manage all user roles** (`users.manage` · security)
- **Manage RBAC capabilities** (`rbac.manage` · security)
- **View full audit logs** (`audit.view` · security)
- **Publish policy versions** (`policy.publish` · security)
- **View outbox & DLQ** (`outbox.view` · security)
- **Toggle LLM circuit breaker** (`llm.circuit` · security)
- **Issue emergency commands** (`emergency.command` · security)
- **Manage retention & archival** (`retention.manage` · security)

## Operator

### Gate & movement

- **Scan pass at gate** (`operator.scan` · security)
- **View recent scans** (`operator.recent.view` · ux)
- **View gate status** (`operator.status.view` · ux)
- **Log gate exception** (`operator.exception.log` · security)
- **View CCTV feeds** (`operator.cctv.view` · ux)
- **Raise camera fault ticket** (`operator.cctv.fault` · security)
- **Manual entry for valid pass** (`operator.manual-entry` · security)

## Supervisor

### Operations & incidents

- **View shift status** (`supervisor.shift.view` · ux)
- **Manage shifts & rosters** (`supervisor.shift.manage` · security)
- **View team on duty** (`supervisor.team.view` · ux)
- **View handover status** (`supervisor.handover.view` · ux)
- **Log shift handover** (`supervisor.handover.log` · security)
- **View open tickets** (`supervisor.ticket.view` · ux)
- **Escalate critical tickets** (`supervisor.ticket.escalate` · security)

### Gate & movement

- **View gate wall (live)** (`supervisor.gate.view` · ux)
- **View CCTV control room** (`supervisor.cctv.view` · ux)

## Deputy Warden

### Hostel & curfew

- **View curfew status** (`dw.curfew.view` · ux)
- **Manage curfew rules** (`dw.curfew.manage` · security)
- **View hostel occupancy** (`dw.occupancy.view` · ux)

### Gate & movement

- **View overnight gate log** (`dw.gate.view` · ux)

### Operations & incidents

- **View hostel incidents** (`dw.incident.view` · ux)
- **Acknowledge incidents** (`dw.incident.ack` · security)
- **Escalate to chief warden** (`dw.escalate` · security)

### Leave & passes

- **Approve gate passes (warden step)** (`dw.pass.approve` · security)

## Hostel Manager

### Hostel & curfew

- **View occupancy heatmap** (`hm.occupancy.view` · ux)
- **Manage room allocations** (`hm.occupancy.manage` · security)

### Leave & passes

- **View hostel leave queue** (`hm.leave.view` · ux)
- **Approve hostel leave** (`hm.leave.approve` · security)

### Operations & incidents

- **View hostel incidents** (`hm.incident.view` · ux)
- **Resolve incidents** (`hm.incident.resolve` · security)
- **Escalate to chief warden/deputy warden** (`hm.escalate` · security)

### Mess & dining

- **View mess rebate sync** (`hm.mess.rebate.view` · ux)

## Mess In-Charge

### Mess & dining

- **View mess eligibility reconciliation** (`mess.eligibility.view` · ux)
- **View today's menu** (`mess.menu.view` · ux)
- **Set/update menu** (`mess.menu.manage` · security)
- **View token scan count** (`mess.token.view` · ux)
- **View special item orders** (`mess.special.view` · ux)
- **Approve special items** (`mess.special.approve` · security)
- **View rebate sync** (`mess.rebate.view` · ux)

### Attendance

- **View meal attendance** (`mess.attendance.view` · ux)

## Caretaker

### Operations & incidents

- **View ticket queue** (`caretaker.ticket.view` · ux)
- **Create maintenance ticket** (`caretaker.ticket.create` · security)
- **Assign ticket to crew** (`caretaker.ticket.assign` · security)
- **Close ticket after verification** (`caretaker.ticket.close` · security)
- **View SLA timers** (`caretaker.slal.view` · ux)
- **View escalation status** (`caretaker.esc.view` · ux)
- **View evidence/CCTV refs** (`caretaker.evidence.view` · ux)
- **View emergency alerts** (`caretaker.emergency.view` · ux)

## Staff

### Other

- **View my duty roster** (`staff.duties.view` · ux)
- **Log duty completion** (`staff.duties.log` · security)
- **Submit leave/maintenance request** (`staff.request.submit` · security)
- **View my request status** (`staff.request.view` · ux)

### Operations & incidents

- **View shift schedule** (`staff.shift.view` · ux)
- **View open incidents** (`staff.incident.view` · ux)

### Mess & dining

- **View mess status** (`staff.mess.view` · ux)

## Worker

### Other

- **View my assigned tasks** (`worker.tasks.view` · ux)
- **Complete task** (`worker.tasks.complete` · security)

### Operations & incidents

- **View my shift** (`worker.shift.view` · ux)
- **View handover status** (`worker.handover.view` · ux)
- **Log handover** (`worker.handover.log` · security)
- **View my tickets** (`worker.ticket.view` · ux)

## Visitor

### Leave & passes

- **View my pass/QR** (`visitor.pass.view` · ux)

### Other

- **View visit countdown** (`visitor.visit.countdown` · ux)
- **View my host & gate info** (`visitor.host.view` · ux)
- **Check in at gate** (`visitor.check-in` · security)

### Gate & movement

- **View static campus wayfinding** (`visitor.campus.wayfinding.view` · ux)

## Roles without explicit capability arrays (use graphite baseline + withAuthorization guards)

_No capabilities listed in RBAC.md for this role — see `src/config/roles/`._
