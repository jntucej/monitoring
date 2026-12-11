# Page Context by Role

Every screen in Gate Monitor (`src/app/**/page.tsx`, 625 pages). For each page: what it is (title) and what's on it / when you use it (section headings, static labels, endpoints, or redirect target). Pages grouped by role/route segment.

> Source of truth: the page files themselves. Who can reach a page is decided by route-level RBAC (`AuthGuard allowedRoles`) + capabilities (`hasCapability`); see `RBAC.md` and `docs/feature-context-by-role.md`.

## about

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/about` | About the Campus Portal | Accreditation; Programmes; Campus; What the portal does |

## admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(admin)/admin/academic-automation` | Academic Automation | Autonomy; Save + version |
| `/(admin)/admin/academic` | Academic Catalogs & Schedule Exceptions | Batch Academic Progression |
| `/(admin)/admin/alerts` | Alert Center | Alerts |
| `/(admin)/admin/alumni` | Overview | Name; ID; Dept; Email |
| `/(admin)/admin/analytics/advanced` | Advanced Analytics | Advanced Analytics; Build queries and custom reports.; Save; Hourly |
| `/(admin)/admin/analytics/occupancy` | Occupancy | Live Occupancy; Export; Refresh; Demand Forecast — Actual vs Predicted |
| `/(admin)/admin/analytics` | Admin Analytics | Gate Traffic Flow; On-Campus Occupancy; Students by Department; Active Users by Role |
| `/(admin)/admin/analytics/predictive` | Predictive Analytics | Loading AI Predictive Models...; AI Predictive Analytics & Anomaly Engine; Model Accuracy (MAPE); Root Mean Square Error (RMSE) |
| `/(admin)/admin/analytics/sustainability` | Sustainability | Green Metrics; Export; Refresh; Demand Forecast — Actual vs Predicted |
| `/(admin)/admin/analytics/traffic` | Traffic | Traffic; Export; Refresh; Demand Forecast — Actual vs Predicted |
| `/(admin)/admin/analytics/users` | User Analytics | Computing Behavioral Engagement Metrics...; User & Role Behavioral Analytics; Export CSV; Daily Active Users (DAU) |
| `/(admin)/admin/announcements` | Announcements | Announcements; Create Broadcast; Publish now; Schedule for later |
| `/(admin)/admin/anti-ragging-config` | Anti-Ragging Alert Configuration | Anti-Ragging Alert Configuration; Enable anti-ragging email alerts; Extra Email Addresses (comma separated); Save Configuration |
| `/(admin)/admin/assignment-tree` | Hierarchy &amp; Student Assignment Tree | Institution; Promote Student to CR; Assign Faculty / Class Teacher; Allocate Hostel Room |
| `/(admin)/admin/attendance/bulk-import` | Admin Attendance Bulk Import | CSV Attendance Entry |
| `/(admin)/admin/attendance/hierarchy` | Attendance Hierarchy | Attendance Hierarchy; Total; Present; Absent |
| `/(admin)/admin/attendance` | Overview | Inspector; No related records; Failed to load; Retry |
| `/(admin)/admin/audit-logs` | Admin Audit Logs | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/cases` | Overview | Audit trail; Subject record; No institutional cases recorded.; Ref |
| `/(admin)/admin/circulars` | Circular OCR, Classification & Approval | Clear file; No branches configured yet.; Approve & Publish; Return for Revision |
| `/(admin)/admin/classes/[id]` | Class Roster | Class Roster — View and manage the student roster for this class. — Assigning students to classes by (department, year, section) lets timetables and attendance target the right cohort. |
| `/(admin)/admin/classes/[id]/timetable` | Admin Class Timetable | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/classes/lifecycle` | Class Lifecycle | Uses: /api/classes, /api/subjects |
| `/(admin)/admin/classes` | Overview | Edit Class Configuration |
| `/(admin)/admin/complaints/categories` | Complaint categories | Complaint categories; Code; Label; Owner |
| `/(admin)/admin/complaints/chains` | Complaint escalation chains | Inspector; No related records; Failed to load; Retry |
| `/(admin)/admin/dashboard` | Admin Dashboard | Redirects to /admin/overview |
| `/(admin)/admin/departments/import` | Admin Departments Import | Upload CSV |
| `/(admin)/admin/departments` | Overview | ACTIVE; Manage in sysadmin; Import; Code |
| `/(admin)/admin/events` | Admin Events | Uses: /api/campus/events |
| `/(admin)/admin/exceptions` | Admin Exceptions | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/faculty-assignments` | Admin Faculty Assignments | Faculty; Select; Class; Subject |
| `/(admin)/admin/faculty/[id]` | Admin Faculty Detail | Back to faculty directory |
| `/(admin)/admin/faculty` | Admin Faculty | Total Faculty; Present Today; Currently Inside; Active on campus |
| `/(admin)/admin/gate-device-configuration` | Admin Gate Device Configuration | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/gates/[id]` | Gate Detail | Recent Scan Activity (last 20); Active Gate Operator |
| `/(admin)/admin/gates` | Gates | New Gate |
| `/(admin)/admin/gates/schedule` | Gate Schedule | Gate Access Scheduling; Configure time-of-day access rules.; New Access Rule; Save Rule |
| `/(admin)/admin/health` | System Health | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/holidays` | Admin Holidays | Upcoming Holidays |
| `/(admin)/admin/institutional-configuration` | Admin Institutional Configuration | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/kb` | Admin Kb | Title; Source (dedupe key); Content; Audience role |
| `/(admin)/admin/lockdown` | Admin Lockdown | Message:; Scope; All gates; Entry gates |
| `/(admin)/admin/mess/analytics` | Admin Mess Analytics | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/mess/days` | Admin Mess Days | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/mess/items` | Admin Mess Items | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/mess` | Admin Mess | Redirects to /admin/mess/items |
| `/(admin)/admin/mess/today` | Admin Mess Today | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/notification-settings` | Admin Notification Settings | Channel volume; Delivery queue depth; Most-sent notification types |
| `/(admin)/admin/occupancy` | Occupancy | Today; Live Campus Presence Matrix; Total Inside; Active Gates |
| `/(admin)/admin/ops` | Admin Operations, Drills & Compliance | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/overview` | Overview | Live Telemetry &amp; Infographics; Student Demographics; Account Status Split; Recent Campus Events |
| `/(admin)/admin` | Admin Dashboard | Redirects to /admin/overview |
| `/(admin)/admin/parents` | Overview | No children linked to this guardian.; All guardians; No linked children |
| `/(admin)/admin/passes` | Overview | Inspector; No related records; Failed to load; Retry |
| `/(admin)/admin/permission-policies` | Admin Permission Policies | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/profile/appearance` | Admin Profile Appearance | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/profile` | Admin Profile | Redirects to /admin/profile/personal |
| `/(admin)/admin/profile/personal` | Admin Profile Personal | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/profile/security` | Admin Profile Security | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/reports` | Admin Reports | Available Reports |
| `/(admin)/admin/roles` | Admin Roles | Role hierarchy; Membership by role |
| `/(admin)/admin/sessions` | Revoke failed | User; Role; Last active; IP |
| `/(admin)/admin/settings` | Admin Settings | Institutional &amp; System Configuration |
| `/(admin)/admin/sms/compose` | Admin Sms Compose | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/sms/queue` | Admin Sms Queue | Loading page...; Column 1; Column 2; Column 3 |
| `/(admin)/admin/staff/[id]` | Admin Staff Detail | Back to staff directory |
| `/(admin)/admin/staff` | Overview | Role; By department |
| `/(admin)/admin/student-representatives` | Student representatives | Student representatives; Classes &rarr;; Faculty Assignments &rarr;; Class |
| `/(admin)/admin/students/[id]` | Admin Student Detail | Year; Section; Cancel; Edit |
| `/(admin)/admin/students/import` | Admin Students Import | CSV Student Provisioning |
| `/(admin)/admin/students` | Overview | Department; Year; Type |
| `/(admin)/admin/subjects` | Admin Subjects | No subjects found. |
| `/(admin)/admin/support` | Admin Support | Support Ticket Management; Total Tickets; Open; Resolved |
| `/(admin)/admin/sustainability` | Sustainability | Computing Green IT Sustainability Metrics...; Sustainability & Green IT Dashboard; Export Report CSV; Digital Passes Issued |
| `/(admin)/admin/users` | Overview | Year-wise Branch Density (Headcount Matrix) |
| `/(admin)/admin/visitors` | Admin Visitors | Total; On campus; Pending; Checked out |
| `/(admin)/admin/workers` | Admin Workers | On-Duty Workers; Shift Adherence; Late Check-Ins; Off Shift |
| `/(admin)/admin/workflow-configuration` | Admin Workflow Configuration | Loading page...; Column 1; Column 2; Column 3 |
| `/admin/duty-schedule` | Duty Schedule | Recurring shifts; This week's shifts |
| `/admin/hierarchy` | Hierarchy Admin | Hierarchy Administration; Add relationship; No relationships yet. |
| `/admin/hostel-structure` | Building created | Buildings |
| `/admin/profile-config` | Profile Configuration | Profile & Workspace Configuration; Vacant; No relationships configured.; Configuration ownership: |
| `/admin/spatial-map` | Admin Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## alerts

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/alerts/[id]` | Alert Detail | Campus Portal; Gate Monitor loading… |

## autopilot

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/autopilot` | Autopilot | Control Plane; Rust / Tokio; Active (0.8ms tick); Memory usage: 42MB · Zero thrashing |

## bootstrap

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/bootstrap` | Activate Your Account | Activate Your Account; ID / Roll Number *; Your Account ID; Activation Code * |

## campus

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/campus/events/[id]` | Campus Event Detail | Campus Portal; Gate Monitor loading… |
| `/campus` | Campus Engagement | Campus Portal; Gate Monitor loading… |

## caretaker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/caretaker/audit` | Caretaker Audit | Full Approval Chain; Request |
| `/(approver)/caretaker/complaints/[id]` | Complaint Inspection & Repair | Complaint Inspection & Repair — Investigate assigned facility complaints, record physical repairs, and update ticket resolution status — Inspecting specific complaint records lets caretakers document physical repairs, attach notes, and mark issues resolved. |
| `/(approver)/caretaker/complaints` | Caretaker Complaints Index | Redirects to /caretaker |
| `/(approver)/caretaker/duty` | Caretaker Duty | Today; My standing schedule |
| `/(approver)/caretaker/home` | Caretaker | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/caretaker/maintenance` | Maintenance &amp; Complaints | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/caretaker/mess` | Caretaker Mess | Report Mess Issue |
| `/(approver)/caretaker/mess/presence` | Meal presence — update | Retry; Meal presence — update; Marking a resident present inserts a |
| `/(approver)/caretaker` | Caretaker Complaint Queue | Caretaker Complaint Queue — Review and manage hostel complaint queues, triage student facility issues, and track resolutions — Triage complaints quickly so student living concerns are resolved or assigned to facility workers without delay. |
| `/(approver)/caretaker/profile` | Caretaker Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/caretaker/roster` | Caretaker Roster | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/caretaker/students/[id]` | Caretaker Student Detail | Gate Pass History |
| `/(approver)/caretaker/students` | Caretaker Students | No passes; Reject; View |
| `/(approver)/caretaker/workers` | Workers | Loading page...; Column 1; Column 2; Column 3 |

## chat

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/chat` | Group Threads | Fast-Lookup Mode; No private tickets yet.; Open Knowledge Gaps (authority reply pending); No messages yet — say hello or ask @bot. |

## circulars

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/circulars/share/[token]` | Shared Circular | Relay Chain |

## class-advisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-advisor/spatial-map` | Class Advisor Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## class-sessions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-sessions/[sessionId]` | Class Session Detail | Campus Portal; Gate Monitor loading… |

## dean

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/dean/spatial-map` | Dean Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## deputy-warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/deputy-warden/complaints/[id]` | Complaint Detail & Escalation | Complaint Detail & Escalation — Review escalation timeline, assess hostel disciplinary or safety complaints, and take corrective action — Inspecting specific grievances ensures evidence, caretaker notes, and student statements are fully weighed before closing. |
| `/(approver)/deputy-warden/complaints` | Hostel Complaints Queue | Hostel Complaints Queue — Review and manage hostel complaint queues, address safety and living conditions, and escalate when necessary — Triage resident complaints promptly to preserve hostel safety, sanitation standards, and prompt disciplinary intervention. |
| `/(approver)/deputy-warden/curfew-oversight` | Curfew Oversight | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(approver)/deputy-warden/curfew` | Page | Redirects to /deputy-warden/curfew-oversight |
| `/(approver)/deputy-warden/daily-overview` | Outpass Queue | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/decision-history` | Deputy Warden Decision History | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/delegated-approvals` | Deputy Warden Delegated Approvals | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/gate-movement` | Deputy Warden Gatemovement | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/hierarchy` | Deputy Warden Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/deputy-warden/home` | Deputy Warden | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/incident-reporting` | Deputy Warden Incidents | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/leave-requests` | Deputy Warden Leave | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden` | Deputy Warden Outpass | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/deputy-warden/profile` | Deputy Warden Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/deputy-warden/shift-handover` | Deputy Warden Handover | Loading page...; Column 1; Column 2; Column 3 |

## directory

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/directory` | Directory | Contact Directory; No contacts match your search.; Escalation; Principal |

## emo

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/emo/complaints/[id]` | Electrical Fault Detail | Electrical Fault Detail — Investigate electrical breakdown details, coordinate repair work, and document resolution — Inspecting specific fault tickets lets the EMO assign electricians and verify voltage or wiring repairs before closing. |
| `/(approver)/emo/complaints` | Electrical Complaints Console | Electrical Complaints Console — Review electrical complaints, assign technicians, and log repair completions — Triaging power outages and electrical hazards promptly prevents facility disruptions and safety risks. |
| `/(approver)/emo` | Electrical Maintenance Officer (EMO) | Electrical Maintenance Officer (EMO); Complaint Queue; Resolved; Closed maintenance tickets |
| `/(approver)/emo/profile` | Emo Profile | Account & Support Utilities; Change Password; Notifications; Help Center |

## exam

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/exam/permissions/oie` | Exam Permissions Oie | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/exam/permissions` | Exam Permissions | Redirects to /exam/permissions/oie |
| `/(approver)/exam/permissions/vice-principal` | Exam Permissions Vp | Loading page...; Column 1; Column 2; Column 3 |
| `/exam/superintendent/hierarchy` | Exam Superintendent Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/exam/superintendent/home` | Exam Superintendent | Loading page...; Column 1; Column 2; Column 3 |
| `/exam/superintendent/incidents` | Exam Superintendent Incidents | Loading page...; Column 1; Column 2; Column 3 |
| `/exam/superintendent` | Exam Superintendent Access | Loading page...; Column 1; Column 2; Column 3 |
| `/exam/superintendent/reports` | Exam Superintendent Reports | Loading page...; Column 1; Column 2; Column 3 |
| `/exam/superintendent/schedule` | Exam Superintendent Schedule | Loading page...; Column 1; Column 2; Column 3 |

## exam-branch

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-branch/calendar` | Exam Branch Calendar | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/discrepancies` | Exam Branch Discrepancies | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/docs` | Exam Branch Docs | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/hierarchy` | Exam Branch Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/exam-branch/home` | Exam Branch | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/oie-approval-requests` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/oie-handoff` | OIE Handoff | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch` | Exam Branch Pass Queue | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/profile` | Exam Branch Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/exam-branch/records` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/reports` | Exam Branch Reports | Loading page...; Column 1; Column 2; Column 3 |
| `/exam-branch/spatial-map` | Exam Branch Spatial Map | Role-scoped spatial map (area: exam) — people/places map for this role. |
| `/exam-branch/verification` | Exam Branch Verification | Loading page...; Column 1; Column 2; Column 3 |

## exam-superintendent

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-superintendent/spatial-map` | Exam Superintendent Spatial Map | Role-scoped spatial map (area: exam) — people/places map for this role. |

## faculty

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/faculty/academics` | Academics | Today |
| `/faculty/assignments/[assignmentId]` | Faculty Assignment Detail | All assignments; Assignment not found; Submitted; Status |
| `/faculty/assignments` | Assignments | Loading assignments…; Assignments; New assignment; Loading your classes… |
| `/faculty/attendance/command-center` | Attendance Command Center | Confirmed Upcoming |
| `/faculty/attendance/live/[id]` | Session Detail | Session not found |
| `/faculty/attendance/live` | Live attendance | Loading live attendance…; Live attendance; Refresh; Open a session |
| `/faculty/attendance` | Faculty Attendance | Loading registers…; Live attendance session; Take attendance; Open live session → |
| `/faculty/attendance/pre-class` | Pre Class Attendance | Cancel / Reschedule Period |
| `/faculty/attendance/take` | Take attendance | Take attendance; Attendance overview →; Class &amp; period; Loading your classes… |
| `/faculty/bridge` | Legacy Bridge | Redirects to /faculty/academics?tab=bridge |
| `/faculty/evaluations` | Legacy Evaluations | Redirects to /faculty/academics?tab=evaluations |
| `/faculty/internal-exams` | Legacy Internal Exams | Internal exam proposals; New proposal; Loading your classes…; No classes are assigned to you yet. |
| `/faculty/marks` | CIE &amp; internal marks | Loading marks…; CIE &amp; internal marks; Evaluation summary →; Exam window |
| `/faculty/marks/student/[studentId]` | Faculty Student Mark | Class not available; Back to my classes; Back to class sheet; Overall |
| `/faculty/materials` | Study materials | Loading materials…; Study materials; Publish material; Loading your classes… |
| `/faculty/mentees/[studentId]` | Faculty Mentee Detail | Loading mentee…; Mentee not found; Back to mentees; At risk |
| `/faculty/mentees` | Legacy Mentees | Redirects to /faculty/academics?tab=mentees |
| `/faculty` | Faculty | Loading your faculty state…; No data; My profile; Today |
| `/faculty/periods/[periodNo]` | Faculty Period | Period not found; Back to workbench; Roster; Present today |
| `/faculty/profile` | Faculty Profile | Loading your profile…; HOD; What I teach; Achievements |
| `/faculty/schedule` | Faculty Schedule | From Spatial Map:; Timeline Grid ↔ Spatial Map loop active; Loading schedule…; Faculty Schedule · Swaps · Delegation |
| `/faculty/spatial-map` | Faculty Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## family

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(family)/family` | Family | Read-Only Academic; Scoped · Parent CC; Parent Consent Required; Approve Consent |
| `/(family)/family/passes` | Family Passes | Read-Only Academic; Scoped · Parent CC; Parent Consent Required; Approve Consent |

## forbidden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/forbidden` | 403 — Access Restricted | UCEJ |

## gate

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/gate/[gateId]` | Your gate | Movement Blocked |
| `/(operator)/gate` | Gate Root | Redirects to /operator |

## guardian

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/guardian/child-attendance` | Child Attendance | Loading weekly activity…; Could not load child status.; Retry; Loading children… |
| `/(approver)/guardian/child-movement` | Page | Redirects to /guardian/movement-info |
| `/(approver)/guardian/child-requests` | Overview | Pending Requests |
| `/(approver)/guardian/child-status` | Child Status | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/guardian/child` | Page | Redirects to /guardian/child-status |
| `/(approver)/guardian/contact-info` | Contact Info | Registered details; Update name &amp; phone |
| `/(approver)/guardian/movement-info` | Movement Info | Recent gate movements |
| `/(approver)/guardian/notifications` | Notifications | Notifications; Mark all read; No notifications; NotificationCenter |
| `/(approver)/guardian` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/guardian/pass-leave-submission` | Pass Leave Submission | New request; Ward request timeline |
| `/(approver)/guardian/passes` | Page | Redirects to /guardian/pass-leave-submission |
| `/(approver)/guardian/profile` | Guardian Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/guardian/request-status` | Request Status Page | Ward requests |
| `/(approver)/guardian/settings` | Page | Redirects to /guardian/contact-info |
| `/(approver)/guardian/visit-schedule` | Visit Schedule | Loading page...; Column 1; Column 2; Column 3 |

## help

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/help` | Help &amp; Frequently Asked Questions | Contact support |

## hierarchy

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/hierarchy` | Hierarchy | Loading your hierarchy… |

## hod

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hod/approvals/escalated` | Escalated Approvals | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(approver)/hod/approvals` | Approvals | Redirects to /hod/approvals/pending |
| `/(approver)/hod/approvals/pending` | Hod Pending | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(approver)/hod/attendance` | Hod Attendance Performance | Total Members; At-Risk (&lt;75%); Avg Attendance; Suspended |
| `/(approver)/hod/class-reviews` | Hod Class Reviews | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes/[id]/attendance` | Hod Class Attendance | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes/[id]/representatives` | Hod Class Representatives | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes/[id]/teacher` | Hod Class Teacher | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes/[id]/timetable` | Hod Class Timetable | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes/create` | Hod Create Class | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/classes` | Classes | Timetable; Teacher; Reps; Attendance overview → |
| `/(approver)/hod/complaints/[id]` | Hod Complaint Detail | Complaint not found.; Description; Hierarchy Target &amp; Presence; Target Role: |
| `/(approver)/hod/contents` | Department Contents | New Department Notice |
| `/(approver)/hod/dashboard` | Hod Os Dashboard | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/eligibility` | Hod Eligibility | Eligibility Distribution; Sections |
| `/(approver)/hod/exam-review` | Exam Review | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/faculty/[id]/classes` | Faculty Drill Down | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/faculty/attendance` | Faculty Attendance | No movement recorded today.; Department workforce; Full attendance; Loading department workforce… |
| `/(approver)/hod/faculty/directory` | Faculty Directory | Assign Faculty to Classes; Faculty *; Select…; Class * |
| `/(approver)/hod/faculty` | Faculty | Redirects to /hod/faculty/directory |
| `/(approver)/hod/flexible-class` | Flexible Class | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/freeze-status` | Hod Freeze Status | Visitor Freeze; Lockdown Active; Today's Schedule; Principal |
| `/(approver)/hod/hierarchy` | Hod Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/hod/home` | Overview | Daily brief; Today&#39;s progress |
| `/(approver)/hod/member/[id]` | Hod Member Detail | Loading member…; Attendance Rate; Present; Absent |
| `/(approver)/hod/os` | Hod Os | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod` | Pending Approvals | Pending Approvals — Review and adjudicate pending student permissions and department requests. — HOD endorsement is required for multi-day leaves, academic exemptions, and external project permissions. |
| `/(approver)/hod/profile` | Profile | HOD Profile — Review departmental leadership credentials, role delegations, and administrative settings. — Keeping your department head profile and signing delegations current avoids authorization delays in campus workflows. |
| `/(approver)/hod/pulse` | Pulse | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/records` | Hod Records Hub | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/reports` | Reports | Scope &amp; Privacy; RBAC Scoped |
| `/(approver)/hod/representatives` | Hod Representatives | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/schedule` | Hod Schedule | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/students/[id]` | Hod Student Detail | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hod/students` | Student Directory | Department Students — Search and inspect department student rosters, enrollments, and academic standing. — Inspecting student directories helps track semester progress, enrollment counts, and individual academic standings. |

## hostel

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel/bridge-and-telemetry` | Hostel Bridge | Hostel dashboard unavailable; Retry; Hostel & Security; LLM Circuit Open |
| `/(approver)/hostel/mess-and-config` | Hostel Mess Config | Hostel dashboard unavailable; Retry; Hostel & Security; LLM Circuit Open |
| `/(approver)/hostel` | Hostel Gate | Hostel dashboard unavailable; Retry; Hostel & Security; LLM Circuit Open |
| `/(approver)/hostel/permissions` | Hostel Permissions | Live Gate Occupancy |

## hostel-manager

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel-manager/allocation` | Hostel Manager Allocation | Hostel Bed Allocation — Monitor block capacity and bed allocation status, and reconcile student resident assignments — Reviewing allocation capacity helps verify room assignments and spot discrepancies between enrolled residents and beds. |
| `/(approver)/hostel-manager/complaints/[id]` | Hostel Grievance Detail | Hostel Grievance Detail — Review block-level student complaints, coordinate facilities fixes, and monitor resolution progress — Inspecting specific complaint logs enables targeted dispatch of technicians and clear communication with students. |
| `/(approver)/hostel-manager/complaints` | Hostel Complaints Console | Hostel Complaints Console — Manage hostel block complaints, assign housekeeping and maintenance repairs, and track resolution metrics — Triaging grievances at the block level ensures swift facility fixes and maintains resident welfare. |
| `/(approver)/hostel-manager/hierarchy` | Hostel Manager Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/hostel-manager/home` | Hostel Manager | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hostel-manager/housekeeping-tasks` | Housekeeping Tasks | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hostel-manager/maintenance` | Hostel Manager Maintenance | Raise complaint; Export; All statuses; Submitted |
| `/(approver)/hostel-manager` | Hostel Manager Tickets | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hostel-manager/profile` | Hostel Manager Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/hostel-manager/residents` | Hostel Manager Residents | Loading resident blocks…; Block; Residents; Currently in |
| `/(approver)/hostel-manager/resource-management` | Hostel Manager Resource Management | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/hostel-manager/rooms` | Hostel Manager Rooms | Loading block occupancy…; No hostel blocks recorded.; Block; Allocated |

## lock

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/lock` | Account locked | Loading page...; Column 1; Column 2; Column 3 |

## login

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/login/[role]` | Login | Role-scoped login entry (Gate Monitor). |
| `/login/operator` | Operator Login | Redirects to /login?role=operator |
| `/login` | Cinematic Login | JNTUH UCEJ Gate Monitor |

## mentor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mentor/spatial-map` | Mentor Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## mess

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(mess)/mess/consumption-reports` | Mess Consumption Reports | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/daily-meal-counts` | Mess Daily Meal Counts | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/inventory-stock` | Mess Inventory Stock | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/live` | Mess Live | Special Items; Live Anomalies |
| `/(mess)/mess/meal-attendance` | Mess Meal Attendance | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/menu-management` | Mess Menu | Weekly menu planning |
| `/(mess)/mess/mess-issues` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/operational-requests` | Request raised | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess` | Mess | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/polls` | Mess Interest Polls | Past-item conversion:; Approve & Schedule; Reject |
| `/(mess)/mess/profile` | Mess Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(mess)/mess/reviews` | Mess Reviews | Refresh; No reviews in this period.; No comments yet. |
| `/(mess)/mess/scan-v2` | Mess Scan (alias) | Thin alias to /mess/scan. |
| `/(mess)/mess/scan` | Attendance station closed | Scanner paused; Re-open the camera or enter a token code.; Open camera; Enter code |
| `/(mess)/mess/special-events` | Mess Special Events | PATCH /api/mess/special-events/[id]; Title; Event date; Meal |
| `/(mess)/mess/special` | Special Item Schedules | Special Item Schedules; Schedule; Close |
| `/(mess)/mess/token-claims` | Mess Token Claims | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/token-usage/[block]` | Token Usage | Loading page...; Column 1; Column 2; Column 3 |
| `/(mess)/mess/verify-token` | Verify Token | No active events. |
| `/mess/default` | Defaults saved | Default Meal |

## mess-incharge

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mess-incharge/spatial-map` | Mess Incharge Spatial Map | Role-scoped spatial map (area: hostel) — people/places map for this role. |

## movements

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/movements/[id]` | Movement Detail | Campus Portal; Gate Monitor loading… |

## oie

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/oie/access-exceptions` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/bridge` | Oie Bridge | Quorum Required; Cancel; Submit to Principal Quorum; OIE dashboard unavailable |
| `/(approver)/oie/candidate-attendance` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/decision-history` | Decision History | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/exam-branch-coordination` | Exam Branch Coordination | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/exam-ops` | Oie Exam Ops | Quorum Required; Cancel; Submit to Principal Quorum; OIE dashboard unavailable |
| `/(approver)/oie/examination-day-access` | Examination Day Access | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/examination-reports` | Examination reports (30-day) | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/hierarchy` | Oie Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/oie/marks-publish` | Marks Publish | Publish locked marks; Exam type; Academic year; Term (optional) |
| `/(approver)/oie` | Officer In-Charge of Examinations (OIE) | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/profile` | Oie Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/oie/queue/escalated` | Escalated Exam Queue | Escalated Exam Queue — Address escalated exam-day exceptions and urgent verification hold-ups. — Escalated clearance tickets involve identity flags, attendance shortages, or payment holds that require OIE adjudication. |
| `/(approver)/oie/queue/history` | Queue History | Queue History — Audit completed clearance decisions and historical examination permit outcomes. — A historical decision trail ensures transparency and accountability for all granted or denied hall access clearances. |
| `/(approver)/oie/queue` | Page | Redirects to /oie/queue/pending |
| `/(approver)/oie/queue/pending` | Pending Exam Clearances | Pending Exam Clearances — Review and adjudicate pending candidate exam clearance requests. — Prompt adjudication of pending clearance requests ensures hall tickets and gate barcodes are active before sessions start. |
| `/(approver)/oie/records` | Overview | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/oie/regulations` | Oie Regulations | Quorum Required; Cancel; Submit to Principal Quorum; OIE dashboard unavailable |

## operator

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/operator/advanced` | Operator Advanced Desk | Advanced Operator Tools & Hardware Toggles; Live Gate Scan Stream & Exception Log |
| `/(operator)/operator/announcements` | Operator Announcements | Announcements |
| `/(operator)/operator/cctv-emergency` | Cctv Emergency | Student; Alert; Location; Message |
| `/(operator)/operator/claim` | Claim your gate | Claim your gate; Claim code; Open your current gate; Claiming… |
| `/(operator)/operator/exceptions` | Operator Exceptions | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/operator/gate-records` | Gate Records | Loading field blueprint… |
| `/(operator)/operator/hierarchy` | Operator Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(operator)/operator/kiosk-pin` | Kiosk PIN | Kiosk PIN; Operator PIN; Starting session…; Sign in to kiosk |
| `/(operator)/operator/lookup` | Operator Lookup | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/operator/manual-entry` | Manual Entry Recorded | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/operator/mode` | Operator Mode | Gate Mode |
| `/(operator)/operator/notifications` | Operator Notifications | Notifications |
| `/(operator)/operator` | Operator | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/operator/pass-verification` | Pass Verification | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/operator/password` | Operator Password | Change Password |
| `/(operator)/operator/profile` | Operator Profile | My Profile |
| `/(operator)/operator/stats` | Operator Stats | My Stats |
| `/(operator)/operator/transactions` | Operator Transactions | Today&rsquo;s Gate Transactions |

## ops

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(ops)/ops` | Ops | Estate Ops; Menu & Hygiene; Night Roll & Rooms; Pending Verification |
| `/(ops)/ops/work-orders` | Ops Work Orders | Estate Ops; Menu & Hygiene; Night Roll & Rooms; Pending Verification |

## org-map

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/org-map` | Org Map | Loading page...; Column 1; Column 2; Column 3 |

## page.tsx

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(home)` | Home | JNTUHCEJ; Architecture; Policy Lab; Roles |

## permissions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/permissions/[ticket]` | Permission Ticket | Approve; Reject; Workflow:; Refresh |

## person

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(person)/person/[id]` | Standalone Student Detail | Loading page...; Column 1; Column 2; Column 3 |
| `/(person)/person` | Person Dashboard | Gate Pass Requests; Personal Entrance History; Account Profile; Digital Campus ID Card |

## positions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/positions/[positionId]` | Position | Loading position…; Back to configuration; Vacant; This position is currently vacant. |

## principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/principal/approvals/delegated` | Delegated Approvals | Delegated Approvals — Review institutional approval requests delegated to your desk from vice principals or wardens — Delegated items require prompt resolution so lower-tier authorities and students remain unblocked on operational requests. |
| `/(approver)/principal/approvals/escalated` | Escalated Approvals Queue | Escalated Approvals Queue — Final executive review for high-risk exceptions, emergency passes, and policy escalations — Escalated permissions involve boundary exceptions, disciplinary flags, or institutional risks requiring executive sign-off. |
| `/(approver)/principal/approvals/overdue` | SLA Breached Approvals | SLA Breached Approvals — Intervene on institutional requests that have breached service level agreement response deadlines — Resolving overdue requests ensures campus SLA compliance and prevents student academic or residential gridlock. |
| `/(approver)/principal/approvals` | Principal Approvals | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(approver)/principal/approvals/pending` | Principal Pending | Redirects to /principal/approvals |
| `/(approver)/principal/attention` | What needs your attention | No suggested action recorded.; Decision ledger; Escalations; Suggested: |
| `/(approver)/principal/cases` | Overview | Decide; Escalations; Emergency state; Decision ledger |
| `/(approver)/principal/circulars` | Principal Circular Approvals & Compliance | Clear file; No branches configured yet.; Approve & Publish; Return for Revision |
| `/(approver)/principal/contents` | Principal Contents | New Institutional Content |
| `/(approver)/principal/decisions` | Provenance | Audit trail; Related escalations; Decision; Operation |
| `/(approver)/principal/emergency` | Overview | Attention queue; Escalations; Lockdown Console; Current institutional state |
| `/(approver)/principal/escalations` | Why it was generated | Open in attention queue |
| `/(approver)/principal/examinations` | Examination Access Register | Examination Access Register — Institutional examination oversight, exam access exceptions, and hall ticket eligibility governance — Institutional examination oversight ensures fair condonation reviews, hall ticket clearances, and integrity enforcement. |
| `/(approver)/principal/governance/analytics` | Principal Governance Analytics | Governance analytics for the principal command center. |
| `/(approver)/principal/governance/audit` | Provenance | Decision ledger; Related escalations |
| `/(approver)/principal/governance/delegations` | Statutory Delegations Desk | Statutory Delegations Desk — Executive power delegation management, proxy approval authorization, and delegation lifecycle audit — Delegating approval authority prevents administrative gridlock during executive travel while maintaining strict role boundaries. |
| `/(approver)/principal/governance` | Page | Redirects to /principal/governance/audit |
| `/(approver)/principal/governance/regulations` | Principal Regulations | Concurrent Regulations; Meta-Rule: Principal + Sysadmin Quorum; No regulations in the live catalog yet.; Publish / Rollback (Step-Up + Co-Approver) |
| `/(approver)/principal/governance/reports` | Page | Scope &amp; Privacy; RBAC Scoped |
| `/(approver)/principal/hierarchy` | Principal Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/principal/home` | Executive Operations & Adherence | Daily brief; Today&#39;s progress |
| `/(approver)/principal/operations/gates/[id]` | Principal Gate Detail | Verification &amp; Perimeter Setup; Active Operator on Post |
| `/(approver)/principal/operations/gates` | Campus Gates Command | Campus Gates Command — Executive oversight of all campus access gates, perimeter security staffing, and transit flow — Centralized gate monitoring prevents unauthorized perimeter access and balances transit flow across campus entry points. |
| `/(approver)/principal/operations/hostel` | Residential Hostel Operations | Residential Hostel Operations — Hostel residential governance, warden curfew compliance monitoring, and overnight presence audit — Residential hostel oversight ensures warden accountability, curfew compliance, and student living safety standards. |
| `/(approver)/principal/operations/incidents` | Security Incidents Center | Security Incidents Center — Investigate campus-wide security incidents, perimeter breaches, and disciplinary emergencies — Prompt incident investigation mitigates campus security vulnerabilities and ensures student disciplinary matters are handled fairly. |
| `/(approver)/principal/operations` | Page | Redirects to /principal/operations/gates |
| `/(approver)/principal/os/oversight` | Principal Oversight | Lift Lockdown (Quorum); Inspect &amp; Dry-Run; Approve &amp; Publish; VP Command · Facilities, Hostel & Escalations |
| `/(approver)/principal/os` | Principal Command | Lift Lockdown (Quorum); Inspect &amp; Dry-Run; Approve &amp; Publish; VP Command · Facilities, Hostel & Escalations |
| `/(approver)/principal/os/policies` | Principal Policies | Lift Lockdown (Quorum); Inspect &amp; Dry-Run; Approve &amp; Publish; VP Command · Facilities, Hostel & Escalations |
| `/(approver)/principal` | Overview | Inspector; No related records; Failed to load; Retry |
| `/(approver)/principal/passes` | Generate Pass | Recently generated · click any row to inspect |
| `/(approver)/principal/people/assignment-tree` | Hierarchy &amp; Student Assignment Tree | Institution; Promote Student to CR; Assign Faculty / Class Teacher; Allocate Hostel Room |
| `/(approver)/principal/people/attendance` | Attendance Exceptions Register | Attendance Exceptions Register — Institutional attendance compliance monitoring, chronic absenteeism review, and debarment oversight — Tracking institutional attendance deficits identifies chronic absenteeism early and informs exam debarment decisions. |
| `/(approver)/principal/people/departments/[code]` | Principal Department Detail | Leadership &amp; Scope |
| `/(approver)/principal/people/departments` | Departmental Organization | Departmental Organization — Institutional oversight of academic and administrative departments, HOD leadership, and staff strength — Departmental organization reviews maintain academic standards, appropriate staffing ratios, and effective leadership structures. |
| `/(approver)/principal/people` | Institutional People Register | Institutional People Register — Comprehensive directory of students, faculty, and administrative staff across the institution — The institutional people register provides immediate access to student profiles, faculty credentials, and transit history records. |
| `/(approver)/principal/people/presence` | Principal Presence | All roles; Any state; On campus; Off campus |
| `/(approver)/principal/profile` | Principal Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/principal/role-overview` | Principal Role Overview | Role pressure |
| `/(approver)/principal/staff` | Leadership Staff Roster | Leadership Staff Roster — Categorized staff roster across all 5 operational categories — Every candidate in the academy is visible, groupable, and drillable down to the individual record without losing governance or privacy boundaries. |
| `/(approver)/principal/students/[id]` | Principal Student Detail | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/principal/students` | Principal Students | Loading page...; Column 1; Column 2; Column 3 |

## profile

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/profile/[userId]` | Profile | Loading profile…; Back to profile; Professional identity; Positions held |
| `/profile` | Profile | Redirects to /profile/personal |
| `/profile/personal` | Profile Personal | Personal details |

## record

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/record/[type]/[id]` | Person | Loading record…; View only — no actions for your role; Open teacher record →; Enrolled |

## reset-password

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/reset-password` | Password updated | Password updated; Go to sign in; Set a new password; This page requires a valid |

## security

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security/[category]` | Identity Parameters | Security Audit Log; STATUS: OK |
| `/security` | Security Hub | Security Hub; Admin; Role:; Inspect Parameters |

## security-lead

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security-lead/spatial-map` | Security Lead Spatial Map | Role-scoped spatial map (area: security) — people/places map for this role. |

## settings

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/settings/notifications` | Notification Settings | Notification Channels; Alert Categories; Quiet Hours |
| `/settings` | Settings | Settings |
| `/settings/password` | Change Password | Change password; Password changed successfully.; Signing you out…; Updating… |

## staff

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/staff/assigned-tasks` | Assigned Tasks | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/circulars` | Staff Circulars & Operational Duties | Staff Circulars & Operational Duties |
| `/(approver)/staff/duties` | Duties | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/history` | Staff History | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/leaves` | Staff Leaves | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/my-day` | My Day | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/my-profile` | Staff Profile | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/notifications` | Notifications | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff` | Staff | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/profile` | Staff Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/(approver)/staff/request-status` | Request Status | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/staff/requests` | Staff Requests | Loading page...; Column 1; Column 2; Column 3 |

## student

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(student)/student/academics` | Academics Student | Academic workspace |
| `/(student)/student/achievements` | Achievements & Goals | Achievements; In progress; No achievements are available right now. |
| `/(student)/student/activity` | My Activity | Recent Activity; No activity yet. |
| `/(student)/student/anti-ragging` | Case filed successfully | Referred to higher authority; Assigned to; Last updated; Committee note |
| `/(student)/student/assignments` | My Assignments | Assigned work |
| `/(student)/student/attendance-calendar` | Attendance Calendar | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/attendance/dispute` | File attendance dispute | File attendance dispute; Dispute details; Date of the session; Reason for dispute |
| `/(student)/student/attendance/live` | Live attendance | Open sessions; Class results |
| `/(student)/student/attendance` | Attendance | Attendance & Safe Skips — Monitor overall attendance rate, safe skips, class schedule, and file attendance disputes — Maintaining at least 75% attendance prevents exam debarment. Use Safe Skips to plan leaves safely or file a dispute if marked absent by mistake. |
| `/(student)/student/bridge` | Student Bridge | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/calendar` | My Calendar | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/campus` | Campus | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/class-dashboard` | Class Dashboard | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/class-requests` | Class requests | Raise a request; My requests |
| `/(student)/student/complaints/[id]` | Grievance Detail & Resolution | Grievance Detail & Resolution — Track the investigation, assignment, and resolution timeline of your grievance ticket — Follow step-by-step progress as campus staff investigate, communicate updates, and close the issue within stated SLA targets. |
| `/(student)/student/complaints/new` | New Complaint | Complaint Category; Select category…; Will route to:; Title |
| `/(student)/student/complaints` | Grievance Central | Grievance Central — Review submitted grievances, track resolution progress, and respond to staff inquiries — Click any complaint below to view its timeline, reply to staff, or escalate if the SLA deadline is breached. |
| `/(student)/student/coordinator` | Class Coordinator Portal | Relay inbox; Collect a concern; Class open requests |
| `/(student)/student/dashboard` | Student Dashboard | Campus pulse; Today at a glance |
| `/(student)/student/exams` | Exams | Examinations & Assessments — Check exam timetables, hall ticket allocations, seat arrangements, and results — Review exam session dates, hall numbers, and required exam guidelines prior to reporting to examination centres. |
| `/(student)/student/faculty/[id]` | Student Faculty Profile | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/fees` | Fees | Fees & Financial Dues — Review tuition fees, hostel dues, scholarship adjustments, and payment receipts — Clearing semester dues before deadlines ensures uninterrupted exam hall ticket issuance and registration. |
| `/(student)/student/gate-pass` | Gate Pass | Redirects to /student/passes |
| `/(student)/student/history` | Gate Scan History | Clear all; Showing |
| `/(student)/student/hostel-mess` | Student Hostel Mess | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/hub` | Student Hub | Recent Requests &amp; Passes; Digital ID &amp; Pass Wallet; Mess &amp; Campus Living; Academics &amp; Schedule |
| `/(student)/student/id` | Digital Campus ID | Loading ID…; Unable to Load ID Card; Emergency Contact; Roll Number Breakdown |
| `/(student)/student/knowledge` | Knowledge &amp; Feedback | Knowledge Centre; All; All Categories; Report as outdated |
| `/(student)/student/leave-requests` | Leave Requests | Redirects to /student/permissions/new |
| `/(student)/student/library` | Library | Library & Books — Check catalog holdings, active book issues, due dates, and outstanding library fines — Renew or return books before due dates to prevent daily overdue fines and maintain lending privileges. |
| `/(student)/student/marks` | Marks | Grades & Academic Marks — View internal marks, semester grade cards, credits earned, and GPA performance — Regularly reviewing internal assessment marks helps identify subjects needing re-evaluation or attendance improvements before finals. |
| `/(student)/student/materials` | Student Materials | Loading materials…; Could not load materials; Try again; Open |
| `/(student)/student/mess-bill` | Mess Bill & Meal Opt-Outs | What&apos;s on this bill; Opt out of a upcoming meal |
| `/(student)/student/mess/hierarchy` | Mess role hierarchy | Mess role hierarchy; Quick flow — at meal time; Mess In-Charge; Student |
| `/(student)/student/mess` | Mess &amp; Dining | My meal history |
| `/(student)/student/mess/qr` | My Rotating Mess Token | Open Dish Interest Polls |
| `/(student)/student/mess/reviews` | Student Mess Reviews | Meal Reviews; Refresh; Saving…; Your reviews today |
| `/(student)/student/mess/special` | Mess — menu, specials &amp; tokens | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/mess/token/[eventId]` | My Token | Back; Token details unavailable.; Rotating code; Frozen — active when the window opens |
| `/(student)/student/mess/token` | Mess Meal Token | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/my-events` | My Events | My Events |
| `/(student)/student/notifications/alerts` | Alerts | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/notifications/announcements` | Announcements | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/notifications` | Notifications | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student` | Student Entry | Redirects to /student/dashboard |
| `/(student)/student/pass-application` | Pass Application | Redirects to /student/permissions/new |
| `/(student)/student/passes/[ticket]` | Pass Lifecycle | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/passes` | My Gate Passes | My documents |
| `/(student)/student/permissions/new` | New Permission &amp; Leave Request | Loading pass types…; Pass type; From *; To * |
| `/(student)/student/permissions` | My Permission &amp; Leave Requests | View details; Reapply; My Permission &amp; Leave Requests; New Permission |
| `/(student)/student/profile-security` | Student Profile Security | Profile Loading; Retrieving encrypted profile session...; Email Address; Account Status |
| `/(student)/student/profile-security/pass-qr` | Pass Qr | Pass QRs; New pass application; All pass history; View QR |
| `/(student)/student/profile-security/sessions` | Active sessions | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/profile` | Your Student Profile &amp; Settings | Profile Loading; Retrieving encrypted profile session...; Email Address; Account Status |
| `/(student)/student/profile/privacy` | Privacy &amp; Consent | Privacy &amp; Consent; Loading consent records…; Withdraw; Grant |
| `/(student)/student/qr` | Student Qr | Redirects to /student/id?tab=mess |
| `/(student)/student/recap` | Semester Recap | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/register` | Course Registration | Loading pre-made curriculum…; Selected:; Approval: Advisor → HoD → Academic Section; Core |
| `/(student)/student/request-tracking` | Request Tracking | Redirects to /student/permissions |
| `/(student)/student/scholarships` | Scholarships | Scholarships & Financial Aid — Track merit scholarships, welfare endowments, grant disbursements, and eligibility criteria — Scholarship disbursements automatically apply toward pending semester tuition balances or designated bank accounts. |
| `/(student)/student/services` | Student Services | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/session-distribution` | Session distribution | Session distribution; Sessions held; Total present; Total absent |
| `/(student)/student/session-overview` | Session overview | Retry; Session overview; Sessions held; Present |
| `/(student)/student/sos` | Campus Emergency SOS | Category; Priority; Auto-detect nearest campus location |
| `/(student)/student/subject/[code]` | Student Subject Detail | Open |
| `/(student)/student/timetable` | Student Timetable | Loading page...; Column 1; Column 2; Column 3 |
| `/(student)/student/today-class` | Today&apos;s classes | Could not load today&apos;s classes; Today&apos;s classes; Rate this session; Close |
| `/student/attendance/confirm` | Legacy Student Confirm | Redirects to /student/attendance/live |

## super-admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/super-admin/spatial-map` | Super Admin Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## supervisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(supervisor)/supervisor/gates/activity` | Gate Activity | Gate Activity Stream — Monitor live gate operations, entry and exit flow volumes, and guard post occupancy — Hourly movement streams reveal bottlenecked gates and allow dynamic redeployment of guard staff before surges accumulate. |
| `/(supervisor)/supervisor/gates/live` | Gate Live | Export CSV |
| `/(supervisor)/supervisor/gates/monitoring` | Gate Monitoring | Gate Monitoring; All directions; IN; OUT |
| `/(supervisor)/supervisor/gates` | Gates Index | Redirects to /supervisor/gates/live |
| `/(supervisor)/supervisor/gates/wall` | Gate Wall | Uses: /api/supervisor/dashboard |
| `/(supervisor)/supervisor/hierarchy` | Supervisor Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(supervisor)/supervisor/home` | Supervisor Today | Shift Handover; Hand over to role; Notes (optional); Items to hand over |
| `/(supervisor)/supervisor` | Approvals | Supervisory Desk — Primary supervisory command plane for gate operations, security escalations, and guard shifts — The supervisory command desk centralizes immediate actionable approvals, guard assignments, and active gate escalations. |
| `/(supervisor)/supervisor/profile` | Profile | Supervisor Profile — Manage supervisor credentials, contact information, and duty preferences — Supervisor contact details are published to gate operators for instant dispatch and emergency communication. |
| `/(supervisor)/supervisor/reports` | Reports | Scope &amp; Privacy; RBAC Scoped |
| `/(supervisor)/supervisor/response/escalations` | Escalations | Send feedback to department; Send; Feedback history; No feedback sent yet |
| `/(supervisor)/supervisor/response/exceptions` | Exceptions | Policy Exceptions Queue — Audit policy deviations, pass mismatch warnings, and transit exception logs — Auditing automated access rejections prevents pass tampering, tailgating, and repeated expired-pass attempts. |
| `/(supervisor)/supervisor/response/incidents` | Incidents | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(supervisor)/supervisor/response` | Response Index | Redirects to /supervisor/response/escalations |
| `/(supervisor)/supervisor/security` | Campus Security & Shift Operations | Use GPS; Add Place |
| `/(supervisor)/supervisor/security/presence` | Security Presence History | Refresh; Requester; Roll; Assigned Guard |
| `/(supervisor)/supervisor/shift/handover` | Shift Handover | Shift Handover Console — Facilitate seamless operational briefing, outstanding issue transfer, and shift sign-off — Structured handovers prevent security gaps between shift transitions and transfer pending investigations to incoming officers. |
| `/(supervisor)/supervisor/shift/history` | Shift History | Shift Archival History — Audit previous shift logs, guard attendance fidelity, and historical incident resolutions — Historical shift ledgers provide verifiable records for attendance auditing, disciplinary investigations, and regulatory compliance. |
| `/(supervisor)/supervisor/shift/live` | Shift Live | Active Shift Operations — Live shift tracking, active guard allocations, and real-time station roster monitoring — Tracking guard presence in real time prevents unmanned perimeter posts and manages meal or relief rotations smoothly. |
| `/(supervisor)/supervisor/shift` | Shift Index | Redirects to /supervisor/shift/live |
| `/(supervisor)/supervisor/team/curfew` | Team Curfew | Hostel Curfew Oversight — Enforce campus curfew policies, track overnight student transit, and flag late returns — Late return alerts help wardens and supervisors initiate safety checks before curfews close for the night. |
| `/(supervisor)/supervisor/team` | Team Index | Redirects to /supervisor/team/workers |
| `/(supervisor)/supervisor/team/posts` | Guard Posts | Refresh; Scan QR to assign; Export CSV; All |
| `/(supervisor)/supervisor/team/shifts` | Team Shifts | Uncovered; Covered; Assign / Cover |
| `/(supervisor)/supervisor/team/workers` | Workers | Guard Personnel Roster — Supervise security guard personnel, verify on-duty station status, and allocate relief staff — Direct guard oversight ensures post accountability, verifies active terminal check-ins, and tracks worker contact details. |
| `/supervisor/spatial-map` | Security Supervisor Spatial Map | Role-scoped spatial map (area: security) — people/places map for this role. |

## support

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/support` | Sent | New Support Request; Developer |

## sysadmin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(sysadmin)/sysadmin/academic-status` | Academic Status Manager | Try again; Academic Status Manager; Approve; Reject |
| `/(sysadmin)/sysadmin/access-keys` | Code generated | Generate code for a student; Recently issued codes |
| `/(sysadmin)/sysadmin/access` | Access Hub | Role & Permission Matrix; Active Sessions Monitor; Academic Batch Promotions |
| `/(sysadmin)/sysadmin/achievements` | Sysadmin Achievements | Uses: /api/campus/achievements |
| `/(sysadmin)/sysadmin/actions` | Operator Actions | Retry; Dismiss; Live Health; Loading forecasts… |
| `/(sysadmin)/sysadmin/adapters-and-runtime` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/admin-center` | System Administration Center | Go to System Administration; Loading backup &amp; maintenance data…; Run Backup Now; Run Maintenance |
| `/(sysadmin)/sysadmin/agent-command-center` | Agent Command Center | Refresh |
| `/(sysadmin)/sysadmin/ai` | Sysadmin AI | Agent / Kernel Throughput; LLM Circuit; LLM Circuit Breaker; Add Course |
| `/(sysadmin)/sysadmin/alerts` | Redirect | Redirects to /sysadmin?view=alerts |
| `/(sysadmin)/sysadmin/alerts/rules` | Error | Alert Rules Management; Refresh; Create Rule; Active Alert Rules |
| `/(sysadmin)/sysadmin/alumni/auto` | Redirect | Redirects to /sysadmin?view=alumni |
| `/(sysadmin)/sysadmin/alumni/deprovisioned` | Redirect | Redirects to /sysadmin?view=alumni |
| `/(sysadmin)/sysadmin/alumni/graduated` | Redirect | Redirects to /sysadmin?view=alumni |
| `/(sysadmin)/sysadmin/alumni` | Alumni | Redirects to /sysadmin?view=alumni |
| `/(sysadmin)/sysadmin/analytics` | Sys Admin Analytics | Gate traffic; On campus over time; Department breakdown; Role distribution |
| `/(sysadmin)/sysadmin/announcements` | Sys Admin Announcements | Announcements; Create Broadcast; Publish now; Schedule for later |
| `/(sysadmin)/sysadmin/app-map` | App Map | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/application-health` | Application Health | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/approvals` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/attendance` | Overview | Inspector; No related records; Failed to load; Retry |
| `/(sysadmin)/sysadmin/audit` | Redirect | Redirects to /sysadmin?view=audit |
| `/(sysadmin)/sysadmin/autonomous` | Autonomous Monitoring | Gate Job Endpoints; Deployment; Gate Mode |
| `/(sysadmin)/sysadmin/autopilot` | Redirect | Redirects to /sysadmin?view=autopilot |
| `/(sysadmin)/sysadmin/backup-maintenance` | Backup &amp; Maintenance Center | Storage Devices; USB Hardware Discovery; Resource Classification; Recovery Center |
| `/(sysadmin)/sysadmin/backup` | Sysadmin Backup | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/bot` | Telegram Bot Assistant @cej_server_bot | Verify Telegram Link |
| `/(sysadmin)/sysadmin/campus-map` | Campus Map | Map failed to load; Retry; Boundary; Buildings |
| `/(sysadmin)/sysadmin/center` | System Administration Center | Loading System Administration Center…; System Administration Center; Retry; Host Uptime |
| `/(sysadmin)/sysadmin/classes` | Admin Classes | Department; Select; Year; Section |
| `/(sysadmin)/sysadmin/coc` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/communities` | Sysadmin Communities | Moderated |
| `/(sysadmin)/sysadmin/compliance` | Redirect | Redirects to /sysadmin?view=compliance |
| `/(sysadmin)/sysadmin/consent` | Sysadmin Consent | No consent records yet. |
| `/(sysadmin)/sysadmin/cron` | Sysadmin Cron | Job; Cron; Status; Last run |
| `/(sysadmin)/sysadmin/data` | Data Management Hub | Database Backup & Restore; Create snapshots or restore database state.; Restore Snapshot; Loading backups... |
| `/(sysadmin)/sysadmin/database-health` | Database Health | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/departments` | Redirect | Redirects to /sysadmin?view=departments |
| `/(sysadmin)/sysadmin/deployments` | Redirect | Redirects to /sysadmin?view=deployments |
| `/(sysadmin)/sysadmin/devices` | Sysadmin Devices | Hardware Readiness Notice |
| `/(sysadmin)/sysadmin/docker-services` | Docker Services | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/events` | Sysadmin Events | Uses: /api/campus/events |
| `/(sysadmin)/sysadmin/exam-day` | Sysadmin Exam Day | Pending approvals by stage; Candidate; Stage; Status |
| `/(sysadmin)/sysadmin/exit-reasons` | Exit Reasons | Exit Reasons & Outpass Governance; Add Exit Reason; Loading exit reasons telemetry…; Reason Code |
| `/(sysadmin)/sysadmin/faculty-assignments` | Admin Faculty Assignments | Faculty; Select; Class; Subject |
| `/(sysadmin)/sysadmin/feature-flags` | Redirect | Redirects to /sysadmin?view=feature-flags |
| `/(sysadmin)/sysadmin/gate-schedule` | Sysadmin Gate Schedule | Live Today; Jump to Today |
| `/(sysadmin)/sysadmin/gates` | Updated | Kiosk Default Operator |
| `/(sysadmin)/sysadmin/governance` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/health/[tab]` | Health Tab | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/health` | Sys Admin Health Index | Redirects to /sysadmin/application-health |
| `/(sysadmin)/sysadmin/hostel-tickets` | Hostel Tickets | Inspector; No related records; Failed to load; Retry |
| `/(sysadmin)/sysadmin/infrastructure` | Infrastructure | Docker Fleet; Refresh; Busiest containers (CPU, relative to peak); Container |
| `/(sysadmin)/sysadmin/integrations` | Redirect | Redirects to /sysadmin?view=integrations |
| `/(sysadmin)/sysadmin/jobs` | Redirect | Redirects to /sysadmin?view=jobs |
| `/(sysadmin)/sysadmin/kernel-health` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/maintenance` | Redirect | Redirects to /sysadmin?view=maintenance |
| `/(sysadmin)/sysadmin/manage` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/mess/analytics` | Sysadmin Mess Analytics | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/mess/days` | Sysadmin Mess Days | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/mess/items` | Sysadmin Mess Items | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/mess` | Sysadmin Mess | Redirects to /sysadmin/mess/items |
| `/(sysadmin)/sysadmin/mess/today` | Sysadmin Mess Today | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/modules` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/monitoring/containers` | Monitoring Containers | Docker Fleet; Refresh; Busiest containers (CPU, relative to peak); Container |
| `/(sysadmin)/sysadmin/monitoring/database` | Monitoring Database | Loading database &amp; cache health…; PostgreSQL; Redis |
| `/(sysadmin)/sysadmin/monitoring/grafana` | Monitoring Grafana | Checking Grafana availability…; Grafana Dashboards; Range; Check |
| `/(sysadmin)/sysadmin/monitoring/logs` | Monitoring Logs | Observability Stack & Live Container Logs; Live 10s; Refresh; Open Grafana 11.5.1 |
| `/(sysadmin)/sysadmin/monitoring/metrics` | Monitoring Metrics | Metrics are served by the |
| `/(sysadmin)/sysadmin/monitoring` | Monitoring Hub | System Health; Refresh; Uptime; Load (1m): |
| `/(sysadmin)/sysadmin/navigation` | Navigation Editor | Dynamic Sidebar Navigation Editor; Add Nav Item; Order; Group Header |
| `/(sysadmin)/sysadmin/notifications` | Redirect | Redirects to /sysadmin?view=notifications |
| `/(sysadmin)/sysadmin` | Sysadmin Command Center | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/parents` | Error | Register Parent / Guardian; Students Awaiting Guardian Link; Link Guardian to Student |
| `/(sysadmin)/sysadmin/people` | Redirect | Redirects to /sysadmin?view=people |
| `/(sysadmin)/sysadmin/policy-console` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/policy` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/profile` | Telemetry Notice | Update Profile Details; Change Master Password |
| `/(sysadmin)/sysadmin/promotions` | Redirect | Redirects to /sysadmin?view=promotions |
| `/(sysadmin)/sysadmin/reasons` | Sysadmin Reasons | Custom Permission Reasons; Add Reason; Configured Reasons; Loading reasons... |
| `/(sysadmin)/sysadmin/redis-worker` | Redis Worker | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/reports` | Sys Admin Reports | Generate report; Recent reports |
| `/(sysadmin)/sysadmin/retention-policies` | Sysadmin Retention Policies | No retention policies configured. |
| `/(sysadmin)/sysadmin/roles` | Role Hierarchy | System Governance Control Modules; SysAdmin Profile; Live System Audit Telemetry Stream; View Full Audit Trail |
| `/(sysadmin)/sysadmin/runbooks` | Redirect | Redirects to /sysadmin?view=runbooks |
| `/(sysadmin)/sysadmin/runtime` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/safety` | Redirect | Redirects to /sysadmin?view=safety |
| `/(sysadmin)/sysadmin/scheduled-jobs` | Redirect | Redirects to /sysadmin?view=scheduled-jobs |
| `/(sysadmin)/sysadmin/scheduling` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/security-and-topology` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/security` | Sysadmin Security | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/security/posture` | Security Posture | Loading security posture…; Refresh |
| `/(sysadmin)/sysadmin/sessions` | Redirect | Redirects to /sysadmin?view=sessions |
| `/(sysadmin)/sysadmin/settings` | Sysadmin Alias | Redirects to /sysadmin |
| `/(sysadmin)/sysadmin/sms/templates` | Sysadmin Sms Templates | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/staff` | Redirect | Redirects to /sysadmin?view=staff |
| `/(sysadmin)/sysadmin/students/[id]` | Sysadmin Student Detail | Loading page...; Column 1; Column 2; Column 3 |
| `/(sysadmin)/sysadmin/students` | Linked | Recently Added; Add New Student |
| `/(sysadmin)/sysadmin/subjects` | Admin Subjects | No subjects found. |
| `/(sysadmin)/sysadmin/support` | Sys Admin Support | Support Ticket Management; Total Tickets; Open; Resolved |
| `/(sysadmin)/sysadmin/system` | System Hub | System Health & Telemetry; Scheduled Cron Jobs; Integration Hub; Smart Shift Scheduling |
| `/(sysadmin)/sysadmin/webhooks` | Redirect | Redirects to /sysadmin?view=webhooks |
| `/sysadmin/roles-hierarchy` | Roles Hierarchy Standalone | Enterprise Role Command Center; Grid Bento View; Sequential Tree DAG; Active Domain Nodes |

## vice-principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/vice-principal/academics/departments` | Academic Departments Register | Academic Departments Register — Monitor academic departments, faculty allocations, and instructional metrics — Monitoring departmental instructional delivery and faculty allocations ensures high educational quality across curricula. |
| `/(approver)/vice-principal/academics/exceptions` | Academic Exceptions Queue | Academic Exceptions Queue — Institutional academic exception audit, curriculum deviation tracking, and attendance shortfalls — Tracking academic exceptions identifies students needing curriculum remediation, course waivers, or attendance intervention. |
| `/(approver)/vice-principal/academics` | Page | Redirects to /vice-principal/academics/departments |
| `/(approver)/vice-principal/analytics` | Vp Analytics | Campus Analytics &amp; People Telemetry; Top Depts &amp; Units; No active users by department; Top Actions Triggered |
| `/(approver)/vice-principal/approvals/all` | Consolidated Approvals Register | Consolidated Approvals Register — Complete administrative overview of all institutional permissions, leaves, and gate passes — A consolidated register provides full operational visibility over pending, approved, and escalated workflows across all wings. |
| `/(approver)/vice-principal/approvals/escalated` | Escalated Approvals Ledger | Escalated Approvals Ledger — High-priority review for requests escalated by HODs, wardens, or SLA timeouts — Intervening on escalated items resolves departmental deadlocks and upholds consistent institutional standards. |
| `/(approver)/vice-principal/approvals` | Page | Redirects to /vice-principal/approvals/pending |
| `/(approver)/vice-principal/approvals/pending` | Vp Pending | Redirects to /vice-principal/pending-approvals |
| `/(approver)/vice-principal/attendance-exceptions` | Vp Attendance Exceptions | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/decision-history` | Vp Decision History | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/delegated-responsibilities` | Examination coordination | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/department-performance` | Vp Department Performance | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/escalated-requests` | Vp Escalated | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/examination-coordination` | Vp Examination | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/examinations` | Vp Examinations | Redirects to /vice-principal/examination-coordination |
| `/(approver)/vice-principal/hierarchy` | Vice Principal Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/vice-principal/history/30-days` | Monthly Decision History | Monthly Decision History — Audit trail of decisions, approvals, and executive determinations over the last 30 days — A monthly audit window reveals medium-term decision patterns, approval distribution, and potential policy pain points. |
| `/(approver)/vice-principal/history/7-days` | Weekly Decision Audit | Weekly Decision Audit — Weekly operational review of recent approver decisions, delegations, and clearances — Reviewing weekly determinations ensures recent complex cases were resolved in full accordance with campus guidelines. |
| `/(approver)/vice-principal/history/90-days` | Quarterly Decision Archive | Quarterly Decision Archive — Quarterly institutional governance audit and historical request analytics — Quarterly archives provide longitudinal evidence for academic council audits, accreditation reviews, and policy refinements. |
| `/(approver)/vice-principal/history` | Page | Redirects to /vice-principal/history/30-days |
| `/(approver)/vice-principal/home` | Overview | Daily brief; Today&#39;s progress |
| `/(approver)/vice-principal/hostel-security-summaries` | Hostel security rollup | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal` | Executive Approvals Desk | Executive Approvals Desk — Primary executive approvals desk for institutional leaves, gate passes, and academic clearances — The approvals desk empowers the Vice Principal to review, endorse, or escalate high-impact institutional permissions efficiently. |
| `/(approver)/vice-principal/pending-approvals` | Vp Pending Approvals | Clear; Loading pending decisions…; Select; Open full timeline |
| `/(approver)/vice-principal/profile` | Vice Principal Profile | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/students/[id]` | Vice Principal Student Detail | Loading page...; Column 1; Column 2; Column 3 |
| `/(approver)/vice-principal/students` | Vice Principal Students | Loading page...; Column 1; Column 2; Column 3 |

## visitor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/visitor/approval-status` | Visitor | Redirects to /visitor |
| `/visitor/checkin-out` | Visitor | Redirects to /visitor/visit |
| `/visitor/history` | History | Loading page...; Column 1; Column 2; Column 3 |
| `/visitor/host-info` | Visitor | Redirects to /visitor/visit |
| `/visitor` | Visitor Portal | Loading page...; Column 1; Column 2; Column 3 |
| `/visitor/profile` | Visitor Profile | Account & Support Utilities; Change Password; Notifications; Help Center |
| `/visitor/registration` | Registration | Loading page...; Column 1; Column 2; Column 3 |
| `/visitor/request` | Visit Request | Loading page...; Column 1; Column 2; Column 3 |
| `/visitor/visit-details` | Visitor | Redirects to /visitor/visit |
| `/visitor/visit` | Your visit | Loading page...; Column 1; Column 2; Column 3 |

## warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/warden` | Warden Redirect | Redirects to /principal |

## worker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/worker/history` | Worker History | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/worker` | Worker | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/worker/profile` | Worker Profile | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/worker/shifts` | My Shift | Loading page...; Column 1; Column 2; Column 3 |
| `/(operator)/worker/work-orders` | My Work Orders | Loading page...; Column 1; Column 2; Column 3 |