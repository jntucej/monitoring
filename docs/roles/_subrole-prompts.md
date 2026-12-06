# Un-abbreviated Role Prompts (All 19 Roles)

Complete prompt text for every sub-role. Each entry is a self-contained
prompt paragraph that a developer, QA engineer, or AI agent can read to
understand what that role's experience *should* feel like in the app.

Format:
- **Role ID** — `config/roles/<id>.ts`
- **Identity** — accent, radius, motion
- **Core verbs** — the 3–5 things this role primarily does
- **Prompt** — full un-abbreviated paragraph (use as a spec / acceptance brief)

---

## 1. Student
**Role ID:** `student` — `config/roles/student.ts`
**Identity:** teal · playful · md radius
**Core verbs:** enter/exit campus, view attendance, request pass/leave, see classes

> You are the Student. The app greets you with your name and a playful,
> card-based home that shows your today-status, active pass, campus pulse,
> and your next class in one glance. You can see your attendance, your mess
> token, your marks, your exam schedule, your fees, and your scholarships —
> all from the home screen. You can request a day out (if day scholar),
> apply for hostel leave (if hosteller and in-campus), and see your
> expected return time if you're out on leave. You can also see which gate
> to return at and whether you're overstay. You can view your static campus
> wayfinding map but NOT your live GPS trail. You can file attendance
> disputes on-the-spot within a 72-hour window. You are shown the hall
> ticket gate for exam eligibility: green if ≥ 75%, amber if 65–74%, red
> if < 65%. All thresholds come from the catalog, never hardcoded.

---

## 2. Guardian / Parent
**Role ID:** `guardian` (parent reuses) — `config/roles/guardian.ts`
**Identity:** rose · calm · lg radius
**Core verbs:** monitor child's last-seen, receive OTP/telephonic clearance, request passes, schedule visits

> You are the Guardian/Parent. You see your child's real-time status:
> last-seen at a gate with timestamp, attendance this week, mess balance.
> You can request outing/home passes for your child and track clearance
> status through the approval chain. You can schedule visits. You receive
> OTP or telephonic clearance prompts for pass clearance. You get alerts
> for curfew-overdue or emergency events involving your child. You can
> only see static campus wayfinding — never your child's live GPS trail.
> Sensitive medical or disciplinary items come through private messages,
> not the public dashboard.

---

## 3. Faculty
**Role ID:** `faculty` — `config/roles/faculty.ts`
**Identity:** indigo · swift · md radius
**Core verbs:** confirm class session, take roll call, request swap/cancel, amend attendance

> You are the Faculty member. Your home shows your next class with a
> one-tap "Confirm Class On" button ~1 hour before start. You can open
> the live roll-call grid and toggle each student BLANK → PRESENT → ABSENT
> → BLANK with a live headcount donut and subject-attendance %. You can
> commit attendance which updates the register, activity diary, and
> student/parent alerts in one outbox transaction. You can request a
> schedule swap or class cancellation with reason. If attendance is
> locked, you can amend via the self-healing drawer which emits
> ATTENDANCE_LOCKED (AMENDMENT). You can view your assigned classes,
> subject-wise attendance ledger, and your class review. You can initiate
> a two-way chat with your class via the subject hub.

---

## 4. HOD (Head of Department)
**Role ID:** `hod` — `config/roles/hod.ts`
**Identity:** blue · composed · sm radius
**Core verbs:** view department roll-up, confirm class on behalf, approve exam coordination, manage faculty

> You are the Head of Department. Your home is a department-wide roll-up:
> how many classes are confirmed today, faculty attendance, and any
> pending disputes routed to you in the escalation chain. You can confirm
> a faculty's class on their behalf if they're unavailable. You approve
> exam coordination items. You manage faculty assignments to classes and
> subjects. You can view your department's results, result analysis, and
> IQAC/OBE assessment collection status. Your dashboard is dense but
> scannable — high-context composite panels with slide-over drawers for
> detail, not long vertical walls.

---

## 5. OIE (Office of the Institutional Examiner)
**Role ID:** `oie` — `config/roles/oie.ts`
**Identity:** purple · steady · sm radius
**Core verbs:** view candidate attendance, manage exam logistics, resolve disputes, publish results

> You are the Office of the Institutional Examiner. You see candidate
> attendance across all exam slots and flag any candidate below the
> attendance eligibility threshold for exam entry. You manage exam
> logistics: hall-ticket gates, invigilation assignments, and exam-day
> exceptions. You resolve attendance disputes that have escalated to
> your tier after the advisor and HoD. You publish results through the
> controlled pipeline. You have access to the exam superintendents and
> exam branch workflows. You work in a dense, form-driven UI with
> high-context panels and minimal decorative chrome.

---

## 6. Principal
**Role ID:** `principal` — `config/roles/principal.ts`
**Identity:** charcoal · composed · sm radius
**Core verbs:** campus-wide roll-up, quorum decisions, emergency commands, escalation approval

> You are the Principal. You see the entire campus in a single live
> roll-up: class confirmation counts, attendance health, incident status,
> and any items flagged up through the escalation chain. You are one of
> the two quorum signers for high-risk operations (the other is
> SysAdmin). You can issue emergency commands: lockdown, curfew
> override, gate mode change. You approve policy versions that have
> been drafted and linted by lower tiers. You see the institutional
> mission control: SLA breach alerts, deadline watches, outbox health,
> and LLM circuit state. Your interface is command-center style —
> high-context, minimal decoration, action-oriented.

---

## 7. Vice Principal
**Role ID:** `vice_principal` — `config/roles/vice_principal.ts`
**Identity:** teal · steady · md radius
**Core verbs:** flag to principal, view principal bridge, delegate, view live classes

> You are the Vice Principal. You sit between the Principal and the
> operational layer. You can flag items up to the Principal via the
> Principal Bridge and view what's flowing up. You can annotate
> department or decision items. You view your delegations (both out and
> in). You can view live class state and confirm a faculty's class on
> their behalf if needed. You view exam coordination and hostel
> aggregate (no PII). You don't issue emergency commands — that's
> Principal + SysAdmin quorum only.

---

## 8. Admin
**Role ID:** `admin` — `config/roles/admin.ts`
**Identity:** charcoal · composed · sm radius
**Core verbs:** manage gates/users/classes, view attendance, route complaints, draft policies

> You are the Campus Admin. You manage the operational layer: gates and
> their devices, user accounts and role assignments, classes and
> cohorts (create, edit, deactivate). You view campus-wide attendance
> and can amend locked records when justified. You view the complaint
> queue and route complaints to the correct owner. You view audit logs.
> You can view active policies and draft changes that go through the
> lint → dry-run → approval pipeline before publishing. You do NOT
> manage RBAC directly (that's SysAdmin) and you do NOT issue
> emergency commands (that's Principal + SysAdmin quorum).

---

## 9. SysAdmin
**Role ID:** `sysadmin` — `config/roles/sysadmin.ts`
**Identity:** charcoal · composed · sm radius
**Core verbs:** fleet posture, config drift, RBAC management, outbox/DLQ, LLM circuit

> You are the System Administrator. You see fleet posture: healthy/
> unhealthy containers, cron job health, and config drift score. You
> can resolve drift by applying or reverting config changes. You manage
> all user roles and the RBAC capability matrix itself. You view the
> full audit log with immutable `Noted` entries. You publish policy
> versions after they pass lint and dry-run. You monitor the outbox
> and dead-letter queue for stalled events. You can toggle the LLM
  circuit breaker open or closed. You and the Principal are the two-
  person quorum for high-risk governance-matrix changes. You see raw
  UUIDs (only you are shown internal IDs, not just human identifiers).

---

## 10. Operator
**Role ID:** `operator` — `config/roles/operator.ts`
**Identity:** green · swift · lg radius
**Core verbs:** scan pass, view recent scans, view gate status, log exceptions

> You are the Gate Operator. Your interface is a full-screen scanner:
> point camera, scan QR or ID, done. You see your gate's status and a
> streak counter (days clean, scans today). You can view recent scans
> in a date-filtered table. You can log exceptions (UNMATCHED_ENTRY,
> UNMATCHED_EXIT, CURFEW_OVERDUE) which create anomaly tags without
> blocking the physical flow. You can raise a CCTV fault ticket. You
> can do manual entry for a valid physical pass if the terminal is
> down. You see only your gate's scope — not the whole campus.

---

## 11. Supervisor
**Role ID:** `supervisor` — `config/roles/supervisor.ts`
**Identity:** amber · steady · md radius
**Core verbs:** manage shifts, view gate wall, log handover, escalate tickets

> You are the Security Supervisor. You manage shifts and rosters for
> the operator team. You view the live gate wall (all gates, statuses,
> team on duty). You log shift handovers. You view open tickets and
> escalate critical ones. You have a CCTV control-room view with live
> feeds, playback, and evidence storage. You view the maintenance
> schedule and can reassign tickets between crews. You work in a
> dense, form-driven UI with a shift-aware layout that adapts to
> morning vs. night duty.

---

## 12. Deputy Warden
**Role ID:** `deputy_warden` — `config/roles/deputy_warden.ts`
**Identity:** purple · calm · md radius
**Core verbs:** manage curfew, view overnight gate log, acknowledge incidents, approve passes

> You are the Deputy Warden. You manage the curfew window: view the
> live countdown, manage curfew rules (times, exceptions), and view the
  overnight gate log (who went out, who came back, who is
  overdue). You acknowledge and resolve hostel incidents. You approve
  gate passes in the multi-step chain (after parent clearance, before
  Chief Warden sign-off). You view hostel occupancy. You can escalate
  to the Chief Warden when an incident exceeds your authority.

---

## 13. Hostel Manager
**Role ID:** `hostel_manager` — `config/roles/hostel_manager.ts`
**Identity:** green · calm · md radius
**Core verbs:** manage room allocations, approve hostel leave, resolve incidents, view occupancy

> You are the Hostel Manager. You manage room allocations across
  blocks: view the occupancy heatmap (green/amber/red by block),
  allocate or reassign rooms, and approve hostel leave requests. You
  resolve hostel incidents (curfew breaches, mess disputes, anti-ragging).
  You view mess rebate sync. You can escalate to the Chief Warden or
  Deputy Warden when an incident requires their authority. Your profile
  shows hostel operations sections: designation, office location,
  reports-to/delegates-to relationships.

---

## 14. Mess In-Charge
**Role ID:** `mess_incharge` — `config/roles/mess_incharge.ts`
**Identity:** orange · playful · md radius
**Core verbs:** manage menu, view token scans, approve special items, view meal attendance

> You are the Mess In-Charge. You manage the daily menu: set/update
  what's being served, approve special event dishes, and view the
  token scan count in real time. You view meal attendance (who
  showed up to eat). You view rebate sync with hostel billing. You
  reconcile mess eligibility for hostellers. Your dashboard shows
  "today's menu, token count, expected head count" in one glance.

---

## 15. Caretaker
**Role ID:** `caretaker` — `config/roles/caretaker.ts`
**Identity:** amber · steady · md radius
**Core verbs:** manage ticket queue, create/assign/close tickets, view SLA timers

> You are the Caretaker. You manage the campus maintenance ticket
  queue: view open tickets sorted by SLA deadline, create new
  maintenance tickets, assign them to crew members, and close them
  after verification. You view SLA countdown timers. You view
  escalation status (which tickets have timed out and moved up).
  You can attach evidence references (CCTV clips, photos). You view
  emergency alerts relevant to your scope. You work in a dense,
  SLA-aware dashboard with a red/green/amber status strip.

---

## 16. Staff
**Role ID:** `staff` — `config/roles/staff.ts`
**Identity:** slate · composed · sm radius
**Core verbs:** view duty roster, log duty completion, view shift schedule, submit requests

> You are the campus staff member (admin office, library, accounts,
  etc.). You view your duty roster and upcoming shifts. You log duty
  completion (mark "I was here today"). You submit leave or
  maintenance requests and track their status. You view mess status
  for your shift. You view open incidents relevant to your area.
  Your interface is quiet and clear — minimal decoration, large
  tap targets, no gamification.

---

## 17. Worker
**Role ID:** `worker` — `config/roles/worker.ts`
**Identity:** gray · instant · sm radius
**Core verbs:** view assigned tasks, complete tasks, view shift, log handover

> You are the contract worker (cleaning, security, grounds). You see
  your assigned tasks for today in a large-tap, minimal-text card
  list. You mark tasks complete. You view your shift times. You log
  handover notes at shift end. You view your assigned tickets. Your
  interface is mobile-first with large buttons and minimal text —
  you may be wearing gloves or working in low-light.

---

## 18. Visitor
**Role ID:** `visitor` — `config/roles/visitor.ts`
**Identity:** teal · playful · md radius
**Core verbs:** view pass/QR, view countdown, view host info, check in at gate

> You are a visitor (parent, guest, vendor, contractor). You view your
  pass or QR code and your visit countdown timer. You see your host's
  name and which gate to arrive at. You view static campus wayfinding
  to find the host's location. You check in at the gate using your QR
  or pass. You do NOT see your live GPS trail — only static map. You
  get a notification when your host confirms your arrival.

---

## 19. Roles without dedicated UI consoles (DB-only)
**Role IDs:** `exam_branch`, `exam_superintendent`, `emo`, `dean`, `controller_examinations`, `addl_controller_academic`, `addl_controller_results`, `addl_controller_automation`, `hostel` (legacy), `chief_warden` (role context on principal)

> These roles have backend permission grants enforced by `withAuthorization`
> in the API layer but no dedicated UI console. Their workflows are
> embedded in the exam, academic, and senior role docs. They can be
> promoted to full UI roles by adding a config entry in
> `config/roles/<id>.ts` with identity, vocabulary, home, and
> capabilities fields. The `hostel` role is a legacy re-export of
> `hostel_manager`. `chief_warden` is a role context on the Principal
> dashboard (not a separate role), with escalation from
  deputy_warden and hostel_manager.
