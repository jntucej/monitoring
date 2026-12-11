# Page Context by Role

Every screen in Gate Monitor (`src/app/**/page.tsx`, 633 pages). For each page: what it is (title) and what's on it / when you use it (section headings, static labels, ContextSituationBar purpose, endpoints, or redirect target). Pages grouped by role/route segment.

> Source of truth: the page files themselves. Who can reach a page is decided by route-level RBAC (`AuthGuard allowedRoles`) + capabilities (`hasCapability`); see `RBAC.md` and `docs/feature-context-by-role.md`.

## about

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/about` | About the Campus Portal | Accreditation; Programmes; Campus; What the portal does |

## admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(admin)/admin/academic-automation` | Academic Automation | Academic Automation Engine — Configure automated academic intervention workflows, event-driven rules, and autonomy thresholds without code deployments. |
| `/(admin)/admin/academic` | Admin Academic | Batch Academic Progression |
| `/(admin)/admin/alerts` | What happened | Alert Center — Triage real-time campus perimeter, attendance, hardware, and curfew security incidents across all gates. |
| `/(admin)/admin/alumni` | Overview | Alumni Directory — Review and audit de-provisioned student accounts who have graduated or formally completed checkout. |
| `/(admin)/admin/analytics/advanced` | Advanced Analytics | Advanced Analytics — Analyze high-dimensional campus transit patterns, anomalies, and multi-factor telemetry correlations. — Deep telemetry intelligence and cross-dimensional correlation models across campus operations. |
| `/(admin)/admin/analytics/occupancy` | Occupancy | Hostel Occupancy — Monitor real-time residential hostel capacity, live building occupancy, and zoned headcounts across campus. — Tracking active residents, visitor check-ins, and hostel vacancy levels in real time. |
| `/(admin)/admin/analytics` | Admin Analytics | Campus Analytics — Analyze campus entry/exit traffic volume, peak occupancy periods, and department activity trends. |
| `/(admin)/admin/analytics/predictive` | Predictive Analytics | Analytics Predictive — Manage and monitor analytics predictive for campus operations. — Review current analytics predictive state and take action below. |
| `/(admin)/admin/analytics/sustainability` | Sustainability | Sustainability Analytics — Track campus-wide energy, waste, and resource consumption against sustainability targets and regulatory reporting windows. — Review the current sustainability state and export reports below. |
| `/(admin)/admin/analytics/traffic` | Traffic | Traffic Analytics — Analyze live and historical gate throughput, occupancy, and entry/exit patterns to spot bottlenecks. — Review the current traffic state and export reports below. |
| `/(admin)/admin/analytics/users` | User Analytics | User Demographics & Activity — Analyze user demographics, role distribution, and identity trends across campus. — Tracking user lifecycle, account activation rates, and cross-department enrollment trends. |
| `/(admin)/admin/announcements` | Announcements | Publish, schedule, and manage campus-wide notices — Publish, schedule, and manage campus-wide notices — Review current publish, schedule, and manage campus-wide notices state and take action below. |
| `/(admin)/admin/anti-ragging-config` | Anti Ragging Config | Anti Ragging Config — Manage and monitor anti ragging config for campus operations. — Review current anti ragging config state and take action below. |
| `/(admin)/admin/assignment-tree` | Admin Assignment Tree | Assignment Tree — Manage and monitor assignment tree for campus operations. — Review current assignment tree state and take action below. |
| `/(admin)/admin/attendance/bulk-import` | Admin Attendance Bulk Import | Import attendance entries for a date from CSV. Existing roll+date pairs are skipped. — Import attendance entries for a date from CSV. Existing roll+date pairs are skipped. — Review current import attendance entries for a date from csv. existing roll+date pairs are skipped. state and take action below. |
| `/(admin)/admin/attendance/hierarchy` | Hierarchy Attendance | — |
| `/(admin)/admin/attendance` | Overview | Attendance — Manage and monitor attendance for campus operations. |
| `/(admin)/admin/attendance/reconciliation` | Admin Reconciliation | Presence vs. Attendance Reconciliation — Anomaly center: bunking, proxy risk, short shifts, uncovered posts — Resolve, dismiss, or forward with full context. |
| `/(admin)/admin/audit-logs` | Admin Audit Logs | Audit Logs — Manage and monitor audit logs for campus operations. — Review current audit logs state and take action below. |
| `/(admin)/admin/cases` | Overview | The case register behind the institutional decision architecture — The case register behind the institutional decision architecture — Review current the case register behind the institutional decision architecture state and take action below. |
| `/(admin)/admin/circulars` | Admin Circulars | — |
| `/(admin)/admin/classes/[id]` | — | Class Roster — View and manage the student roster for this class. |
| `/(admin)/admin/classes/[id]/timetable` | Admin Class Timetable | Configure Timetable — Configure the weekly timetable for this class: assign subjects, faculty, and time slots. — Set up periods, subjects, and faculty for this class. |
| `/(admin)/admin/classes/lifecycle` | Class Lifecycle | Class Lifecycle — Drive classes from draft → active → term ops → rollover → completion without redeploy. — Select a stage below to configure, monitor, or advance classes. |
| `/(admin)/admin/classes` | Overview | Teaching groups by department, year, and section — Teaching groups by department, year, and section — Review current teaching groups by department, year, and section state and take action below. |
| `/(admin)/admin/complaints/categories` | Categories | Complaints Categories — Manage and monitor complaints categories for campus operations. — Review current complaints categories state and take action below. |
| `/(admin)/admin/complaints/chains` | Overview | Complaints Chains — Manage and monitor complaints chains for campus operations. — Review current complaints chains state and take action below. |
| `/(admin)/admin/dashboard` | Admin Dashboard | — |
| `/(admin)/admin/departments/import` | Admin Departments Import | Department Bulk Import — Bulk import departments/branches from CSV. — Upload a CSV to create departments in bulk. |
| `/(admin)/admin/departments` | Overview | Department structure and headcount across campus — Department structure and headcount across campus — Review current department structure and headcount across campus state and take action below. |
| `/(admin)/admin/events` | Admin Events | Upcoming campus events and registration volume — Upcoming campus events and registration volume — Review current upcoming campus events and registration volume state and take action below. |
| `/(admin)/admin/exceptions` | Admin Exceptions | Today's flagged, denied, manual, and corrected gate scans across every gate — Today's flagged, denied, manual, and corrected gate scans across every gate — Review current today's flagged, denied, manual, and corrected gate scans across every gate state and take action below. |
| `/(admin)/admin/faculty-assignments` | Admin Faculty Assignments | Assign faculty to classes and subjects — Assign faculty to classes and subjects — Review current assign faculty to classes and subjects state and take action below. |
| `/(admin)/admin/faculty/[id]` | Admin Faculty Detail | Class assignments and attendance summary — Class assignments and attendance summary — Review current class assignments and attendance summary state and take action below. |
| `/(admin)/admin/faculty` | Admin Faculty | Faculty — Manage and monitor faculty for campus operations. — Review current faculty state and take action below. |
| `/(admin)/admin/gate-device-configuration` | Admin Gate Device Configuration | Gate roster, schedules, and per-device settings — Gate roster, schedules, and per-device settings — Review current gate roster, schedules, and per-device settings state and take action below. |
| `/(admin)/admin/gates/[id]` | Gate Detail | Admin Gates — Inspect a single gate's live status, recent scan log, and device health for that entry point. — Review the current state and take action below. |
| `/(admin)/admin/gates` | Admin Gates | New Gate |
| `/(admin)/admin/gates/schedule` | Gate Schedule | Gates Schedule — Manage and monitor gates schedule for campus operations. — Review current gates schedule state and take action below. |
| `/(admin)/admin/health` | System Health | Health — Manage and monitor health for campus operations. — Review current health state and take action below. |
| `/(admin)/admin/holidays` | Admin Holidays | Upcoming Holidays |
| `/(admin)/admin/institutional-configuration` | Admin Institutional Configuration | Manage institutional settings. Sysadmin-only sections are read-only here. — Manage institutional settings. Sysadmin-only sections are read-only here. — Review current manage institutional settings. sysadmin-only sections are read-only here. state and take action below. |
| `/(admin)/admin/kb` | Admin Kb | Ingest policy and SOP documents into the on-campus RAG knowledge base — Ingest policy and SOP documents into the on-campus RAG knowledge base — Review current ingest policy and sop documents into the on-campus rag knowledge base state and take action below. |
| `/(admin)/admin/lockdown` | Admin Lockdown | Broadcast or lift a campus-wide gate lockdown — Broadcast or lift a campus-wide gate lockdown — Review current broadcast or lift a campus-wide gate lockdown state and take action below. |
| `/(admin)/admin/mess/analytics` | Admin Mess Analytics | Historical meal-day counts — declared vs confirmed vs no-show — Historical meal-day counts — declared vs confirmed vs no-show — Review current historical meal-day counts — declared vs confirmed vs no-show state and take action below. |
| `/(admin)/admin/mess/days` | Admin Mess Days | Set the date, type, serving window and which menu items are on — Set the date, type, serving window and which menu items are on — Review current set the date, type, serving window and which menu items are on state and take action below. |
| `/(admin)/admin/mess/items` | Admin Mess Items | Items students can select as their primary or sub-item — Items students can select as their primary or sub-item — Review current items students can select as their primary or sub-item state and take action below. |
| `/(admin)/admin/mess` | Admin Mess | — |
| `/(admin)/admin/mess/today` | Admin Mess Today | Today's menu, token status, and serving counts — Today's menu, token status, and serving counts — Review current today's menu, token status, and serving counts state and take action below. |
| `/(admin)/admin/movements` | Admin Movements | Movement & Presence Ledger — Unified 5-role movement and in-college presence ledger — Click any ring or heatmap cell to drill into a person or gate-hour. |
| `/(admin)/admin/notification-settings` | Admin Notification Settings | Channel volume; Delivery queue depth |
| `/(admin)/admin/occupancy` | Occupancy | People Presence — 5-role matrix |
| `/(admin)/admin/ops` | Event | Uses: /api/admin/jobs/overview |
| `/(admin)/admin/overview` | Overview | Live Telemetry &amp; Infographics |
| `/(admin)/admin` | Admin Dashboard | — |
| `/(admin)/admin/parents` | Overview | Parents & Guardians — Manage and monitor parents & guardians for campus operations. — Review current parents & guardians state and take action below. |
| `/(admin)/admin/passes` | Overview | Outing, day-pass, and home-out pass records — Outing, day-pass, and home-out pass records — Review current outing, day-pass, and home-out pass records state and take action below. |
| `/(admin)/admin/permission-policies` | Admin Permission Policies | Workflow stage definitions, SLAs, and open approval requests — Workflow stage definitions, SLAs, and open approval requests — Review current workflow stage definitions, slas, and open approval requests state and take action below. |
| `/(admin)/admin/profile/appearance` | Admin Profile Appearance | Profile · Appearance — Adjust your personal appearance preferences — theme, density, and dashboard layout. — Your appearance settings persist across all devices signed in to this account. |
| `/(admin)/admin/profile` | Admin Profile | — |
| `/(admin)/admin/profile/personal` | Admin Profile Personal | Profile · Personal — Review and update your personal contact details, role, and institutional identifiers. — Your profile details stay in sync with the institutional user registry. |
| `/(admin)/admin/profile/security` | Admin Profile Security | Profile · Security — Manage your password, active sessions, and two-factor authentication for your admin account. — Keep your admin credentials current — inactive or exposed sessions are a top escalation trigger. |
| `/(admin)/admin/reports` | Admin Reports | Reports — Manage and monitor reports for campus operations. — Review current reports state and take action below. |
| `/(admin)/admin/roles` | Admin Roles | Role hierarchy; Membership by role |
| `/(admin)/admin/sessions` | Revoke failed | Active Sessions — Monitor live JWT and refresh-token sessions and revoke stale or suspicious access. |
| `/(admin)/admin/settings` | Admin Settings | Configure dynamic system preferences and institutional records — Configure dynamic system preferences and institutional records — Review current configure dynamic system preferences and institutional records state and take action below. |
| `/(admin)/admin/sms/compose` | Admin Sms Compose | Compose and queue bulk SMS to campus segments or individual recipients. — Compose and queue bulk SMS to campus segments or individual recipients. — Review current compose and queue bulk sms to campus segments or individual recipients. state and take action below. |
| `/(admin)/admin/sms/queue` | Admin Sms Queue | Monitor queued, sent, delivered and failed SMS messages. — Monitor queued, sent, delivered and failed SMS messages. — Review current monitor queued, sent, delivered and failed sms messages. state and take action below. |
| `/(admin)/admin/staff/[id]` | Admin Staff Detail | Duty roster, leave history, and contact info — Duty roster, leave history, and contact info — Review current duty roster, leave history, and contact info state and take action below. |
| `/(admin)/admin/staff` | Overview | Teaching, support, and worker roster with department breakdown — Teaching, support, and worker roster with department breakdown — Review current teaching, support, and worker roster with department breakdown state and take action below. |
| `/(admin)/admin/student-representatives` | Reps | Student Representatives — Manage and monitor student representatives for campus operations. — Review current student representatives state and take action below. |
| `/(admin)/admin/students/[id]` | Admin Student Detail | Full record, movement history, flags, and guardian link — Full record, movement history, flags, and guardian link — Review current full record, movement history, flags, and guardian link state and take action below. |
| `/(admin)/admin/students/import` | Admin Students Import | CSV provisioning with two-phase validation. The role column is read from the CSV; existing students are skipped, never overwritten. — CSV provisioning with two-phase validation. The role column is read from the CSV; existing students are skipped, never overwritten. — Review current csv provisioning with two-phase validation. the role column is read from the csv; existing students are skipped, never overwritten. state and take action below. |
| `/(admin)/admin/students` | Overview | Full student roster with department, year, and hostel state — Full student roster with department, year, and hostel state — Review current full student roster with department, year, and hostel state state and take action below. |
| `/(admin)/admin/subjects` | Admin Subjects | Subject catalog across departments (read-only) — Subject catalog across departments (read-only) — Review current subject catalog across departments (read-only) state and take action below. |
| `/(admin)/admin/support` | Admin Support | Tickets, escalation queue, and SLA tracking — Tickets, escalation queue, and SLA tracking — Review current tickets, escalation queue, and sla tracking state and take action below. |
| `/(admin)/admin/sustainability` | Sustainability | Energy, water, and carbon-footprint tracking — Energy, water, and carbon-footprint tracking — Review current energy, water, and carbon-footprint tracking state and take action below. |
| `/(admin)/admin/users` | Overview | Users — Manage and monitor users for campus operations. — Review current users state and take action below. |
| `/(admin)/admin/visitors` | Admin Visitors | Live check-in / check-out board and visit records — Live check-in / check-out board and visit records — Review current live check-in / check-out board and visit records state and take action below. |
| `/(admin)/admin/workers/[id]` | Worker Detail | Worker Movement & Shift Detail — Drilled from the workers roster or a KPI card. |
| `/(admin)/admin/workers` | Admin Workers | Workers — Manage and monitor workers for campus operations. — Review current workers state and take action below. |
| `/(admin)/admin/workflow-configuration` | Admin Workflow Configuration | Pass types, pending requests, and approval routing — Pass types, pending requests, and approval routing — Review current pass types, pending requests, and approval routing state and take action below. |
| `/admin/duty-schedule` | Duty Schedule | Recurring shifts; This week's shifts |
| `/admin/hierarchy` | Hierarchy Admin | — |
| `/admin/hostel-structure` | Building created | Buildings |
| `/admin/profile-config` | Profile Configuration | — |
| `/admin/spatial-map` | Admin Spatial Map | — |

## alerts

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/alerts/[id]` | Alert Detail | Incident — Inspect one incident in full and decide whether it needs action. |

## autopilot

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/autopilot` | Autopilot | AUTOPILOT Control Plane — Control and monitor AUTOPILOT runtime missions, policy gates, and model execution telemetry — Rust-powered autonomic core operating within Debian hardware limits and tenant isolation bounds. |

## bootstrap

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/bootstrap` | Bootstrap | Uses: /api/auth/bootstrap |

## campus

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/campus/events/[id]` | Campus Event Detail | Campus Event — See a campus event in full: schedule, venue, capacity, and your own registration. |
| `/campus` | Campus Engagement | Campus Life Hub — Track your campus engagement, personal achievements, announcements, and activity feeds. — Explore real-time event updates, meal schedules, peer feeds, and personalized semester milestones. |

## caretaker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/caretaker/audit` | Caretaker Audit | Caretaker Audit Report — Complete audit trail of every pass you approved — from creation through the full chain to final disposition |
| `/(approver)/caretaker/complaints/[id]` | Page | Complaint Inspection & Repair — Investigate assigned facility complaints, record physical repairs, and update ticket resolution status — Inspect reported facility defects, log on-site worker actions, and resolve hostel maintenance tickets. |
| `/(approver)/caretaker/complaints` | Caretaker Complaints Index | — |
| `/(approver)/caretaker/duty` | Caretaker Duty | Today; My standing schedule |
| `/(approver)/caretaker/home` | Caretaker | Facilities & Maintenance Overview — Maintain hostel facility operations, monitor physical infrastructure tasks, and oversee on-ground workers — Monitor real-time hostel maintenance boards, track urgent repairs, and coordinate facility tasks. |
| `/(approver)/caretaker/maintenance` | Caretaker Maintenance | Review and resolve hostel maintenance requests, track repair SLAs, and verify facility completion |
| `/(approver)/caretaker/mess` | Caretaker Mess | Report Mess Issue |
| `/(approver)/caretaker/mess/presence` | Caretaker Meal Presence | Uses: /api/caretaker/mess/presence |
| `/(approver)/caretaker` | Page | Caretaker Complaint Queue — Review and manage hostel complaint queues, triage student facility issues, and track resolutions — Triage student facility complaints, assign maintenance personnel, and close resolved issues. |
| `/(approver)/caretaker/profile` | Caretaker Profile | — |
| `/(approver)/caretaker/roster` | Caretaker Roster | Live view of your assigned hostel — who's inside, per block and room, with occupancy. |
| `/(approver)/caretaker/students/[id]` | Caretaker Student Detail | Gate Pass History |
| `/(approver)/caretaker/students` | Caretaker Students | Uses: /api/caretaker/students |
| `/(approver)/caretaker/workers` | Caretaker Workers | Facility Staff & Shifts — Monitor on-duty facility workers, track shift coverage, and audit gate-logged worker activity |

## chat

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/chat` | — | Uses: /api/chat/groups, /api/chat/announcements/dispatch, /api/circulars/ocr-classify |

## circulars

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/circulars/share/[token]` | Shared Circular | Relay Chain |

## class-advisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-advisor/spatial-map` | Class Advisor Spatial Map | — |

## class-sessions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-sessions/[sessionId]` | Class Session Detail | Session Detail — See one period in full: schedule, teacher, roster attendance, and reviews. |

## dean

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/dean/spatial-map` | Dean Spatial Map | — |

## deputy-warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/deputy-warden/complaints/[id]` | Page | Complaint Detail & Escalation — Review escalation timeline, assess hostel disciplinary or safety complaints, and take corrective action — Inspect incident chronology, record warden notes, and advance disciplinary or safety complaint resolutions. |
| `/(approver)/deputy-warden/complaints` | Page | Hostel Complaints Queue — Review and manage hostel complaint queues, address safety and living conditions, and escalate when necessary — Monitor escalated grievances, assign hostel caretaker actions, and resolve resident complaints. |
| `/(approver)/deputy-warden/curfew-oversight` | Deputy Warden Curfew Oversight | Hostel Curfew Monitoring — Monitor hostel curfew compliance, overnight gate movement, and late-return requests — Review live curfew status, check overnight gate scans, or process pending leave requests. |
| `/(approver)/deputy-warden/curfew` | Page | — |
| `/(approver)/deputy-warden/daily-overview` | Outpass Queue | Monitor daily campus hostel operations, verify gate movement metrics, and maintain shift readiness |
| `/(approver)/deputy-warden/decision-history` | Deputy Warden Decision History | Audit past approval decisions, track decision latency, and review resolved hostel permissions |
| `/(approver)/deputy-warden/delegated-approvals` | Deputy Warden Delegated Approvals | Review permission requests within explicit warden delegation scope and escalate out-of-scope requests |
| `/(approver)/deputy-warden/gate-movement` | Deputy Warden Gatemovement | Monitor live campus gate movements, track entry/exit throughput, and identify perimeter anomalies |
| `/(approver)/deputy-warden/hierarchy` | Deputy Warden Hierarchy | — |
| `/(approver)/deputy-warden/home` | Deputy Warden | Hostel Delegation & Discipline Dashboard — Supervise hostel safety, process escalated outpass permissions, and ensure residential discipline — Review active hostel permissions on the Kanban board, audit delegation status, and inspect alerts. |
| `/(approver)/deputy-warden/incident-reporting` | Deputy Warden Incidents | Review and record hostel security incidents, track emergency alerts, and coordinate escalations |
| `/(approver)/deputy-warden/leave-requests` | Deputy Warden Leave | Hostel Leave Requests Review — Review and adjudicate extended hostel leave applications, verify parent consent, and record leave approvals — Process resident leave and vacation requests awaiting hostel level-2 review and forward decisions. |
| `/(approver)/deputy-warden` | Deputy Warden Outpass | Hostel Outpass Decision Queue — Authorize or escalate hostel outpass requests, enforce curfew policies, and monitor residential exits — Approve, reject, or forward hostel outpasses. Review resident destination, time window, and parental consent. |
| `/(approver)/deputy-warden/profile` | Deputy Warden Profile | — |
| `/(approver)/deputy-warden/shift-handover` | Deputy Warden Handover | Review shift logs, maintain continuity across warden shifts, and record operational handover briefings — Inspect operator and supervisor shift handovers, log critical hostel observations, and ensure operational readiness. |

## directory

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/directory` | Directory | — |

## emo

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/emo/complaints/[id]` | Page | Electrical Fault Detail — Investigate electrical breakdown details, coordinate repair work, and document resolution — Inspect reported electrical faults, assign repair crews, and record technician notes. |
| `/(approver)/emo/complaints` | Page | Electrical Complaints Console — Review electrical complaints, assign technicians, and log repair completions — Monitor and resolve electrical tickets across labs, departments, and residential blocks. |
| `/(approver)/emo` | Emo Landing | Electrical Maintenance Queue — Triage campus electrical breakdowns, assign electrician work orders, and restore lab power |
| `/(approver)/emo/profile` | Emo Profile | — |

## exam

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/exam/permissions/oie` | Exam Permissions Oie | OIE Exam Permissions — Review and adjudicate pending candidate exam clearance and permission requests — Adjudicate exam-day hall permits and student clearance approvals. |
| `/(approver)/exam/permissions` | Exam Permissions | — |
| `/(approver)/exam/permissions/vice-principal` | Exam Permissions Vp | VP Exam Permissions — Review and adjudicate escalated exam clearance and prerequisite permission tickets — Adjudicate escalated exam hall tickets and student clearance approvals. |
| `/exam/superintendent/hierarchy` | Exam Superintendent Hierarchy | — |
| `/exam/superintendent/home` | Exam Superintendent | Today Overview — Coordinate examination session halls, monitor invigilator attendance, and log hall incidents. — Supervise live exam hall operations, room clearances, and session progression. |
| `/exam/superintendent/incidents` | Exam Superintendent Incidents | Exam Incidents — Record and track examination hall incidents, malpractice reports, and room irregularities. |
| `/exam/superintendent` | Exam Superintendent Access | Exam Access Desk — Verify candidate credentials, door clearances, and exam room admittance authorizations. |
| `/exam/superintendent/reports` | Exam Superintendent Reports | Superintendent Reports — Generate hall occupancy summaries, invigilator duty reports, and session debriefs. — Export session summary metrics, room audit counts, and student attendance logs. |
| `/exam/superintendent/schedule` | Exam Superintendent Schedule | Exam Schedule — Monitor examination timetables, room seating schedules, and slot allocations. |

## exam-branch

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-branch/calendar` | Exam Branch Calendar | Exam Calendar — Review institutional academic schedules, examination sessions, and hall booking calendars. |
| `/exam-branch/discrepancies` | Exam Branch Discrepancies | Exam Discrepancies — Detect and resolve candidate identity mismatches, hall inconsistencies, and attendance flags. |
| `/exam-branch/docs` | Exam Branch Docs | Exam Documentation — Access exam regulations, circular templates, and operational documentation. — Browse institutional guidelines, seating rubrics, and examination SOPs. |
| `/exam-branch/hierarchy` | Exam Branch Hierarchy | — |
| `/exam-branch/home` | Exam Branch | Today Overview — Coordinate exam hall clearances, prepare OIE submissions, and track candidate passes. — Monitor daily examination desk metrics, candidate queues, and verification logs. |
| `/exam-branch/oie-approval-requests` | Overview | OIE Approval Queue — Review exam clearance requests pending OIE decision and track escalation bottlenecks. |
| `/exam-branch/oie-handoff` | Exam Branch Oiehandoff | OIE Handoff — Batch forward verified student clearance bundles to the OIE for sign-off. |
| `/exam-branch` | Exam Branch Pass Queue | Exam Pass Queue — Review and process student examination passes and clearance workflows. |
| `/exam-branch/profile` | Exam Branch Profile | — |
| `/exam-branch/records` | Overview | Exam Records — Search and inspect student hall registrations, historical admit cards, and clearance logs. |
| `/exam-branch/reports` | Exam Branch Reports | Exam Reports — Generate examination operational reports, hall occupancy metrics, and attendance analysis. — Export pass volumes, clearance response times, and department-level exam analytics. |
| `/exam-branch/spatial-map` | Exam Branch Spatial Map | — |
| `/exam-branch/verification` | Exam Branch Verification | Exam Verification — Verify candidate credentials against seating plans, exam passes, and presence rolls. |

## exam-superintendent

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-superintendent/spatial-map` | Exam Superintendent Spatial Map | — |

## faculty

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/faculty/academics` | Faculty Academics | — |
| `/faculty/assignments/[assignmentId]` | Faculty Assignment Detail | Uses: /api/assignments |
| `/faculty/assignments` | Faculty Assignments | Uses: /api/faculty/assignments |
| `/faculty/attendance/command-center` | Attendance Command Center | Attendance Command Center |
| `/faculty/attendance/live/[id]` | Session Detail | Uses: /api/faculty/attendance/session |
| `/faculty/attendance/live` | Live Attendance | Uses: /api/faculty/attendance/session |
| `/faculty/attendance` | Faculty Attendance | Uses: /api/faculty/attendance/lock, /api/faculty/state/gatekeeper |
| `/faculty/attendance/pre-class` | Pre Class Attendance | Pre-Class & Attendance — Confirm upcoming periods, take roll call, monitor headcounts and attendance standing. |
| `/faculty/attendance/take` | Take Attendance | Uses: /api/faculty/attendance/take, /api/faculty/attendance |
| `/faculty/bridge` | Legacy Bridge | — |
| `/faculty/evaluations` | Legacy Evaluations | — |
| `/faculty/internal-exams` | Legacy Internal Exams | — |
| `/faculty/marks` | Faculty Marks | Uses: /api/faculty/marks, /api/faculty/state/gatekeeper, /api/faculty/marks/submit |
| `/faculty/marks/student/[studentId]` | Faculty Student Mark | — |
| `/faculty/materials` | Faculty Materials | Uses: /api/faculty/study-materials |
| `/faculty/mentees/[studentId]` | Faculty Mentee Detail | — |
| `/faculty/mentees` | Legacy Mentees | — |
| `/faculty` | Faculty | — |
| `/faculty/periods/[periodNo]` | Faculty Period | — |
| `/faculty/profile` | Faculty Profile | — |
| `/faculty/schedule` | Faculty Schedule | Uses: /api/class-sessions/confirmations/today |
| `/faculty/spatial-map` | Faculty Spatial Map | — |

## family

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(family)/family` | Family | — |
| `/(family)/family/passes` | Family Passes | — |

## forbidden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/forbidden` | Forbidden | Access Control Gate — Enforce role-based access control and prevent unauthorized view transitions. — Your current account role does not hold clearance for the requested URL path. |

## gate

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/gate/[gateId]` | Mess token rejected | Uses: /api/gate/scan/mess, /api/gates |
| `/(operator)/gate` | Gate Root | — |

## guardian

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/guardian/child-attendance` | Child Attendance | Attendance & Gate Activity — Review weekly gate check-in patterns, curfew compliance, and activity heatmaps for wards. — Monitor 7-day attendance trends, recent gate in/out scans, and period heatmaps. |
| `/(approver)/guardian/child-movement` | Page | — |
| `/(approver)/guardian/child-requests` | Overview | Pending Requests |
| `/(approver)/guardian/child-status` | Child Status | Ward Campus Presence — Monitor live campus presence, check-in state, and recent gate crossings for linked wards. |
| `/(approver)/guardian/child` | Page | — |
| `/(approver)/guardian/contact-info` | Contact Info | Registered details; Update name &amp; phone |
| `/(approver)/guardian/movement-info` | Movement Info | Recent gate movements |
| `/(approver)/guardian/notifications` | Notifications | Guardian Alert Center — Monitor critical alerts, pass approval milestones, and emergency campus bulletins. — Stay notified of gate scan events, pass decision updates, and institutional broadcasts for your wards. |
| `/(approver)/guardian` | Overview | Ward Oversight Hub — Monitor linked student campus presence, active passes, and submit requests. |
| `/(approver)/guardian/pass-leave-submission` | Pass Leave Submission | New request; Ward request timeline |
| `/(approver)/guardian/passes` | Page | — |
| `/(approver)/guardian/profile` | Guardian Profile | — |
| `/(approver)/guardian/request-status` | Request Status Page | Ward requests |
| `/(approver)/guardian/settings` | Page | — |
| `/(approver)/guardian/visit-schedule` | Visit Schedule | Campus Calendar & Visits — Plan and coordinate campus visits around institutional events, holidays, and deadlines. |

## help

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/help` | Help & FAQ | Contact support |

## hierarchy

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/hierarchy` | Hierarchy | — |

## hod

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hod/approvals/escalated` | Escalated Approvals | Escalated Approvals — Address high-priority and escalated approvals forwarded from faculty or security gates. — Expedite escalated and SLA-breached requests requiring department head intervention. |
| `/(approver)/hod/approvals` | Approvals | — |
| `/(approver)/hod/approvals/pending` | Hod Pending | Pending Approvals — Review and adjudicate pending student permissions and department requests. — Evaluate student leave, pass, and permission requests waiting for HOD approval. |
| `/(approver)/hod/attendance` | Hod Attendance Performance | Attendance & Performance — View attendance and performance metrics for every member in your department. |
| `/(approver)/hod/class-reviews` | Hod Class Reviews | Class Reviews — Review student feedback on class sessions across your department. — Dept roll-up of student class-session reviews. |
| `/(approver)/hod/classes/[id]/attendance` | Hod Class Attendance | — |
| `/(approver)/hod/classes/[id]/representatives` | Hod Class Representatives | Assign Class Representatives (CR) and In-Charge Representatives (ICR) for both genders. — 4 representative cells per class (CR/ICR × Boys/Girls). |
| `/(approver)/hod/classes/[id]/teacher` | Hod Class Teacher | Class Management — Manage class teacher, class details, and weekly timetable for this class. — Assign teacher, edit class details, configure timetable. |
| `/(approver)/hod/classes/[id]/timetable` | Hod Class Timetable | Configure Timetable — Configure the weekly timetable for this class: assign subjects, faculty, and time slots. — Set up periods, subjects, and faculty for this class. |
| `/(approver)/hod/classes/create` | Hod Create Class | Create Class (3-step wizard) — Create a class in 3 steps: define it, assign students, configure its timetable. — Define → Assign students → Configure timetable |
| `/(approver)/hod/classes` | Classes | Department Classes — Manage your department's classes: view rosters, assign teachers, and configure weekly timetables. |
| `/(approver)/hod/complaints/[id]` | Hod Complaint Detail | Department Complaint — Inspect a department complaint in full, weigh the evidence, and advance its resolution. — Review the complaint timeline, record HOD notes, and move the case to its next state. |
| `/(approver)/hod/contents` | Hod Contents | Uses: /api/hod/contents |
| `/(approver)/hod/dashboard` | Hod Os Dashboard | — |
| `/(approver)/hod/eligibility` | Hod Eligibility | Eligibility Health — Review student eligibility health across your department. |
| `/(approver)/hod/exam-review` | Exam Review | Exam Review — Review and approve/reject internal exam proposals for your department. — Approve or reject exam proposals. |
| `/(approver)/hod/faculty/[id]/classes` | Faculty Drill Down | — |
| `/(approver)/hod/faculty/attendance` | Faculty Attendance | Faculty Attendance — Track departmental faculty check-ins, campus presence, and lecture attendance. — Monitor real-time teacher arrival logs, leaves, and lecture attendance compliance. |
| `/(approver)/hod/faculty/directory` | Faculty Directory | Faculty Directory & Assignments — View faculty profiles AND assign faculty to classes/subjects. — View profiles + assign faculty to subjects/classes. |
| `/(approver)/hod/faculty` | Faculty | — |
| `/(approver)/hod/flexible-class` | Flexible Class | Flexible Class Requests — Approve or reject flexible class requests (reschedule/substitute). — Look up a request by ID to approve or reject. |
| `/(approver)/hod/freeze-status` | Hod Freeze Status | Freeze & Lockdown Status — View current freeze and lockdown state across campus. |
| `/(approver)/hod/hierarchy` | Hod Hierarchy | — |
| `/(approver)/hod/home` | Overview | Leadership Console — Oversee department academic operations, faculty attendance, and escalation queues. |
| `/(approver)/hod/member/[id]` | Hod Member Detail | — |
| `/(approver)/hod/os` | Hod Os | — |
| `/(approver)/hod` | Pending Approvals | Pending Approvals — Review and adjudicate pending student permissions and department requests. — Evaluate student leave, pass, and permission requests waiting for HOD approval. |
| `/(approver)/hod/profile` | Profile | HOD Profile — Review departmental leadership credentials, role delegations, and administrative settings. — Manage your departmental administrator profile and account configurations. |
| `/(approver)/hod/pulse` | Pulse | Department Pulse — Monitor your department's attendance pulse vs the college average. — Daily attendance rate across the department. |
| `/(approver)/hod/reconciliation` | Page | Dept Reconciliation — Department-scoped bunking/proxy + staff presence — Scoped to your department. |
| `/(approver)/hod/records` | Hod Records Hub | Records Hub — Every record we store, in one place. Pick a type, search, and drill in. |
| `/(approver)/hod/reports` | Reports | — |
| `/(approver)/hod/representatives` | Hod Representatives | Class Representatives — Manage Class Representatives (CR) and In-Charge Representatives (ICR) for each class. — 4 rep slots per class: CR/ICR × Boys/Girls |
| `/(approver)/hod/schedule` | Hod Schedule | — |
| `/(approver)/hod/students/[id]` | Hod Student Detail | — |
| `/(approver)/hod/students` | Student Directory | Department Students — Search and inspect department student rosters, enrollments, and academic standing. — Browse student records, registration statuses, and year-wise distributions. |

## hostel

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel/bridge-and-telemetry` | Hostel Bridge | — |
| `/(approver)/hostel/mess-and-config` | Hostel Mess Config | — |
| `/(approver)/hostel` | Hostel Gate | — |
| `/(approver)/hostel/permissions` | Hostel Permissions | Live Gate Occupancy |

## hostel-manager

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel-manager/allocation` | Hostel Manager Allocation | Hostel Bed Allocation — Monitor block capacity and bed allocation status, and reconcile student resident assignments — Bed assignments are managed centrally by Campus Admin. Inspect live block occupancy and resident lists here. |
| `/(approver)/hostel-manager/complaints/[id]` | Page | Hostel Grievance Detail — Review block-level student complaints, coordinate facilities fixes, and monitor resolution progress — Inspect resident complaints in your block, review staff activity notes, and ensure operational resolution. |
| `/(approver)/hostel-manager/complaints` | Page | Hostel Complaints Console — Manage hostel block complaints, assign housekeeping and maintenance repairs, and track resolution metrics — Monitor and prioritize complaints submitted by residents in your assigned hostel blocks. |
| `/(approver)/hostel-manager/hierarchy` | Hostel Manager Hierarchy | — |
| `/(approver)/hostel-manager/home` | Hostel Manager | Hostel Operations & Allocation Dashboard — Oversee hostel facilities, manage room allocations, and direct housekeeping operations — Track block occupancy, monitor resident maintenance tickets, and coordinate daily facilities workflow. |
| `/(approver)/hostel-manager/housekeeping-tasks` | Hostel Manager Housekeeping | Monitor hostel block sanitation, assign housekeeping rosters, and verify completed cleaning rounds |
| `/(approver)/hostel-manager/maintenance` | Hostel Manager Maintenance | Hostel Maintenance Console — Oversee block maintenance workflows, coordinate technician work orders, and verify repair completion — Track and prioritize electrical, civil, and plumbing repair work orders across your hostel blocks. |
| `/(approver)/hostel-manager` | Hostel Manager Tickets | Resident Ticket Inbox — Review and process permission requests routed to your hostel block, and manage residential workflows — Process permission requests and leave applications routed to your assigned hostel blocks. |
| `/(approver)/hostel-manager/profile` | Hostel Manager Profile | — |
| `/(approver)/hostel-manager/residents` | Hostel Manager Residents | Monitor resident counts across hostel blocks, verify room allocations, and audit occupancy distributions |
| `/(approver)/hostel-manager/resource-management` | Hostel Manager Resource Management | Manage hostel facilities, monitor room resources and utility stock, and audit block assets |
| `/(approver)/hostel-manager/rooms` | Hostel Manager Rooms | Monitor room capacity and block occupancy rates, and plan hostel space utilization |

## lock

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/lock` | Lock | Account Killswitch — Emergency killswitch to revoke all active web/mobile sessions. — All active sessions and tokens have been revoked. Password reset is required to regain access. |

## login

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/login/[role]` | Login \\| Gate Monitor | — |
| `/login/operator` | Operator Login | — |
| `/login` | Cinematic Login | JNTUH UCEJ Gate Monitor |

## mentor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mentor/spatial-map` | Mentor Spatial Map | — |

## mess

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(mess)/mess/consumption-reports` | Mess Consumption Reports | Analyze historical dining trends, reconcile token vs manual servings, and prevent kitchen food waste |
| `/(mess)/mess/daily-meal-counts` | Mess Daily Meal Counts | Verify daily student meal preferences, track declared vs served turnout, and calculate no-show counts |
| `/(mess)/mess/inventory-stock` | Mess Inventory Stock | Monitor kitchen commodity stock, track menu ingredient allocation, and report supply deficits |
| `/(mess)/mess/live` | Mess Live | Special Items; Live Anomalies |
| `/(mess)/mess/meal-attendance` | Mess Meal Attendance | Monitor live hostel block meal turnout, verify dietary breakdowns, and reconcile scan completions |
| `/(mess)/mess/menu-management` | Mess Menu | Publish scheduled mess menus, monitor active meal service windows, and inspect item availability |
| `/(mess)/mess/mess-issues` | Overview | Log mess incidents, flag student dining no-shows or token revocations, and audit audit trail entries |
| `/(mess)/mess/operational-requests` | Request raised | Escalate kitchen supply deficits, equipment malfunctions, and staffing needs to facilities authority |
| `/(mess)/mess` | Mess | Direct daily dining service operations, verify meal tokens, and reconcile dining hall attendance |
| `/(mess)/mess/polls` | Mess Polls | Uses: /api/mess/interest-polls |
| `/(mess)/mess/profile` | Mess Profile | — |
| `/(mess)/mess/reviews` | Mess Reviews | Student Meal Satisfaction — Evaluate student meal ratings, review anonymized dining feedback, and address food quality concerns |
| `/(mess)/mess/scan-v2` | — | — |
| `/(mess)/mess/scan` | Mess scanner | — |
| `/(mess)/mess/special-events` | Mess Special Events | Special Dining Events & Feasts — Announce special feast items, survey student dining interest, and prepare feast procurement quantities — Create and manage holiday dining events, track student token claims, and finalize feast meal counts. |
| `/(mess)/mess/special` | Mess Special | Uses: /api/mess/special-items, /api/mess/live |
| `/(mess)/mess/token-claims` | Mess Token Claims | Special-Event Token Claims — Audit and manage special-event meal token claims — See every student who got a token per feast, the verification audit trail, and revoke an active claim. |
| `/(mess)/mess/token-usage/[block]` | Token Usage | — |
| `/(mess)/mess/verify-token` | Verify Token | Verify event meal passes, confirm attendee identity via roll number, and mark special tokens served |
| `/mess/default` | Defaults saved | Default Meal |

## mess-incharge

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mess-incharge/spatial-map` | Mess Incharge Spatial Map | — |

## movements

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/movements/[id]` | Movement Detail | Movement Record — Inspect a single gate scan and the corrections around it. |

## oie

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/oie/access-exceptions` | Overview | Access Exceptions — Adjudicate exam-day access exceptions, candidate disqualifications, and hall discrepancies. |
| `/(approver)/oie/bridge` | Oie Bridge | — |
| `/(approver)/oie/candidate-attendance` | Overview | Candidate Attendance — Monitor live hall attendance, candidate check-ins, and invigilator rosters. |
| `/(approver)/oie/decision-history` | Decision History | Decision Archive — Audit past clearance decisions, approval rationales, and timestamps. |
| `/(approver)/oie/exam-branch-coordination` | Exam Branch Coordination | Branch Coordination — Synchronize pending exam clearances between exam branch prep and OIE approval. |
| `/(approver)/oie/exam-ops` | Oie Exam Ops | — |
| `/(approver)/oie/examination-day-access` | Examination Day Access | Examination Day Access — Verify candidate campus and hall entry authorization for examination sessions. |
| `/(approver)/oie/examination-reports` | Examination reports (30-day) | Examination Reports — Generate hall occupancy summaries, clearance statistics, and exam reports. — Export examination audit statistics, clearance volumes, and hall allocations. |
| `/(approver)/oie/hierarchy` | Oie Hierarchy | — |
| `/(approver)/oie/marks-publish` | Marks Publish | Marks Publication — Publish locked faculty marks so students and parents can view them — Select an exam window with LOCKED marks and publish them. After publishing, students can view their marks. |
| `/(approver)/oie` | Oie | Exam Cell Overview — Evaluate examination clearances, manage day-access permits, and resolve hall exceptions. |
| `/(approver)/oie/profile` | Oie Profile | — |
| `/(approver)/oie/queue/escalated` | Page | Escalated Exam Queue — Address escalated exam-day exceptions and urgent verification hold-ups. — Resolve escalated clearance requests requiring executive OIE intervention. |
| `/(approver)/oie/queue/history` | Page | Queue History — Audit completed clearance decisions and historical examination permit outcomes. — Search and review past clearance verdicts, timestamps, and approver logs. |
| `/(approver)/oie/queue` | Page | — |
| `/(approver)/oie/queue/pending` | Page | Pending Exam Clearances — Review and adjudicate pending candidate exam clearance requests. — Adjudicate exam-day hall permits and student clearance approvals. |
| `/(approver)/oie/records` | Overview | Exam Records — Search and inspect examination hall permits, hall tickets, and verified candidate files. |
| `/(approver)/oie/regulations` | Oie Regulations | — |

## operator

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/operator/advanced` | Advanced Operator Dashboard | Uses: /api/operator/advanced |
| `/(operator)/operator/announcements` | Operator Announcements | Announcements |
| `/(operator)/operator/cctv-emergency` | Cctv Emergency | Security & Emergency — Monitor live CCTV feeds, raise fault tickets, review evidence clips, and track emergency alert delivery. |
| `/(operator)/operator/claim` | Operator Claim | Gate Claim Terminal — Claim physical gate assignment for the shift using supervisor-issued authorization tokens — Enter the gate claim PIN or select an unassigned terminal to activate your scanner session. |
| `/(operator)/operator/exceptions` | Operator Exceptions | Exceptions Register — Review denied scans, invalid pass alerts, curfew overrides, and gate transit discrepancies — Investigate gate scan rejections, expired pass attempts, and perimeter security anomalies. |
| `/(operator)/operator/gate-records` | Gate Records | Gate Records Console — Log movement, visitors, passes, exceptions, vehicles, devices, and shifts |
| `/(operator)/operator/hierarchy` | Operator Hierarchy | — |
| `/(operator)/operator/kiosk-pin` | Operator Kiosk Pin | Kiosk Security — Configure device terminal quick-unlock PIN for secure shift lock and re-entry — Set or update your 4-digit terminal quick-authentication PIN for fast kiosk re-activation. |
| `/(operator)/operator/lookup` | Operator Lookup | Student & Pass Lookup — Lookup student records, current hosteller or day-scholar campus state, and approved passes — Search any student by roll number or name to verify campus status, active passes, and hostel blocks. |
| `/(operator)/operator/manual-entry` | Manual Entry Recorded | Manual Entry Desk — Manual movement registration for students with damaged codes or barcode scanner failures — Record entry or exit movements manually when optical or NFC scanners fail to read a physical badge. |
| `/(operator)/operator/mode` | Operator Mode | Gate Mode |
| `/(operator)/operator/notifications` | Operator Notifications | Notifications |
| `/(operator)/operator` | Operator | Uses: /api/operator/location |
| `/(operator)/operator/pass-verification` | Pass Verification | Pass Verification Desk — Verify student and visitor gate passes, approval signatures, and validity windows — Inspect QR digital passes, check active validity windows, and verify approver cryptographic signatures. |
| `/(operator)/operator/password` | Operator Password | Change Password |
| `/(operator)/operator/profile` | Operator Profile | My Profile |
| `/(operator)/operator/stats` | Operator Stats | My Stats |
| `/(operator)/operator/transactions` | Operator Transactions | Today&rsquo;s Gate Transactions |

## ops

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(ops)/ops` | Ops | — |
| `/(ops)/ops/work-orders` | Ops Work Orders | — |

## org-map

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/org-map` | Org Map | — |

## page.tsx

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(home)` | Home | — |

## permissions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/permissions/[ticket]` | Permission Ticket | Review individual ticket details, audit permission approval chains, and take resolution actions |

## person

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(person)/person/[id]` | Standalone Student Detail | — |
| `/(person)/person` | Person Dashboard | Gate Pass Requests; Personal Entrance History; Account Profile; Digital Campus ID Card |

## positions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/positions/[positionId]` | Position | — |

## principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/principal/approvals/delegated` | Page | Delegated Approvals — Review institutional approval requests delegated to your desk from vice principals or wardens — Monitor workflow requests delegated for executive review and determination. |
| `/(approver)/principal/approvals/escalated` | Page | Escalated Approvals Queue — Final executive review for high-risk exceptions, emergency passes, and policy escalations — Executive adjudication queue for tickets escalated past standard departmental thresholds. |
| `/(approver)/principal/approvals/overdue` | Page | SLA Breached Approvals — Intervene on institutional requests that have breached service level agreement response deadlines — Time-critical requests that exceeded departmental SLA windows requiring immediate clearance. |
| `/(approver)/principal/approvals` | Principal Approvals | Institutional Approvals Register — Highest-level authority for campus leaves, institutional permissions, and security overrides — Review, approve, or delegate pending student leave, gate pass, and event permission tickets. |
| `/(approver)/principal/approvals/pending` | Principal Pending | — |
| `/(approver)/principal/attention` | What needs your attention | Institutional Attention Queue — Institutional attention register highlighting urgent, overdue, and high-impact matters |
| `/(approver)/principal/cases` | Overview | Institutional Case Register — Formal disciplinary, academic dishonesty, and institutional inquiry cases |
| `/(approver)/principal/circulars` | Principal Circulars | — |
| `/(approver)/principal/contents` | Principal Contents | Uses: /api/principal/contents |
| `/(approver)/principal/decisions` | Provenance | Executive Decision Ledger — Immutable institutional decision ledger recording all executive determinations with proof of provenance — Audit all past approvals, rejections, overrides, and delegations with complete timestamps. |
| `/(approver)/principal/emergency` | Overview | Emergency Command Plane — Emergency command plane bypassing standard workflows with strict authorization and audit guarantees — Direct perimeter lockdown controls, instant student recall directives, and campus-wide alerts. |
| `/(approver)/principal/escalations` | Why it was generated | Policy Escalations Register — Adjudicate policy-driven escalations requiring executive clearance and justification |
| `/(approver)/principal/examinations` | Page | Examination Access Register — Institutional examination oversight, exam access exceptions, and hall ticket eligibility governance — Review student exam access exceptions, hall clearances, and attendance prerequisite condonations. |
| `/(approver)/principal/governance/analytics` | Principal Governance Analytics | — |
| `/(approver)/principal/governance/audit` | Provenance | Institutional Audit Ledger — Forensic audit ledger documenting every consequential administrative and security action — Reconstruct reasons, actors, and timelines for every consequential campus action. |
| `/(approver)/principal/governance/delegations` | Page | Statutory Delegations Desk — Executive power delegation management, proxy approval authorization, and delegation lifecycle audit — Authorize and manage delegation of executive signing and approval powers to Vice Principals and HODs. |
| `/(approver)/principal/governance` | Page | — |
| `/(approver)/principal/governance/regulations` | Principal Regulations | — |
| `/(approver)/principal/governance/reports` | Page | — |
| `/(approver)/principal/hierarchy` | Principal Hierarchy | — |
| `/(approver)/principal/home` | Executive Operations & Adherence | Principal Overview & Leadership Console — Executive campus leadership console monitoring institutional pulse, decision streaks, and strategic KPIs |
| `/(approver)/principal/operations/gates/[id]` | Principal Gate Detail | Verification &amp; Perimeter Setup; Active Operator on Post |
| `/(approver)/principal/operations/gates` | Page | Campus Gates Command — Executive oversight of all campus access gates, perimeter security staffing, and transit flow — Monitor real-time guard staffing, gate operational states, and entry/exit transit rates. |
| `/(approver)/principal/operations/hostel` | Page | Residential Hostel Operations — Hostel residential governance, warden curfew compliance monitoring, and overnight presence audit — Supervise hostel block occupancy, curfew compliance rates, and warden night reports. |
| `/(approver)/principal/operations/incidents` | Page | Security Incidents Center — Investigate campus-wide security incidents, perimeter breaches, and disciplinary emergencies — Review serious institutional incident reports, coordinate emergency actions, and audit investigations. |
| `/(approver)/principal/operations` | Page | — |
| `/(approver)/principal/os/oversight` | Principal Oversight | — |
| `/(approver)/principal/os` | Principal Command | — |
| `/(approver)/principal/os/policies` | Principal Policies | — |
| `/(approver)/principal` | Overview | Executive Command Center — Institutional command plane for top-tier approvals, policy escalations, and campus governance |
| `/(approver)/principal/passes` | Overview | Recently generated · click any row to inspect |
| `/(approver)/principal/people/assignment-tree` | Principal Assignment Tree | Institutional Hierarchy Tree — Visualize and manage institutional reporting hierarchy, academic departments, and hostel allocations — Interactive hierarchy connecting governance roles, academic departments, hostel wings, and students. |
| `/(approver)/principal/people/attendance` | Page | Attendance Exceptions Register — Institutional attendance compliance monitoring, chronic absenteeism review, and debarment oversight — Review institutional attendance thresholds, student shortage warnings, and condonation appeals. |
| `/(approver)/principal/people/departments/[code]` | Principal Department Detail | Leadership &amp; Scope |
| `/(approver)/principal/people/departments` | Page | Departmental Organization — Institutional oversight of academic and administrative departments, HOD leadership, and staff strength — Examine department profiles, faculty counts, student enrollments, and academic performance. |
| `/(approver)/principal/people/movements` | Page | Executive Movement & Face-Time Rollup — Institutional movement and presence rollup — Quorum/StepUp-guarded policy overrides. |
| `/(approver)/principal/people` | Page | Institutional People Register — Comprehensive directory of students, faculty, and administrative staff across the institution — Search and inspect individual records, academic departments, hostel allocations, and transit histories. |
| `/(approver)/principal/people/presence` | Principal Presence | Campus Presence Control — Full presence control — who is on campus right now, and where they last entered. |
| `/(approver)/principal/people/reconciliation` | Page | Cross-Campus Integrity & Compliance — Cross-campus integrity and compliance workbench — Resolve or forward with full context. |
| `/(approver)/principal/profile` | Principal Profile | — |
| `/(approver)/principal/role-overview` | Principal Role Overview | Role Context & Pressure — Cross-role context — how every role's queue is running, so you can direct attention where it's needed. |
| `/(approver)/principal/staff` | Page | Leadership Staff Roster — Categorized staff roster across all 5 operational categories — Filter by category, search by name or designation, and open any individual for the earth-level view. |
| `/(approver)/principal/students/[id]` | Principal Student Detail | — |
| `/(approver)/principal/students` | Principal Students | Student Records — Institutional student directory — open any student's full record. — Click any student to open their full record. |

## profile

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/profile/[userId]` | Profile | — |
| `/profile` | Profile | — |
| `/profile/personal` | Profile Personal | Personal details |

## record

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/record/[type]/[id]` | Person | — |

## reset-password

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/reset-password` | Reset Password | Password Reset — Reset forgotten credentials using a cryptographically signed one-time security token. |

## security

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security/[category]` | Identity Parameters | — |
| `/security` | Account Identity | Security Posture — Inspect cryptographic session shields, network telemetry, and role authorization parameters. |

## security-lead

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security-lead/spatial-map` | Security Lead Spatial Map | — |

## settings

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/settings/notifications` | Notification Settings | Notification Channels; Alert Categories; Quiet Hours |
| `/settings` | Settings Hub | Account Settings — Configure account security credentials and notification delivery channels. — Manage authentication security and alert routing to stay informed of gate and campus activity. |
| `/settings/password` | Change Password | Credential Security — Update password credentials to secure portal access across web and mobile. — Changing your password will immediately invalidate all other active sessions and prompt a fresh login. |

## staff

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/staff/assigned-tasks` | Staff Assigned Tasks | Assigned Task Queue — Review and process staff-leave requests and workflow actions assigned to you. |
| `/(approver)/staff/circulars` | Staff Circulars | Uses: /api/circulars/my-inbox |
| `/(approver)/staff/duties` | Staff Duties | Shift & Duty Schedule — Monitor active duty rosters and colleagues currently on shift across campus. |
| `/(approver)/staff/history` | Staff History | Historical Movement Log — Review past campus gate scans, shift check-ins, and leave history. |
| `/(approver)/staff/leaves` | Staff Leaves | Leave Permission Management — Submit, approve, or track teaching and non-teaching staff leave applications. — Manage staff leave submissions, track multi-level approvals, and review leave records. |
| `/(approver)/staff/my-day` | Staff Myday | Daily Staff Roster — Monitor daily gate movements, assigned tasks, and duty roster status. |
| `/(approver)/staff/my-profile` | Staff My Profile | Staff Profile & Settings — Manage profile information, role credentials, preferences, and security settings. — View your personal staff credentials, campus contact information, and role configuration. |
| `/(approver)/staff/notifications` | Staff Notifications | Alerts & Notices — Receive operational notices, approval stage alerts, and system broadcasts. |
| `/(approver)/staff` | Staff | Staff Hub — Daily operational tasks, assigned approvals, and campus roster coordination. — Track your daily assignments, submit leave applications, and process pending requests. |
| `/(approver)/staff/profile` | Staff Profile | — |
| `/(approver)/staff/request-status` | Staff Request Status | Request Lifecycle — Track personal leave request progress, stage approvals, and decisions. |
| `/(approver)/staff/requests` | Staff Requests | Leave Request Management — Monitor pending staff leave requests, approvals, and workflow routing. |

## student

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(student)/student/academics` | Academics Student | Academic workspace |
| `/(student)/student/achievements` | Achievements | Achievements & Milestones — Review your academic milestones, badges, personal goals, and campus contributions — Track your personal development progress, milestone badges, and semester contributions. |
| `/(student)/student/activity` | Activity | Activity & Timeline — Monitor recent campus interactions, timeline events, and task continuity — Review your chronological activity timeline and resume in-flight campus tasks. |
| `/(student)/student/anti-ragging` | Anti Ragging | Confidential Protection — Confidential reporting channel for ragging, bullying, and harassment incidents — Your report has been lodged directly with the Principal's office. |
| `/(student)/student/assignments` | Student Assignments | Assigned work |
| `/(student)/student/attendance-calendar` | Student Attendance Calendar | Attendance Calendar — Inspect monthly attendance patterns, absent days, and gate check-in/out stamps |
| `/(student)/student/attendance/dispute` | Student Attendance Dispute | File attendance dispute — File an attendance dispute if you were present but marked absent by mistake — Submit date, reason, and optional evidence. Faculty will review and update your record. |
| `/(student)/student/attendance/live` | Student Live Attendance | Open sessions; Class results |
| `/(student)/student/attendance` | Attendance | Attendance & Safe Skips — Monitor overall attendance rate, safe skips, class schedule, and file attendance disputes — Track your semester class attendance against requirements, review daily logs, and file period disputes. |
| `/(student)/student/bridge` | Student Bridge | — |
| `/(student)/student/calendar` | Student Calendar | Schedule & Events — Unified multi-layer schedule covering academic classes, passes, meal windows, and campus events — Consolidated campus calendar showing classes, exam dates, pass windows, and extracurricular events. |
| `/(student)/student/campus` | Campus | — |
| `/(student)/student/class-dashboard` | Class Dashboard | Uses: /api/student/state |
| `/(student)/student/class-requests` | Student Class Requests | Raise a request; My requests |
| `/(student)/student/complaints/[id]` | Page | Grievance Detail & Resolution — Track the investigation, assignment, and resolution timeline of your grievance ticket — View incident notes, investigator actions, and resolution steps for this complaint. |
| `/(student)/student/complaints/new` | Page | Grievance Submission — Lodge hostel, campus facility, mess, or general student grievances for administrative resolution — Describe your campus or hostel issue. Tickets are dispatched to the warden or maintenance team. |
| `/(student)/student/complaints` | Page | Grievance Central — Review submitted grievances, track resolution progress, and respond to staff inquiries — Monitor the live lifecycle of your campus maintenance, hostel, and academic complaints. |
| `/(student)/student/coordinator` | Coordinator | Relay inbox; Collect a concern; Class open requests |
| `/(student)/student/dashboard` | Student Dashboard | Campus pulse; Today at a glance |
| `/(student)/student/exams` | Exams | Examinations & Assessments — Check exam timetables, hall ticket allocations, seat arrangements, and results — Access upcoming examination timetables, assessment schedules, and room allocations. |
| `/(student)/student/faculty/[id]` | Student Faculty Profile | — |
| `/(student)/student/fees` | Fees | Fees & Financial Dues — Review tuition fees, hostel dues, scholarship adjustments, and payment receipts — Track fee payment installments, outstanding college balances, and transaction receipts. |
| `/(student)/student/gate-pass` | Gate Pass | — |
| `/(student)/student/history` | Student History | Gate Scan Records — Audit chronological campus gate check-ins and check-outs verified by physical gate scanners |
| `/(student)/student/hostel-mess` | Student Hostel Mess | — |
| `/(student)/student/hub` | Student Hub | Uses: /api/hub/student |
| `/(student)/student/id` | Student Id | Digital Student Credential — Present your secure campus QR identity, or your rotating mess token at dining |
| `/(student)/student/knowledge` | Knowledge | Knowledge & Feedback — Search campus knowledge base, FAQs, policies, and submit institutional feedback — Browse campus manuals, policy answers, and submit suggestions to the university feedback desk. |
| `/(student)/student/leave-requests` | Leave Requests | — |
| `/(student)/student/library` | Library | Library & Books — Check catalog holdings, active book issues, due dates, and outstanding library fines — Manage your issued volumes, track upcoming return deadlines, and discover library resources. |
| `/(student)/student/marks` | Marks | Grades & Academic Marks — View internal marks, semester grade cards, credits earned, and GPA performance — Track your subject-wise continuous evaluation, internal marks, and semester GPA. |
| `/(student)/student/materials` | Student Materials | Study Materials — Open the notes, slides and reference links your faculty published for your class. |
| `/(student)/student/mess-bill` | Mess Bill | What&apos;s on this bill; Opt out of a upcoming meal |
| `/(student)/student/mess/hierarchy` | Mess Hierarchy | — |
| `/(student)/student/mess` | Menu & Token | My meal history |
| `/(student)/student/mess/qr` | Student Mess Qr | Open Dish Interest Polls |
| `/(student)/student/mess/reviews` | Student Mess Reviews | Dining Quality & Feedback — Submit ratings and quality feedback on breakfast, lunch, snacks, and dinner servings — Help mess managers improve food quality by rating today's dishes and service. |
| `/(student)/student/mess/special` | Student Mess Special | Uses: /api/mess/menu, /api/mess/special-events, /api/mess/my-token |
| `/(student)/student/mess/token/[eventId]` | My Token | Event Meal Redemption — Present meal token verification QR and authorization code for special event dining |
| `/(student)/student/mess/token` | Student Mess Token | Daily Dining Token — Present daily QR meal token and redemption code at dining hall counters |
| `/(student)/student/my-events` | Student My Events | Campus Events & RSVPs — Manage event RSVPs, scan-in credentials, workshop registrations, and participation records — Browse campus events, verify attendance check-ins, and manage your booked slots. |
| `/(student)/student/notifications/alerts` | Student Alerts | Urgent Alerts & Notices — Review targeted campus alerts, gate pass updates, curfew warnings, and account notices |
| `/(student)/student/notifications/announcements` | Student Announcements | Campus Announcements — Read campus circulars, institutional bulletins, event notices, and alerts |
| `/(student)/student/notifications` | Student Notifications | Notifications & Bulletins — Unified notification feed consolidating urgent security/gate alerts and broadcast circulars |
| `/(student)/student` | Student Entry | — |
| `/(student)/student/pass-application` | Pass Application | — |
| `/(student)/student/passes/[ticket]` | Pass Lifecycle | Inspect end-to-end approval chain, reviewer timestamps, and QR activation status for this pass |
| `/(student)/student/passes` | Student Passes | Gate Passes vs. Requests — View, verify, and present campus entry and exit QR passes — Approved requests become active QR gate passes here. Need a new outing or leave? Submit a request first. |
| `/(student)/student/permissions/new` | New Permission | New Pass Application — Create and dispatch new outing, day pass, home leave, or late-entry approval requests |
| `/(student)/student/permissions` | Overview | Request Status — Track outing, leave, and late-entry requests and approval workflows |
| `/(student)/student/profile-security` | Student Profile Security | Security & Session Controls — Manage authentication credentials, active device logins, notification channels, and privacy scoping — Monitor security posture, active login devices, password changes, and notification preferences. |
| `/(student)/student/profile-security/pass-qr` | Pass Qr | Uses: /api/config/catalog, /api/permissions |
| `/(student)/student/profile-security/sessions` | Sessions | Active Device Sessions — Audit active browser sessions, IP addresses, user agents, and terminate untrusted sessions |
| `/(student)/student/profile` | Student Profile | Student Profile & Preferences — View enrollment particulars, residence status, customize visual theme, and configure preferences — Verify your registered personal records, adjust theme settings, and inspect academic information. |
| `/(student)/student/profile/privacy` | Failed | Data Governance & Consents — Manage data privacy authorizations, biometric scopes, and guardian notifications |
| `/(student)/student/qr` | Student Qr | — |
| `/(student)/student/recap` | Semester Recap | Semester Reflection & Recap — Review semester milestones, events attended, goals achieved, and share your recap summary |
| `/(student)/student/register` | Student Register | Uses: /api/config/catalog |
| `/(student)/student/request-tracking` | Request Tracking | — |
| `/(student)/student/scholarships` | Scholarships | Scholarships & Financial Aid — Track merit scholarships, welfare endowments, grant disbursements, and eligibility criteria — Explore eligible scholarship programs, application statuses, and disbursement records. |
| `/(student)/student/services` | Student Services | — |
| `/(student)/student/session-distribution` | Student Session Distribution | Session distribution — Distribution overview for every session — who taught, what topic, hall, time, and who was present or absent — Every session with full attendance breakdown. Click a session to expand and see each student's status. |
| `/(student)/student/session-overview` | Student Session Overview | Session overview — Review every completed class session with date, period, subject, faculty, hall, time, and attendance — All class sessions where attendance was recorded — see who taught, what topic, and how many members attended. |
| `/(student)/student/sos` | Student Sos | — |
| `/(student)/student/subject/[code]` | Student Subject Detail | — |
| `/(student)/student/timetable` | Student Timetable | Class Timetable — View your class weekly timetable: subjects, faculty, rooms, and time slots. |
| `/(student)/student/today-class` | Today Class | — |
| `/student/attendance/confirm` | Legacy Student Confirm | — |

## super-admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/super-admin/spatial-map` | Super Admin Spatial Map | — |

## supervisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(supervisor)/supervisor/gates/activity` | Gate Activity | Gate Activity Stream — Monitor live gate operations, entry and exit flow volumes, and guard post occupancy — Track real-time hourly movement counts and guard coverage across all supervised campus gates. |
| `/(supervisor)/supervisor/gates/live` | Gate Live | Live Gate Operations — Real-time perimeter surveillance, telemetry monitoring, and gate post activity — Monitor active gate telemetry, guard station occupancy, and live transit events. |
| `/(supervisor)/supervisor/gates/monitoring` | Gate Monitoring | Uses: /api/gates |
| `/(supervisor)/supervisor/gates` | Gates Index | — |
| `/(supervisor)/supervisor/gates/wall` | Gate Wall | Gate Wall Matrix — Visual command wall providing instantaneous high-level status across all campus access portals — Comprehensive multi-gate operational wall for perimeter security and incident response dispatch. |
| `/(supervisor)/supervisor/hierarchy` | Supervisor Hierarchy | — |
| `/(supervisor)/supervisor/home` | Supervisor Today | Supervisor Command Center — Coordinate campus gate operations, active security shifts, and perimeter incident response |
| `/(supervisor)/supervisor` | Approvals | Supervisory Desk — Primary supervisory command plane for gate operations, security escalations, and guard shifts — Triage pending frontline gate escalations, review shift handovers, and coordinate guard deployments. |
| `/(supervisor)/supervisor/profile` | Profile | Supervisor Profile — Manage supervisor credentials, contact information, and duty preferences — Review your supervisor account details, assigned guard zones, and security authority credentials. |
| `/(supervisor)/supervisor/reports` | Reports | — |
| `/(supervisor)/supervisor/response/escalations` | Escalations | Gate Escalations — Resolve security and transit exceptions escalated directly from frontline gate operators — Triage escalated transit exceptions, override lockouts, and authorize manual student clearances. |
| `/(supervisor)/supervisor/response/exceptions` | Exceptions | Policy Exceptions Queue — Audit policy deviations, pass mismatch warnings, and transit exception logs — Review automated access rejections, suspicious repeat scans, and perimeter policy exceptions. |
| `/(supervisor)/supervisor/response/incidents` | Incidents | Security Incident Center — Investigate and record security incidents, unauthorized perimeter crossings, and contraband alerts — Active register of campus perimeter violations, security breaches, and emergency response actions. |
| `/(supervisor)/supervisor/response` | Response Index | — |
| `/(supervisor)/supervisor/security` | Supervisor Security | — |
| `/(supervisor)/supervisor/security/presence` | Security Presence History | Security Presence History — History of all security presence requests raised by students — Every request, assigned guard, status and timestamp. |
| `/(supervisor)/supervisor/shift/handover` | Shift Handover | Shift Handover Console — Facilitate seamless operational briefing, outstanding issue transfer, and shift sign-off — Document unresolved security items, ongoing gate maintenance, and brief incoming shift leadership. |
| `/(supervisor)/supervisor/shift/history` | Shift History | Shift Archival History — Audit previous shift logs, guard attendance fidelity, and historical incident resolutions — Historical ledger of completed supervisory shifts, guard attendance logs, and handover notes. |
| `/(supervisor)/supervisor/shift/live` | Shift Live | Active Shift Operations — Live shift tracking, active guard allocations, and real-time station roster monitoring — Monitor current guard post coverage, station check-ins, and shift duration countdowns. |
| `/(supervisor)/supervisor/shift` | Shift Index | — |
| `/(supervisor)/supervisor/team/curfew` | Team Curfew | Hostel Curfew Oversight — Enforce campus curfew policies, track overnight student transit, and flag late returns — Live monitoring of student curfew windows, overdue returns, and security sweep coordination. |
| `/(supervisor)/supervisor/team` | Team Index | — |
| `/(supervisor)/supervisor/team/posts` | Guard Posts | Guard Post Schedule — Schedule security guards to posts/locations via simple table + QR scan — Assign guards to locations by dropdown or QR scan. Refresh anytime. |
| `/(supervisor)/supervisor/team/shifts` | Team Shifts | Shift Scheduling Board — Plan, schedule, and balance security guard coverage across campus posts and gates — Manage guard timetables, post coverage allocations, and resolve vacant perimeter stations. |
| `/(supervisor)/supervisor/team/workers` | Workers | Guard Personnel Roster — Supervise security guard personnel, verify on-duty station status, and allocate relief staff — Active duty status of all perimeter guards, gate operators, and patrol personnel. |
| `/supervisor/spatial-map` | Security Supervisor Spatial Map | — |

## support

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/support` | Sent | Help Desk & Support — Report turnstile or scanner issues, track support ticket progress, and contact engineering directly. |

## sysadmin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(sysadmin)/sysadmin/academic-status` | Academic Status | Academic Status Governance — Audit, override, and reconcile student academic standing to enforce prerequisite gates and outpass privileges. |
| `/(sysadmin)/sysadmin/access-keys` | Code generated | Generate code for a student; Recently issued codes |
| `/(sysadmin)/sysadmin/access` | Access Hub | Identity & Access Governance — Central administrative routing hub for role-based access control, privilege escalations, and active session revocations. |
| `/(sysadmin)/sysadmin/achievements` | Sysadmin Achievements | Campus Achievement System — Configure gamified campus milestones, monitor student milestone completions, and manage badge tier allocations. |
| `/(sysadmin)/sysadmin/actions` | Operator Actions | Operator Action Approvals — Adjudicate high-risk automated system triggers and manual operator actions requiring dual-authorization before execution. |
| `/(sysadmin)/sysadmin/adapters-and-runtime` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/admin-center` | Sysadmin Admin Center | Uses: /api/sysadmin/center, /api/sysadmin/operations/agent-status, /api/sysadmin/operations |
| `/(sysadmin)/sysadmin/agent-command-center` | Agent Command Center | — |
| `/(sysadmin)/sysadmin/ai` | Sysadmin AI | — |
| `/(sysadmin)/sysadmin/alerts` | Redirect | — |
| `/(sysadmin)/sysadmin/alerts/rules` | Error | Alert Rules Management — Configure automated threshold monitors, breach duration triggers, and notification routing channels across campus telemetry. |
| `/(sysadmin)/sysadmin/alumni/auto` | Redirect | — |
| `/(sysadmin)/sysadmin/alumni/deprovisioned` | Redirect | — |
| `/(sysadmin)/sysadmin/alumni/graduated` | Redirect | — |
| `/(sysadmin)/sysadmin/alumni` | Alumni | — |
| `/(sysadmin)/sysadmin/analytics` | Sys Admin Analytics | Gate traffic; On campus over time; Department breakdown; Role distribution |
| `/(sysadmin)/sysadmin/announcements` | Sys Admin Announcements | Campus Announcements Desk — Draft, schedule, and broadcast official campus-wide advisories across student feeds, staff consoles, and gate displays. — Broadcast pipeline operational for general student notices, emergency alerts, and gate operational bulletins. |
| `/(sysadmin)/sysadmin/app-map` | App Map | Application Route Architecture — Inspect the live route map, verify RBAC authorization boundaries, and trace client-side API contracts across all views. |
| `/(sysadmin)/sysadmin/application-health` | Application Health | Application Health & Latency — Monitor real-time application throughput, request latencies, active user sessions, and service response health. |
| `/(sysadmin)/sysadmin/approvals` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/attendance` | Overview | Student Daily Attendance — Audit campus-wide daily student check-ins, resolve time-in/time-out discrepancies, and verify presence rosters. |
| `/(sysadmin)/sysadmin/audit` | Redirect | — |
| `/(sysadmin)/sysadmin/autonomous` | Autonomous | Autonomous Error-Hunter & Sweeps — Oversee self-healing error hunter sweeps, automated Docker diagnostics, backup integrity verifications, and system findings. |
| `/(sysadmin)/sysadmin/autopilot` | Redirect | — |
| `/(sysadmin)/sysadmin/backup-maintenance` | Backup Maintenance | Storage Devices; USB Hardware Discovery; Resource Classification; Recovery Center |
| `/(sysadmin)/sysadmin/backup` | Sysadmin Backup | Disaster Recovery & Backups — Verify database snapshot freshness, run on-demand database dumps, and validate backup recovery archives. |
| `/(sysadmin)/sysadmin/bot` | Sysadmin Bot | Telegram Outpass Bot Gateway — Monitor Telegram notification bot pairing status, student linkage verification, and outbound gate pass delivery queues. |
| `/(sysadmin)/sysadmin/campus-map` | Campus Map | — |
| `/(sysadmin)/sysadmin/center` | Sysadmin Center | Uses: /api/sysadmin/network, /api/sysadmin/logs |
| `/(sysadmin)/sysadmin/classes` | Admin Classes | Classes & Academic Cohorts — Create teaching sections, manage classroom capacities, and configure academic groups by department, year, and section. |
| `/(sysadmin)/sysadmin/coc` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/communities` | Sysadmin Communities | Campus Communities & Moderation — Oversee student clubs, special interest groups, moderation controls, and peer community spaces. |
| `/(sysadmin)/sysadmin/compliance` | Redirect | — |
| `/(sysadmin)/sysadmin/consent` | Sysadmin Consent | Biometric Data Consent Governance — Track granted and revoked student consent for biometric scanning, facial recognition, and movement logging. |
| `/(sysadmin)/sysadmin/cron` | Sysadmin Cron | Scheduled Jobs & Cron Daemons — Monitor background scheduled tasks, inspect recent execution runs, and identify failing or stalled cron workers. |
| `/(sysadmin)/sysadmin/data` | Data Management Hub | Data Governance & Disaster Recovery — Manage data retention policies, automated database snapshots, disaster recovery protocols, and archive lifecycle. — Automated PostgreSQL snapshot policies active with encrypted retention enforcement and verification tooling. |
| `/(sysadmin)/sysadmin/database-health` | Database Health | PostgreSQL Database Telemetry — Inspect database latency, active connection pool utilization, cache hit ratio, and slow-running queries. |
| `/(sysadmin)/sysadmin/departments` | Redirect | — |
| `/(sysadmin)/sysadmin/deployments` | Redirect | — |
| `/(sysadmin)/sysadmin/devices` | Sysadmin Devices | Gate Hardware & Device Verification — Configure supported biometric authentication modes (fingerprint, facial recognition, QR, barcode) across gate turnstiles. |
| `/(sysadmin)/sysadmin/docker-services` | Docker Services | Docker Fleet & Container Health — Monitor Docker container liveness, CPU and memory usage, crash restarts, and app-level service health. |
| `/(sysadmin)/sysadmin/events` | Sysadmin Events | Campus Events & Registrations — Review upcoming campus event registrations, venue capacity thresholds, and temporary visitor attendance volumes. |
| `/(sysadmin)/sysadmin/exam-day` | Sysadmin Exam Day | Clearance desk + candidate attendance for exam-day gate access — Clearance desk + candidate attendance for exam-day gate access — Review current clearance desk + candidate attendance for exam-day gate access state and take action below. |
| `/(sysadmin)/sysadmin/exit-reasons` | Exit Reasons | Exit Reasons — Manage and monitor exit reasons for campus operations. — Review current exit reasons state and take action below. |
| `/(sysadmin)/sysadmin/faculty-assignments` | Admin Faculty Assignments | Assign faculty to classes and subjects — Assign faculty to classes and subjects — Review current assign faculty to classes and subjects state and take action below. |
| `/(sysadmin)/sysadmin/feature-flags` | Redirect | — |
| `/(sysadmin)/sysadmin/gate-schedule` | Sysadmin Gate Schedule | Access rules and the gate holiday calendar — Access rules and the gate holiday calendar — Review current access rules and the gate holiday calendar state and take action below. |
| `/(sysadmin)/sysadmin/gates` | Updated | Gates & Operator Onboarding — Manage and monitor gates, operator bindings, claim codes, and kiosk defaults. — Review current gates state, assign operators, or mint claim codes below. |
| `/(sysadmin)/sysadmin/governance` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/health/[tab]` | Health Tab | Inspect the active health tab for a specific subsystem in detail. — Review the live metrics for this subsystem and follow up on any red items below. |
| `/(sysadmin)/sysadmin/health` | Sys Admin Health Index | — |
| `/(sysadmin)/sysadmin/hostel-tickets` | Overview | Hostel Tickets — Manage and monitor hostel tickets for campus operations. — Review current hostel tickets state and take action below. |
| `/(sysadmin)/sysadmin/infrastructure` | Infrastructure | Infrastructure — Manage and monitor infrastructure for campus operations. — Review current infrastructure state and take action below. |
| `/(sysadmin)/sysadmin/integrations` | Redirect | — |
| `/(sysadmin)/sysadmin/jobs` | Redirect | — |
| `/(sysadmin)/sysadmin/kernel-health` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/maintenance` | Redirect | — |
| `/(sysadmin)/sysadmin/manage` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/mess/analytics` | Sysadmin Mess Analytics | Historical meal-day counts — declared vs confirmed vs no-show — Historical meal-day counts — declared vs confirmed vs no-show — Review current historical meal-day counts — declared vs confirmed vs no-show state and take action below. |
| `/(sysadmin)/sysadmin/mess/days` | Sysadmin Mess Days | Set the date, type, serving window and which menu items are on — Set the date, type, serving window and which menu items are on — Review current set the date, type, serving window and which menu items are on state and take action below. |
| `/(sysadmin)/sysadmin/mess/items` | Sysadmin Mess Items | Items students can select as their primary or sub-item — Items students can select as their primary or sub-item — Review current items students can select as their primary or sub-item state and take action below. |
| `/(sysadmin)/sysadmin/mess` | Sysadmin Mess | — |
| `/(sysadmin)/sysadmin/mess/today` | Sysadmin Mess Today | Today's menu, token status, and serving counts — Today's menu, token status, and serving counts — Review current today's menu, token status, and serving counts state and take action below. |
| `/(sysadmin)/sysadmin/modules` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/monitoring/containers` | Monitoring Containers | — |
| `/(sysadmin)/sysadmin/monitoring/database` | Monitoring Database | Uses: /api/sysadmin/database-health, /api/sysadmin/redis |
| `/(sysadmin)/sysadmin/monitoring/grafana` | Monitoring Grafana | — |
| `/(sysadmin)/sysadmin/monitoring/logs` | Monitoring Logs | — |
| `/(sysadmin)/sysadmin/monitoring/metrics` | Monitoring Metrics | — |
| `/(sysadmin)/sysadmin/monitoring` | Monitoring Hub | Infrastructure Monitoring — Central, read-only view of infrastructure health without touching the server terminal. — Live host, container, and observability telemetry. |
| `/(sysadmin)/sysadmin/navigation` | Navigation Editor | Navigation — Manage and monitor navigation for campus operations. — Review current navigation state and take action below. |
| `/(sysadmin)/sysadmin/notifications` | Redirect | — |
| `/(sysadmin)/sysadmin` | Sysadmin Command Center | — |
| `/(sysadmin)/sysadmin/parents` | Error | Register Parent / Guardian |
| `/(sysadmin)/sysadmin/people` | Redirect | — |
| `/(sysadmin)/sysadmin/policy-console` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/policy` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/profile` | Telemetry Notice | Profile — Manage and monitor profile for campus operations. — Review current profile state and take action below. |
| `/(sysadmin)/sysadmin/promotions` | Redirect | — |
| `/(sysadmin)/sysadmin/reasons` | Sysadmin Reasons | Reasons — Manage and monitor reasons for campus operations. — Review current reasons state and take action below. |
| `/(sysadmin)/sysadmin/redis-worker` | Redis Worker | Redis Worker — Manage and monitor redis worker for campus operations. — Review current redis worker state and take action below. |
| `/(sysadmin)/sysadmin/reports` | Sys Admin Reports | Generate report; Recent reports |
| `/(sysadmin)/sysadmin/retention-policies` | Sysadmin Retention Policies | Data-retention and de-provisioning policy definitions — Data-retention and de-provisioning policy definitions — Review current data-retention and de-provisioning policy definitions state and take action below. |
| `/(sysadmin)/sysadmin/roles` | Sysadmin Roles | — |
| `/(sysadmin)/sysadmin/runbooks` | Redirect | — |
| `/(sysadmin)/sysadmin/runtime` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/safety` | Redirect | — |
| `/(sysadmin)/sysadmin/scheduled-jobs` | Redirect | — |
| `/(sysadmin)/sysadmin/scheduling` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/security-and-topology` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/security` | Sysadmin Security | — |
| `/(sysadmin)/sysadmin/security/posture` | Security Posture | Every defence from Batches A–I, in one view. Red = act now. — Every defence from Batches A–I, in one view. Red = act now. — Review current every defence from batches a–i, in one view. red = act now. state and take action below. |
| `/(sysadmin)/sysadmin/sessions` | Redirect | — |
| `/(sysadmin)/sysadmin/settings` | Sysadmin Alias | — |
| `/(sysadmin)/sysadmin/sms/templates` | Sysadmin Sms Templates | Manage DLT-registered SMS template bodies and fill in DLT_TEMPLATE_IDs as they are approved. — Manage DLT-registered SMS template bodies and fill in DLT_TEMPLATE_IDs as they are approved. — Review current manage dlt-registered sms template bodies and fill in dlt_template_ids as they are approved. state and take action below. |
| `/(sysadmin)/sysadmin/staff` | Redirect | — |
| `/(sysadmin)/sysadmin/students/[id]` | Sysadmin Student Detail | — |
| `/(sysadmin)/sysadmin/students` | Linked | Recently Added; Add New Student |
| `/(sysadmin)/sysadmin/subjects` | Admin Subjects | Subject catalog across departments (read-only) — Subject catalog across departments (read-only) — Review current subject catalog across departments (read-only) state and take action below. |
| `/(sysadmin)/sysadmin/support` | Sys Admin Support | Tickets, escalation queue, and SLA tracking — Tickets, escalation queue, and SLA tracking — Review current tickets, escalation queue, and sla tracking state and take action below. |
| `/(sysadmin)/sysadmin/system` | System Hub | System — Manage and monitor system for campus operations. |
| `/(sysadmin)/sysadmin/webhooks` | Redirect | — |
| `/sysadmin/roles-hierarchy` | Roles Hierarchy Standalone | — |

## vice-principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/vice-principal/academics/departments` | Page | Academic Departments Register — Monitor academic departments, faculty allocations, and instructional metrics — Review department performance indicators, HOD staffing status, and student rosters. |
| `/(approver)/vice-principal/academics/exceptions` | Page | Academic Exceptions Queue — Institutional academic exception audit, curriculum deviation tracking, and attendance shortfalls — Investigate course prerequisite waivers, timetable conflicts, and academic standing exceptions. |
| `/(approver)/vice-principal/academics` | Page | — |
| `/(approver)/vice-principal/analytics` | Vp Analytics | Vice Principal Analytics — Executive analytics dashboard tracking approval velocities, SLA adherence, and transit volumes — High-level operational metrics across academic departments, gate operations, and approval chains. |
| `/(approver)/vice-principal/approvals/all` | Page | Consolidated Approvals Register — Complete administrative overview of all institutional permissions, leaves, and gate passes — Audit all open, in-review, and approved institutional workflow requests across departments. |
| `/(approver)/vice-principal/approvals/escalated` | Page | Escalated Approvals Ledger — High-priority review for requests escalated by HODs, wardens, or SLA timeouts — Review urgent approval escalations requiring Vice Principal executive intervention. |
| `/(approver)/vice-principal/approvals` | Page | — |
| `/(approver)/vice-principal/approvals/pending` | Vp Pending | — |
| `/(approver)/vice-principal/attendance-exceptions` | Vp Attendance Exceptions | Attendance Exceptions Ledger — Review severe student attendance deficits, shortage warnings, and condonation appeals — Monitor students with critical attendance shortages and assess eligibility for exam condonation. |
| `/(approver)/vice-principal/decision-history` | Vp Decision History | Executive Decision Ledger — Searchable audit trail of past determinations, sign-offs, and rejected requests — Audit approved, rejected, and delegated decisions with full provenance and timestamps. |
| `/(approver)/vice-principal/delegated-responsibilities` | Examination coordination | Authority Delegations — Manage temporary and standing delegations of approval authority to faculty or coordinators — Configure temporary approval proxies, delegate specific workflows, and audit delegated actions. |
| `/(approver)/vice-principal/department-performance` | Vp Department Performance | Department Performance Radar — Cross-departmental academic performance monitoring, attendance rates, and KPI evaluation — Evaluate academic metrics, department attendance benchmarks, and faculty workload distributions. |
| `/(approver)/vice-principal/escalated-requests` | Vp Escalated | Escalated Requests Queue — Review urgent requests escalated beyond normal departmental resolution thresholds |
| `/(approver)/vice-principal/examination-coordination` | Vp Examination | Examination Coordination Hub — Coordinate examination clearances, hall ticket permissions, and attendance eligibility |
| `/(approver)/vice-principal/examinations` | Vp Examinations | — |
| `/(approver)/vice-principal/hierarchy` | Vice Principal Hierarchy | — |
| `/(approver)/vice-principal/history/30-days` | Page | Monthly Decision History — Audit trail of decisions, approvals, and executive determinations over the last 30 days — Examine 30-day institutional approval metrics, turnaround rates, and audit logs. |
| `/(approver)/vice-principal/history/7-days` | Page | Weekly Decision Audit — Weekly operational review of recent approver decisions, delegations, and clearances — Review approval actions and policy decisions executed during the previous 7 days. |
| `/(approver)/vice-principal/history/90-days` | Page | Quarterly Decision Archive — Quarterly institutional governance audit and historical request analytics — Access long-term compliance records and approval trails spanning the past 90 days. |
| `/(approver)/vice-principal/history` | Page | — |
| `/(approver)/vice-principal/home` | Overview | Vice Principal Command Center — Executive cockpit for campus operations, academic departments, examinations, and urgent approvals |
| `/(approver)/vice-principal/hostel-security-summaries` | Hostel security rollup | Hostel & Security Overview — Institutional oversight of hostel curfews, warden night reports, and campus security logs — Review residential hostel occupancy, curfew adherence rates, and overnight security escalations. |
| `/(approver)/vice-principal/movements` | Page | Daily Movement & Anomaly Feed — Daily movement and anomaly feed — Drill into any event. |
| `/(approver)/vice-principal` | Page | Executive Approvals Desk — Primary executive approvals desk for institutional leaves, gate passes, and academic clearances — Review and authorize pending student workflow requests, gate passes, and department escalations. |
| `/(approver)/vice-principal/pending-approvals` | Vp Pending Approvals | Pending Approvals Roster — Review and process pending institutional approval requests and gate leave workflows |
| `/(approver)/vice-principal/presence` | Page | Live 5-Role Presence & Face-Time Command — Live presence command — Click a ring to open that group. |
| `/(approver)/vice-principal/profile` | Vice Principal Profile | Vice Principal Profile — Manage executive approver profile, contact details, and institutional notifications — View your administrative profile, role credentials, and institutional delegation settings. |
| `/(approver)/vice-principal/students/[id]` | Vice Principal Student Detail | — |
| `/(approver)/vice-principal/students` | Vice Principal Students | Student Records — Institutional student directory — open any student's full record. — Click any student to open their full record. |

## visitor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/visitor/approval-status` | Visitor | — |
| `/visitor/checkin-out` | Visitor | — |
| `/visitor/history` | Visitor History | Visit History Log — Review past campus visits, check-in timestamps, hosts visited, and exit records. |
| `/visitor/host-info` | Visitor | — |
| `/visitor` | Visitor Landing | Visit Status Overview — Manage campus arrival, check-in at security gates, and monitor visit approvals. |
| `/visitor/profile` | Visitor Profile | — |
| `/visitor/registration` | Visitor Registration | Identity & Registration — Verify identity credentials, visitor registration number, and profile metadata. |
| `/visitor/request` | Visitor Request | Visit Request Record — Monitor submitted visit requests, host approval state, and visit parameters. |
| `/visitor/visit-details` | Visitor | — |
| `/visitor/visit` | Visitor Visit | Visit Status — Campus visit clearance and security gate check-in/out. — No scheduled visit record found for today. Submit a visit request to get security gate clearance. |

## warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/warden` | Warden Redirect | — |

## worker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/worker/history` | Worker History | Operator History — Historical logs of completed maintenance tasks, past work orders, and gate shifts. — Browse historical task completions, verify resolved work orders, or return to active duties. |
| `/(operator)/worker` | Worker | Operator Shift & Tasks — Daily operational tasks, active shift recording, and work order tracking. — View today's assigned tasks, track shift check-in times, and review open work orders. |
| `/(operator)/worker/profile` | Worker Profile | Uses: /api/profile |
| `/(operator)/worker/shifts` | Worker Shifts | Shift & Gate Presence — Track daily gate check-in/out records, scan counts, and active duty timing. |
| `/(operator)/worker/work-orders` | Worker Work Orders | Assigned Work Orders — Review assigned campus maintenance requests and execute frontline work orders. |
