# Page Context by Role

Every screen in Gate Monitor (`src/app/**/page.tsx`, 625 pages). For each page: what it is (title) and what's on it / when you use it (section headings or delegated component headings). Pages grouped by role/route segment.

> Source of truth: the page files themselves. Who can reach a page is decided by route-level RBAC (`AuthGuard allowedRoles`) + capabilities (`hasCapability`); see `RBAC.md` and `docs/feature-context-by-role.md`.

## about

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/about` | About {COLLEGE.officialName} | Accreditation; Programmes; Campus; What the portal does |

## admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(admin)/admin/academic-automation` | Academic Automation | {title} |
| `/(admin)/admin/academic` | Academic Catalogs & Schedule Exceptions | Academic Years ({years.length}); Branches ({branches.length}); Schedule Exceptions ({exceptions.length}); Institutional Deadlines ({deadlines.length}) |
| `/(admin)/admin/alerts` | Alert Center | {title} |
| `/(admin)/admin/alumni` | Overview | {title} |
| `/(admin)/admin/analytics/advanced` | Advanced Analytics | Saved Reports |
| `/(admin)/admin/analytics/occupancy` | Occupancy | {title} |
| `/(admin)/admin/analytics` | Admin Analytics | {title} |
| `/(admin)/admin/analytics/predictive` | Predictive Analytics | Loading AI Predictive Models...; Model Accuracy (MAPE); Root Mean Square Error (RMSE) |
| `/(admin)/admin/analytics/sustainability` | Sustainability | {title} |
| `/(admin)/admin/analytics/traffic` | Traffic | {title} |
| `/(admin)/admin/analytics/users` | User Analytics | {title} |
| `/(admin)/admin/announcements` | Announcements | {title}; Create Broadcast; {a.title} |
| `/(admin)/admin/anti-ragging-config` | Anti-Ragging Alert Configuration | {title} |
| `/(admin)/admin/assignment-tree` | Hierarchy &amp; Student Assignment Tree | {selectedNode?.label}; Assigned Students ({nodeStudents.length}) |
| `/(admin)/admin/attendance/bulk-import` | Admin Attendance Bulk Import | {title} |
| `/(admin)/admin/attendance/hierarchy` | Attendance Hierarchy | {title} |
| `/(admin)/admin/attendance` | Overview | {title}; {s.icon} {s.title}; {target.title} |
| `/(admin)/admin/audit-logs` | Admin Audit Logs | {title} |
| `/(admin)/admin/cases` | Overview | {title} |
| `/(admin)/admin/circulars` | Circular OCR, Classification & Approval | {title}; 1. Scan / Paste Circular Text (OCR & Target Classification); 2. Review Extracted Values & Classified Audience (~{preview.targets.estimated_headcount} recipients,{" "} {Math.round(preview.targets.confidence * 100)}% confidence); 3. Approval Queue & Noted Compliance ({circulars.length}) |
| `/(admin)/admin/classes/[id]` | Class Detail (admin) | Detail view of a single class cohort — students, timetable, faculty, attendance. |
| `/(admin)/admin/classes/[id]/timetable` | Admin Class Timetable | Configure Timetable; Add Period |
| `/(admin)/admin/classes/lifecycle` | Class Lifecycle | {title} |
| `/(admin)/admin/classes` | Overview | {title} |
| `/(admin)/admin/complaints/categories` | Complaint categories | {title} |
| `/(admin)/admin/complaints/chains` | Complaint escalation chains | {title}; {s.icon} {s.title} |
| `/(admin)/admin/dashboard` | Admin Dashboard | Redirects to `/admin/overview` |
| `/(admin)/admin/departments/import` | Admin Departments Import | {title} |
| `/(admin)/admin/departments` | Overview | {title} |
| `/(admin)/admin/events` | Admin Events | {title} |
| `/(admin)/admin/exceptions` | Admin Exceptions | {title} |
| `/(admin)/admin/faculty-assignments` | Admin Faculty Assignments | {title} |
| `/(admin)/admin/faculty/[id]` | Admin Faculty Detail | {title} |
| `/(admin)/admin/faculty` | Admin Faculty | Departmental Attendance Breakdown; Faculty Attendance Directory ({filteredRecords.length}); {selectedFaculty.fullName} |
| `/(admin)/admin/gate-device-configuration` | Admin Gate Device Configuration | {title} |
| `/(admin)/admin/gates/[id]` | Gate Detail | {title} |
| `/(admin)/admin/gates` | Gates | New Gate |
| `/(admin)/admin/gates/schedule` | Gate Schedule | New Access Rule |
| `/(admin)/admin/health` | System Health | {title} |
| `/(admin)/admin/holidays` | Admin Holidays | {MONTHS[month]} {year}; Upcoming Holidays |
| `/(admin)/admin/institutional-configuration` | Admin Institutional Configuration | {title} |
| `/(admin)/admin/kb` | Admin Kb | {title} |
| `/(admin)/admin/lockdown` | Admin Lockdown | {title} |
| `/(admin)/admin/mess/analytics` | Admin Mess Analytics | {title} |
| `/(admin)/admin/mess/days` | Admin Mess Days | {title} |
| `/(admin)/admin/mess/items` | Admin Mess Items | {title} |
| `/(admin)/admin/mess` | Admin Mess | Redirects to `/admin/mess/items` |
| `/(admin)/admin/mess/today` | Admin Mess Today | {title} |
| `/(admin)/admin/notification-settings` | Admin Notification Settings | Channel volume; Delivery queue depth |
| `/(admin)/admin/occupancy` | Occupancy | {title} |
| `/(admin)/admin/ops` | Admin Operations, Drills & Compliance | {title} |
| `/(admin)/admin/overview` | Overview | Live Telemetry &amp; Infographics |
| `/(admin)/admin` | Admin Dashboard | Redirects to `/admin/overview` |
| `/(admin)/admin/parents` | Overview | {title} |
| `/(admin)/admin/passes` | Overview | {title}; {s.icon} {s.title} |
| `/(admin)/admin/permission-policies` | Admin Permission Policies | {title} |
| `/(admin)/admin/profile/appearance` | AdminProfileAppearance | Loading page...; Column 1; Column 2 |
| `/(admin)/admin/profile` | Admin Profile | Redirects to `/admin/profile/personal` |
| `/(admin)/admin/profile/personal` | AdminProfilePersonal | Loading page...; Column 1; Column 2 |
| `/(admin)/admin/profile/security` | AdminProfileSecurity | Loading page...; Column 1; Column 2 |
| `/(admin)/admin/reports` | Admin Reports | Campus admin generates Daily/Weekly/Monthly gate-activity reports from live dashboard data (persisted via /api/admin/reports) and downloads CSV, or exports today's analytics CSV. |
| `/(admin)/admin/roles` | Admin Roles | Role hierarchy; Membership by role |
| `/(admin)/admin/sessions` | Revoke failed | {title} |
| `/(admin)/admin/settings` | Admin Settings | {title}; College Info |
| `/(admin)/admin/sms/compose` | Admin Sms Compose | {title} |
| `/(admin)/admin/sms/queue` | Admin Sms Queue | {title} |
| `/(admin)/admin/staff/[id]` | Admin Staff Detail | {title} |
| `/(admin)/admin/staff` | Overview | {title}; {s.icon} {s.title} |
| `/(admin)/admin/student-representatives` | Student representatives | {title} |
| `/(admin)/admin/students/[id]` | Admin Student Detail | {title} |
| `/(admin)/admin/students/import` | Admin Students Import | {title} |
| `/(admin)/admin/students` | Overview | {title} |
| `/(admin)/admin/subjects` | Admin Subjects | {title} |
| `/(admin)/admin/support` | Admin Support | {title} |
| `/(admin)/admin/sustainability` | Sustainability | {title} |
| `/(admin)/admin/users` | Overview | Reset password; Bulk import users; {title}; {s.icon} {s.title} |
| `/(admin)/admin/visitors` | Admin Visitors | {title} |
| `/(admin)/admin/workers` | Admin Workers | Header |
| `/(admin)/admin/workflow-configuration` | Admin Workflow Configuration | {title} |
| `/admin/duty-schedule` | Duty Schedule | Recurring shifts; This week's shifts |
| `/admin/hierarchy` | Hierarchy Admin | Hierarchy Administration; Add relationship; {rels.length} relationships |
| `/admin/hostel-structure` | Building created | Buildings |
| `/admin/profile-config` | Profile Configuration | Profile & Workspace Configuration |
| `/admin/spatial-map` | Admin Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## alerts

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/alerts/[id]` | {alert.title} | one alert/incident in full. The alert consoles (admin, supervisor, principal, HOD incident feed) are dense lists of many incidents. This page is the "specific event" surface they drill into: severity, the full message, when i |

## autopilot

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/autopilot` | Autopilot | Live Mission Execution Registry; Policy-as-Data Gatekeeper; Protected System Boundaries; Deterministic State Machine Topology |

## bootstrap

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/bootstrap` | Activate Your Account | {title} |

## campus

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/campus/events/[id]` | {event.title} | a single campus event, shown clearly. Reached from the EventsPanel card, the calendar sheet, My Events, and the admin/sysadmin event tables. It is the "specific event" surface the list views link into: when, where, how |
| `/campus` | Campus Engagement | Campus Engagement module page — hosts the student/staff-facing engagement widgets. Wrapped in GuardedPage so unauthenticated visitors or out-of-scope roles are redirected to their default route. All data shown here flows through /api/campus |

## caretaker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/caretaker/audit` | Caretaker Audit | {title} |
| `/(approver)/caretaker/complaints/[id]` | Page | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(approver)/caretaker/complaints` | CaretakerComplaintsIndex | Redirects to `/caretaker` |
| `/(approver)/caretaker/duty` | Caretaker Duty | Today; My standing schedule |
| `/(approver)/caretaker/home` | Caretaker | Role home — dashboard with onboarding and live panels for this role. |
| `/(approver)/caretaker/maintenance` | Maintenance &amp; Complaints | {title} |
| `/(approver)/caretaker/mess` | Block {data.block_id} • {data.session.meal_type} ({data.session.meal_date}) | Not Yet Scanned ({notScanned.length}); Report Mess Issue |
| `/(approver)/caretaker/mess/presence` | Meal presence — update | {title} |
| `/(approver)/caretaker` | Page | {title} |
| `/(approver)/caretaker/profile` | Caretaker Profile | Account & Support Utilities |
| `/(approver)/caretaker/roster` | Caretaker Roster | Caretaker views a read-only live roster of their assigned hostel — students, beds, occupancy per block/floor/room (expanding rooms to see occupants), plus unassigned students, polled from /api/hostel-roster. |
| `/(approver)/caretaker/students/[id]` | {resident?.name ?? "Resident"} | Gate Pass History |
| `/(approver)/caretaker/students` | Students — {data.blockId} | {title} |
| `/(approver)/caretaker/workers` | Workers | {title} |

## chat

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/chat` | Group Threads | {activeGroup?.name ?? "Select a group"} |

## circulars

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/circulars/share/[token]` | {circ.title} | Relay Chain |

## class-advisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-advisor/spatial-map` | Class Advisor Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## class-sessions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-sessions/[sessionId]` | {s.className} | Roster · {data.summary.total} students |

## dean

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/dean/spatial-map` | Dean Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## deputy-warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/deputy-warden/complaints/[id]` | Page | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(approver)/deputy-warden/complaints` | Page | {title} |
| `/(approver)/deputy-warden/curfew-oversight` | Curfew Oversight | {title}; Pending Decisions ({items.length}) |
| `/(approver)/deputy-warden/curfew` | Page | Redirects to `/deputy-warden/curfew-oversight` |
| `/(approver)/deputy-warden/daily-overview` | Outpass Queue | {title} |
| `/(approver)/deputy-warden/decision-history` | Deputy Warden Decision History | {title} |
| `/(approver)/deputy-warden/delegated-approvals` | Deputy Warden Delegated Approvals | {title} |
| `/(approver)/deputy-warden/gate-movement` | Deputy Warden Gatemovement | {title} |
| `/(approver)/deputy-warden/hierarchy` | Deputy Warden Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/deputy-warden/home` | Deputy Warden | Role home — dashboard with onboarding and live panels for this role. |
| `/(approver)/deputy-warden/incident-reporting` | Deputy Warden Incidents | {title} |
| `/(approver)/deputy-warden/leave-requests` | Deputy Warden Leave | {title} |
| `/(approver)/deputy-warden` | Deputy Warden Outpass | {title} |
| `/(approver)/deputy-warden/profile` | Deputy Warden Profile | Account & Support Utilities |
| `/(approver)/deputy-warden/shift-handover` | Deputy Warden Handover | {title} |

## directory

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/directory` | Directory | Contact Directory |

## emo

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/emo/complaints/[id]` | Page | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(approver)/emo/complaints` | Page | {title} |
| `/(approver)/emo` | Electrical Maintenance Officer (EMO) | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(approver)/emo/profile` | Emo Profile | Account & Support Utilities |

## exam

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/exam/permissions/oie` | ExamPermissionsOie | {title} |
| `/(approver)/exam/permissions` | Exam Permissions | Redirects to `/exam/permissions/oie` |
| `/(approver)/exam/permissions/vice-principal` | ExamPermissionsVp | {title} |
| `/exam/superintendent/hierarchy` | Exam Superintendent Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/exam/superintendent/home` | Exam Superintendent | Role home — dashboard with onboarding and live panels for this role. |
| `/exam/superintendent/incidents` | Exam Superintendent Incidents | {title} |
| `/exam/superintendent` | Exam Superintendent Access | {title} |
| `/exam/superintendent/reports` | Exam Superintendent Reports | {title} |
| `/exam/superintendent/schedule` | Exam Superintendent Schedule | {title} |

## exam-branch

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-branch/calendar` | Exam Branch Calendar | {title} |
| `/exam-branch/discrepancies` | Exam Branch Discrepancies | {title} |
| `/exam-branch/docs` | Exam Branch Docs | {title} |
| `/exam-branch/hierarchy` | Exam Branch Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/exam-branch/home` | Exam Branch | {stepIndex + 1}. {step.title} |
| `/exam-branch/oie-approval-requests` | Overview | {title} |
| `/exam-branch/oie-handoff` | OIE Handoff | {title} |
| `/exam-branch` | Exam Branch Pass Queue | {title} |
| `/exam-branch/profile` | Exam Branch Profile | Account & Support Utilities |
| `/exam-branch/records` | Overview | {title} |
| `/exam-branch/reports` | Exam Branch Reports | {title} |
| `/exam-branch/spatial-map` | Exam Branch Spatial Map | Role-scoped spatial map (area: exam) — people/places map for this role. |
| `/exam-branch/verification` | Exam Branch Verification | {title} |

## exam-superintendent

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-superintendent/spatial-map` | Exam Superintendent Spatial Map | Role-scoped spatial map (area: exam) — people/places map for this role. |

## faculty

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/faculty/academics` | Academics | {title} |
| `/faculty/assignments/[assignmentId]` | {a?.title ?? "Assignment"} | {title} |
| `/faculty/assignments` | Assignments | {title} |
| `/faculty/attendance/command-center` | AttendanceCommandCenter | {title} |
| `/faculty/attendance/live/[id]` | {session.classLabel} · Period {session.periodNo} {session.subjectCode ? ` · ${session.subjectCode}` : ""} | {title} |
| `/faculty/attendance/live` | Live attendance | {title} |
| `/faculty/attendance` | Faculty Attendance | {title} |
| `/faculty/attendance/pre-class` | Pre Class Attendance | {title} |
| `/faculty/attendance/take` | Take attendance | {title} |
| `/faculty/bridge` | LegacyBridge | Redirects to `/faculty/academics?tab=bridge` |
| `/faculty/evaluations` | LegacyEvaluations | Redirects to `/faculty/academics?tab=evaluations` |
| `/faculty/internal-exams` | LegacyInternalExams | Internal exam proposals |
| `/faculty/marks` | CIE &amp; internal marks | {title} |
| `/faculty/marks/student/[studentId]` | {name} | {title} |
| `/faculty/materials` | Study materials | {title} |
| `/faculty/mentees/[studentId]` | {mentee.name} | {title} |
| `/faculty/mentees` | LegacyMentees | Redirects to `/faculty/academics?tab=mentees` |
| `/faculty` | Faculty | {title}; {identity.name ?? "Faculty"} |
| `/faculty/periods/[periodNo]` | Period {periodNo \\|\\| "—"} · {className} | {title} |
| `/faculty/profile` | {identity.name ?? "Faculty"} | {title} |
| `/faculty/schedule` | Faculty Schedule | {title} |
| `/faculty/spatial-map` | Faculty Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## family

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(family)/family` | Family | {title}; {famRole} · Ward {ward?.name ?? "(no ward linked)"}; Pass History & 5-Step Audit; Visit Log & Gate Timestamps |
| `/(family)/family/passes` | Family Passes | {title}; {famRole} · Ward {ward?.name ?? "(no ward linked)"}; Pass History & 5-Step Audit; Visit Log & Gate Timestamps |

## forbidden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/forbidden` | 403 — Access Restricted | {title} |

## gate

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/gate/[gateId]` | Your gate | {title} |
| `/(operator)/gate` | GateRoot | Redirects to `/operator` |

## guardian

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/guardian/child-attendance` | Child Attendance | {title}; 7-Day Gate Activity — {c.name}; {name} |
| `/(approver)/guardian/child-movement` | Page | Redirects to `/guardian/movement-info` |
| `/(approver)/guardian/child-requests` | Overview | Pending Requests |
| `/(approver)/guardian/child-status` | Child Status | {title} |
| `/(approver)/guardian/child` | Page | Redirects to `/guardian/child-status` |
| `/(approver)/guardian/contact-info` | Contact Info | Registered details; Update name &amp; phone |
| `/(approver)/guardian/movement-info` | Movement Info | Recent gate movements |
| `/(approver)/guardian/notifications` | Notifications | {title}; NotificationCenter |
| `/(approver)/guardian` | Overview | {title} |
| `/(approver)/guardian/pass-leave-submission` | Pass Leave Submission | New request; Ward request timeline |
| `/(approver)/guardian/passes` | Page | Redirects to `/guardian/pass-leave-submission` |
| `/(approver)/guardian/profile` | Guardian Profile | Account & Support Utilities |
| `/(approver)/guardian/request-status` | Request Status | Ward requests |
| `/(approver)/guardian/settings` | Page | Redirects to `/guardian/contact-info` |
| `/(approver)/guardian/visit-schedule` | Visit Schedule | {title} |

## help

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/help` | Help &amp; Frequently Asked Questions | Contact support |

## hierarchy

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/hierarchy` | Hierarchy Hub | Role-aware redirect to the signed-in role's scoped hierarchy page (principal/hod/faculty/admin). |

## hod

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hod/approvals/escalated` | Escalated Approvals | {title}; Pending Decisions ({items.length}) |
| `/(approver)/hod/approvals` | Approvals | Redirects to `/hod/approvals/pending` |
| `/(approver)/hod/approvals/pending` | Hod Pending | {title}; Pending Decisions ({items.length}) |
| `/(approver)/hod/attendance` | Hod Attendance Performance | {title} |
| `/(approver)/hod/class-reviews` | Hod Class Reviews | {title} |
| `/(approver)/hod/classes/[id]/attendance` | Hod Class Attendance | {title} |
| `/(approver)/hod/classes/[id]/representatives` | Hod Class Representatives | {title} |
| `/(approver)/hod/classes/[id]/teacher` | Hod Class Teacher | {title} |
| `/(approver)/hod/classes/[id]/timetable` | Hod Class Timetable | {title} |
| `/(approver)/hod/classes/create` | Hod Create Class | {title} |
| `/(approver)/hod/classes` | Classes | {title} |
| `/(approver)/hod/complaints/[id]` | Hod Complaint Detail | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(approver)/hod/contents` | Department Contents | {title} |
| `/(approver)/hod/dashboard` | Hod Os Dashboard | {title}; {identity?.name ?? "HOD"} |
| `/(approver)/hod/eligibility` | Hod Eligibility | {title} |
| `/(approver)/hod/exam-review` | Exam Review | {title} |
| `/(approver)/hod/faculty/[id]/classes` | Faculty Drill Down | {title} |
| `/(approver)/hod/faculty/attendance` | Faculty Attendance | {title}; Department workforce |
| `/(approver)/hod/faculty/directory` | Faculty Directory | {title}; Assign Faculty to Classes; Active Assignments ({activeAssignments.length}) |
| `/(approver)/hod/faculty` | Faculty | Redirects to `/hod/faculty/directory` |
| `/(approver)/hod/flexible-class` | Flexible Class | {title} |
| `/(approver)/hod/freeze-status` | Hod Freeze Status | {title} |
| `/(approver)/hod/hierarchy` | Hod Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/hod/home` | Overview | Role home — dashboard with onboarding and live panels for this role. |
| `/(approver)/hod/member/[id]` | {m.name} | {title} |
| `/(approver)/hod/os` | Hod Os | {title} |
| `/(approver)/hod` | Pending Approvals | {title} |
| `/(approver)/hod/profile` | Profile | {title} |
| `/(approver)/hod/pulse` | Pulse | {title} |
| `/(approver)/hod/records` | Hod Records Hub | {title} |
| `/(approver)/hod/reports` | Reports | Scope &amp; Privacy |
| `/(approver)/hod/representatives` | Hod Representatives | {title} |
| `/(approver)/hod/schedule` | Hod Schedule | {title}; Weekly Timetable — {activeClass}; Period Details & Reviews — {activeClass}; {selected.subject} |
| `/(approver)/hod/students/[id]` | Hod Student Detail | {title}; {s.name}; {icon} {title} |
| `/(approver)/hod/students` | Student Directory | {title} |

## hostel

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel/bridge-and-telemetry` | Hostel Bridge | {title} |
| `/(approver)/hostel/mess-and-config` | Hostel Mess Config | {title} |
| `/(approver)/hostel` | Hostel Gate | {title} |
| `/(approver)/hostel/permissions` | Hostel Permissions | Live Gate Occupancy |

## hostel-manager

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel-manager/allocation` | Hostel Manager Allocation | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(approver)/hostel-manager/complaints/[id]` | Page | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(approver)/hostel-manager/complaints` | Page | {title} |
| `/(approver)/hostel-manager/hierarchy` | Hostel Manager Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/hostel-manager/home` | Hostel Manager | Role home — dashboard with onboarding and live panels for this role. |
| `/(approver)/hostel-manager/housekeeping-tasks` | Housekeeping Tasks | {title} |
| `/(approver)/hostel-manager/maintenance` | Hostel Manager Maintenance | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(approver)/hostel-manager` | Hostel Manager Tickets | {title} |
| `/(approver)/hostel-manager/profile` | Hostel Manager Profile | Account & Support Utilities |
| `/(approver)/hostel-manager/residents` | Hostel Manager Residents | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(approver)/hostel-manager/resource-management` | Hostel Manager Resource Management | {title} |
| `/(approver)/hostel-manager/rooms` | Hostel Manager Rooms | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |

## lock

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/lock` | Account locked | {title} |

## login

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/login/[role]` | Login | Role-scoped login entry (Gate Monitor). |
| `/login/operator` | Operator Login | Redirects to `/login?role=operator` |
| `/login` | Cinematic Login | JNTUH UCEJ Gate Monitor |

## mentor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mentor/spatial-map` | Mentor Spatial Map | Role-scoped spatial map (area: department) — people/places map for this role. |

## mess

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(mess)/mess/consumption-reports` | Mess Consumption Reports | {title} |
| `/(mess)/mess/daily-meal-counts` | Mess Daily Meal Counts | {title} |
| `/(mess)/mess/inventory-stock` | Mess Inventory Stock | {title} |
| `/(mess)/mess/live` | {data.session.meal_type} • {data.session.meal_date} | Special Items; Live Anomalies |
| `/(mess)/mess/meal-attendance` | Mess Meal Attendance | {title} |
| `/(mess)/mess/menu-management` | Mess Menu | {title} |
| `/(mess)/mess/mess-issues` | Overview | {title} |
| `/(mess)/mess/operational-requests` | Request raised | {title} |
| `/(mess)/mess` | Mess | {title} |
| `/(mess)/mess/polls` | Mess Interest Polls | {title}; {data.proposed_item} |
| `/(mess)/mess/profile` | Mess Profile | Account & Support Utilities |
| `/(mess)/mess/reviews` | Mess Reviews | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(mess)/mess/scan-v2` | Mess Scan (alias) | Thin alias to /mess/scan — older links/bookmarks keep working. |
| `/(mess)/mess/scan` | Attendance station closed | {title} |
| `/(mess)/mess/special-events` | Mess Special Events | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(mess)/mess/special` | Special Item Schedules | {title} |
| `/(mess)/mess/token-claims` | Mess Token Claims | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(mess)/mess/token-usage/[block]` | {BLOCK_LABELS[block]} | {title} |
| `/(mess)/mess/verify-token` | Verify Token | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/mess/default` | Defaults saved | Default Meal |

## mess-incharge

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mess-incharge/spatial-map` | Mess Incharge Spatial Map | Role-scoped spatial map (area: hostel) — people/places map for this role. |

## movements

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/movements/[id]` | {movement.personName ?? "Unknown person"}{" "} {inbound ? "entered" : "exited"} {movement.gateName ?? "campus"} | one gate movement / scan in full. Gate detail pages, the student profile's movement list, and the warden consoles all render movement rows read-only. This is the "specific event" surface a row drills into: who moved, which |

## oie

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/oie/access-exceptions` | Overview | {title} |
| `/(approver)/oie/bridge` | Oie Bridge | {title} |
| `/(approver)/oie/candidate-attendance` | Overview | {title} |
| `/(approver)/oie/decision-history` | Decision History | {title} |
| `/(approver)/oie/exam-branch-coordination` | Exam Branch Coordination | {title} |
| `/(approver)/oie/exam-ops` | Oie Exam Ops | {title} |
| `/(approver)/oie/examination-day-access` | Examination Day Access | {title} |
| `/(approver)/oie/examination-reports` | Examination reports (30-day) | {title} |
| `/(approver)/oie/hierarchy` | Oie Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/oie/marks-publish` | Marks Publish | {title} |
| `/(approver)/oie` | Officer In-Charge of Examinations (OIE) | {title} |
| `/(approver)/oie/profile` | Oie Profile | Account & Support Utilities |
| `/(approver)/oie/queue/escalated` | Page | {title}; {s.icon} {s.title} |
| `/(approver)/oie/queue/history` | Page | {title}; {s.icon} {s.title} |
| `/(approver)/oie/queue` | Page | Redirects to `/oie/queue/pending` |
| `/(approver)/oie/queue/pending` | Page | {title}; {s.icon} {s.title} |
| `/(approver)/oie/records` | Overview | {title} |
| `/(approver)/oie/regulations` | Oie Regulations | {title} |

## operator

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/operator/advanced` | Operator Advanced Desk | Header & Shift Status |
| `/(operator)/operator/announcements` | Operator Announcements | Announcements |
| `/(operator)/operator/cctv-emergency` | Cctv Emergency | is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(operator)/operator/claim` | Claim your gate | {title} |
| `/(operator)/operator/exceptions` | Operator Exceptions | {title} |
| `/(operator)/operator/gate-records` | Gate Records | {title} |
| `/(operator)/operator/hierarchy` | Operator Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(operator)/operator/kiosk-pin` | Kiosk PIN | {title} |
| `/(operator)/operator/lookup` | Operator Lookup | {title} |
| `/(operator)/operator/manual-entry` | Manual Entry Recorded | {title} |
| `/(operator)/operator/mode` | Operator Mode | Gate Mode |
| `/(operator)/operator/notifications` | Operator Notifications | Notifications |
| `/(operator)/operator` | Operator | {title} |
| `/(operator)/operator/pass-verification` | Pass Verification | {title} |
| `/(operator)/operator/password` | Operator Password | Change Password |
| `/(operator)/operator/profile` | Operator Profile | My Profile |
| `/(operator)/operator/stats` | Operator Stats | My Stats |
| `/(operator)/operator/transactions` | Operator Transactions | Today&rsquo;s Gate Transactions |

## ops

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(ops)/ops` | Ops | {role} · {role === "MESS_INCHARGE" ? "Boys' Mess" : role === "CARETAKER" ? "Boys' Hostel" : "Estate"} |
| `/(ops)/ops/work-orders` | Ops Work Orders | {role} · {role === "MESS_INCHARGE" ? "Boys' Mess" : role === "CARETAKER" ? "Boys' Hostel" : "Estate"} |

## org-map

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/org-map` | Org Map | {adapter.title}; Spatial Governance Canvas; {selectedNode.name}; Flexible-Class Substitute Picker |

## page.tsx

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(home)` | Home | Orchastrated campus...; From scattered chaos to one system.; Trust, enforced in code.; Step into your hub. |

## permissions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/permissions/[ticket]` | Permission Ticket | {title}; Student Profile; Verification Status; Workflow Decisions |

## person

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(person)/person/[id]` | Standalone Student Detail | {s.name}; {icon} {title} |
| `/(person)/person` | Person Dashboard | Gate Pass Requests; Personal Entrance History; Account Profile; Digital Campus ID Card |

## positions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/positions/[positionId]` | Position | {position.display_title}; {vacant ? "No current occupant" : "Current occupant"}; Relationships; Outgoing |

## principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/principal/approvals/delegated` | Page | {title} |
| `/(approver)/principal/approvals/escalated` | Page | {title} |
| `/(approver)/principal/approvals/overdue` | Page | {title} |
| `/(approver)/principal/approvals` | Principal Approvals | {title}; Pending Decisions ({items.length}) |
| `/(approver)/principal/approvals/pending` | Principal Pending | Redirects to `/principal/approvals` |
| `/(approver)/principal/attention` | What needs your attention | {i.title} |
| `/(approver)/principal/cases` | Overview | {CASE_TYPE_LABEL[c.type] ?? c.type} · {c.ref} |
| `/(approver)/principal/circulars` | Principal Circular Approvals & Compliance | {title}; 1. Scan / Paste Circular Text (OCR & Target Classification); 2. Review Extracted Values & Classified Audience (~{preview.targets.estimated_headcount} recipients,{" "} {Math.round(preview.targets.confidence * 100)}% confidence); 3. Approval Queue & Noted Compliance ({circulars.length}) |
| `/(approver)/principal/contents` | Principal Contents | {title} |
| `/(approver)/principal/decisions` | Provenance | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {/* Desktop: visually-hidden h1 for a11y + document context. */} {title} |
| `/(approver)/principal/emergency` | Overview | {c.state} |
| `/(approver)/principal/escalations` | Why it was generated | {e.reason} |
| `/(approver)/principal/examinations` | Page | {title} |
| `/(approver)/principal/governance/analytics` | Principal Governance Analytics | Governance analytics for the principal command center. |
| `/(approver)/principal/governance/audit` | Provenance | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {/* Desktop: visually-hidden h1 for a11y + document context. */} {title} |
| `/(approver)/principal/governance/delegations` | Page | {title} |
| `/(approver)/principal/governance` | Page | Redirects to `/principal/governance/audit` |
| `/(approver)/principal/governance/regulations` | Principal Regulations | Concurrent Regulations; Publish / Rollback (Step-Up + Co-Approver) |
| `/(approver)/principal/governance/reports` | Page | Scope &amp; Privacy |
| `/(approver)/principal/hierarchy` | Principal Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/principal/home` | Executive Operations & Adherence | {title} |
| `/(approver)/principal/operations/gates/[id]` | Principal Gate Detail | Verification &amp; Perimeter Setup; Active Operator on Post; Recent Scans ({gate.recentScans.length}) |
| `/(approver)/principal/operations/gates` | Page | {title} |
| `/(approver)/principal/operations/hostel` | Page | {title} |
| `/(approver)/principal/operations/incidents` | Page | {title} |
| `/(approver)/principal/operations` | Page | Redirects to `/principal/operations/gates` |
| `/(approver)/principal/os/oversight` | Principal Oversight | {title} |
| `/(approver)/principal/os` | Principal Command | {title} |
| `/(approver)/principal/os/policies` | Principal Policies | {title} |
| `/(approver)/principal` | Overview | {title} |
| `/(approver)/principal/passes` | Generate Pass | Recently generated · click any row to inspect |
| `/(approver)/principal/people/assignment-tree` | Hierarchy &amp; Student Assignment Tree | {title} |
| `/(approver)/principal/people/attendance` | Page | {title} |
| `/(approver)/principal/people/departments/[code]` | Principal Department Detail | Department Exceptions ({deptFlagged.length + deptLate.length}); Leadership &amp; Scope; Department Permission Requests ({deptPerms.length}) |
| `/(approver)/principal/people/departments` | Page | {title} |
| `/(approver)/principal/people` | Page | {title} |
| `/(approver)/principal/people/presence` | Principal Presence | {title} |
| `/(approver)/principal/profile` | Principal Profile | Account & Support Utilities |
| `/(approver)/principal/role-overview` | Principal Role Overview | {title} |
| `/(approver)/principal/staff` | Page | leadership-tier staff roster (5-category drill-down). The view reads its category taxonomy from /api/config/catalog (zero hardcoding in JSX) and its roster from /api/staff/roster. Clicking a row opens the "earth"-level En |
| `/(approver)/principal/students/[id]` | Principal Student Detail | {title}; {s.name}; {icon} {title} |
| `/(approver)/principal/students` | Principal Students | {title} |

## profile

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/profile/[userId]` | Profile | {person.name}; Professional identity; Positions held; Organizational relationships |
| `/profile` | Profile | Redirects to `/profile/personal` |
| `/profile/personal` | Profile Personal | Personal details |

## record

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/record/[type]/[id]` | Person | {title} |

## reset-password

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/reset-password` | Password updated | {title} |

## security

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security/[category]` | {details.title} | Container Parameters ({details.metrics.length}) |
| `/security` | Security Hub | {p.label} |

## security-lead

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security-lead/spatial-map` | Security Lead Spatial Map | Role-scoped spatial map (area: security) — people/places map for this role. |

## settings

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/settings/notifications` | Notification Settings | Notification Channels; Alert Categories; Quiet Hours |
| `/settings` | Settings | Page title — global DynamicHeader renders the app header |
| `/settings/password` | Change Password | Change password |

## staff

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/staff/assigned-tasks` | Assigned Tasks | {title} |
| `/(approver)/staff/circulars` | Staff Circulars & Operational Duties | Circulars Requiring Staff Action ({actionItems.length}); Personal Notices ({personalItems.length}) |
| `/(approver)/staff/duties` | Duties | {title} |
| `/(approver)/staff/history` | Staff History | {title} |
| `/(approver)/staff/leaves` | Staff Leaves | {title} |
| `/(approver)/staff/my-day` | My Day | {title} |
| `/(approver)/staff/my-profile` | Staff Profile | {title} |
| `/(approver)/staff/notifications` | Notifications | {title} |
| `/(approver)/staff` | Staff | {title} |
| `/(approver)/staff/profile` | Staff Profile | Account & Support Utilities |
| `/(approver)/staff/request-status` | Request Status | {title} |
| `/(approver)/staff/requests` | Staff Requests | {title} |

## student

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(student)/student/academics` | Academics Student | Academic workspace |
| `/(student)/student/achievements` | Achievements & Goals | {title} |
| `/(student)/student/activity` | My Activity | {title} |
| `/(student)/student/anti-ragging` | Case filed successfully | Your case progress{" "} ({cases.length} {cases.length === 1 ? "case" : "cases"}); {title} |
| `/(student)/student/assignments` | My Assignments | Assigned work |
| `/(student)/student/attendance-calendar` | Attendance Calendar | {title} |
| `/(student)/student/attendance/dispute` | File attendance dispute | {title} |
| `/(student)/student/attendance/live` | Live attendance | Open sessions; Class results |
| `/(student)/student/attendance` | Attendance | {title} |
| `/(student)/student/bridge` | Student Bridge | {title}; Authority Bridge |
| `/(student)/student/calendar` | My Calendar | {title} |
| `/(student)/student/campus` | Campus | {title}; Campus Hub; {item.title} |
| `/(student)/student/class-dashboard` | {heading} | {title} |
| `/(student)/student/class-requests` | Class requests | Raise a request; My requests |
| `/(student)/student/complaints/[id]` | Page | {title}; {c.title}; Description; Hierarchy Target &amp; Presence |
| `/(student)/student/complaints/new` | New Complaint | {title} |
| `/(student)/student/complaints` | Page | {title} |
| `/(student)/student/coordinator` | Class Coordinator Portal | Relay inbox; Collect a concern; Class open requests |
| `/(student)/student/dashboard` | {user?.name ?? "Student"} | Campus pulse; Today at a glance |
| `/(student)/student/exams` | Exams | {title} |
| `/(student)/student/faculty/[id]` | {data.name} | {title} |
| `/(student)/student/fees` | Fees | {title} |
| `/(student)/student/gate-pass` | Gate Pass | Redirects to `/student/passes` |
| `/(student)/student/history` | Gate Scan History | {title} |
| `/(student)/student/hostel-mess` | Student Hostel Mess | {title}; Hostel &amp; Mess; Monthly Mess Ledger |
| `/(student)/student/hub` | Student Hub | Error Loading Data; {emptyTitle}; {item.title}; Details |
| `/(student)/student/id` | Digital Campus ID | {title}; {student.name}; Rotating Meal Token QR |
| `/(student)/student/knowledge` | Knowledge &amp; Feedback | {title}; Knowledge Centre |
| `/(student)/student/leave-requests` | Leave Requests | Redirects to `/student/permissions/new` |
| `/(student)/student/library` | Library | {title} |
| `/(student)/student/marks` | Marks | {title} |
| `/(student)/student/materials` | Student Materials | {m.title} |
| `/(student)/student/mess-bill` | Mess Bill & Meal Opt-Outs | What&apos;s on this bill; Opt out of a upcoming meal |
| `/(student)/student/mess/hierarchy` | Mess role hierarchy | {title} |
| `/(student)/student/mess` | Mess &amp; Dining | My meal history |
| `/(student)/student/mess/qr` | My Rotating Mess Token | Open Dish Interest Polls |
| `/(student)/student/mess/reviews` | Student Mess Reviews | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(student)/student/mess/special` | Mess — menu, specials &amp; tokens | src/app/(student)/student/mess/special/page.tsx |
| `/(student)/student/mess/token/[eventId]` | My Token | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(student)/student/mess/token` | Mess Meal Token | {title} |
| `/(student)/student/my-events` | My Events | {title} |
| `/(student)/student/notifications/alerts` | Alerts | {title} |
| `/(student)/student/notifications/announcements` | Announcements | {title} |
| `/(student)/student/notifications` | Notifications | {n.title} |
| `/(student)/student` | StudentEntry | Redirects to `/student/dashboard` |
| `/(student)/student/pass-application` | Pass Application | Redirects to `/student/permissions/new` |
| `/(student)/student/passes/[ticket]` | Pass Lifecycle | {title} |
| `/(student)/student/passes` | My Gate Passes | {title}; My Passes; New pass; Proof Upload Composer |
| `/(student)/student/permissions/new` | New Permission &amp; Leave Request | (student)/student/permissions/new/page.tsx — v2: uses PassCreateFormV2. The old PermissionRequestForm is retired; the new form is persona-scoped and config-driven (PassTypeConfig). |
| `/(student)/student/permissions` | My Permission &amp; Leave Requests | Build an EntityInspection model for a permission ticket (student view). Sections: overview → stage history → actions (only the student's own actions). |
| `/(student)/student/profile-security` | Student Profile Security | {title}; {user.name \\|\\| "Campus User"}; Profile Loading |
| `/(student)/student/profile-security/pass-qr` | Pass Qr | {ticket.reason \\|\\| "Pass QR"} |
| `/(student)/student/profile-security/sessions` | Active sessions | {title} |
| `/(student)/student/profile` | Your Student Profile &amp; Settings | {title}; {user.name \\|\\| "Campus User"}; Profile Loading; Occasional Role Settings |
| `/(student)/student/profile/privacy` | Privacy &amp; Consent | {title} |
| `/(student)/student/qr` | Student Qr | Redirects to `/student/id?tab=mess` |
| `/(student)/student/recap` | {r.userName} | {title} |
| `/(student)/student/register` | Course Registration | the student's pre-made course registration workbench. The student picks from pre-made subjects inside their open allocation window; core-mandatory subjects are locked; credit bounds are enforced; submission auto-maps and |
| `/(student)/student/request-tracking` | Request Tracking | Redirects to `/student/permissions` |
| `/(student)/student/scholarships` | Scholarships | {title} |
| `/(student)/student/services` | Student Services | {title}; Map &amp; Services |
| `/(student)/student/session-distribution` | Session distribution | {title} |
| `/(student)/student/session-overview` | Session overview | {title} |
| `/(student)/student/sos` | Campus Emergency SOS | {title} |
| `/(student)/student/subject/[code]` | {data.name} | {title} |
| `/(student)/student/timetable` | Student Timetable | {title} |
| `/(student)/student/today-class` | Today&apos;s classes | {title} |
| `/student/attendance/confirm` | Legacy Student Confirm | Redirects to `/student/attendance/live` |

## super-admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/super-admin/spatial-map` | Super Admin Spatial Map | Role-scoped spatial map (area: institutional) — people/places map for this role. |

## supervisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(supervisor)/supervisor/gates/activity` | Gate Activity | {title} |
| `/(supervisor)/supervisor/gates/live` | Gate Live | {title} |
| `/(supervisor)/supervisor/gates/monitoring` | Gate Monitoring | {title} |
| `/(supervisor)/supervisor/gates` | Gates Index | Redirects to `/supervisor/gates/live` |
| `/(supervisor)/supervisor/gates/wall` | Gate Wall | {title} |
| `/(supervisor)/supervisor/hierarchy` | Supervisor Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(supervisor)/supervisor/home` | Supervisor Today | {title}; Shift Handover |
| `/(supervisor)/supervisor` | Approvals | {title} |
| `/(supervisor)/supervisor/profile` | Profile | {title} |
| `/(supervisor)/supervisor/reports` | Reports | Drill-down navigation |
| `/(supervisor)/supervisor/response/escalations` | Escalations | {title} |
| `/(supervisor)/supervisor/response/exceptions` | Exceptions | {title} |
| `/(supervisor)/supervisor/response/incidents` | Incidents | {title} |
| `/(supervisor)/supervisor/response` | Response Index | Redirects to `/supervisor/response/escalations` |
| `/(supervisor)/supervisor/security` | Campus Security & Shift Operations | {title} |
| `/(supervisor)/supervisor/security/presence` | Security Presence History | {title} |
| `/(supervisor)/supervisor/shift/handover` | Shift Handover | {title} |
| `/(supervisor)/supervisor/shift/history` | Shift History | {title} |
| `/(supervisor)/supervisor/shift/live` | Shift Live | {title} |
| `/(supervisor)/supervisor/shift` | Shift Index | Redirects to `/supervisor/shift/live` |
| `/(supervisor)/supervisor/team/curfew` | Team Curfew | {title} |
| `/(supervisor)/supervisor/team` | Team Index | Redirects to `/supervisor/team/workers` |
| `/(supervisor)/supervisor/team/posts` | Guard Posts | {title} |
| `/(supervisor)/supervisor/team/shifts` | Team Shifts | {title} |
| `/(supervisor)/supervisor/team/workers` | Workers | {title} |
| `/supervisor/spatial-map` | Security Supervisor Spatial Map | Role-scoped spatial map (area: security) — people/places map for this role. |

## support

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/support` | Sent | {title} |

## sysadmin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(sysadmin)/sysadmin/academic-status` | Academic Status Manager | Pending Two-Person Approvals ({pendingFlags.length}); {editing.name} ({editing.roll}) |
| `/(sysadmin)/sysadmin/access-keys` | Code generated | Generate code for a student; Recently issued codes |
| `/(sysadmin)/sysadmin/access` | Access Hub | {title} |
| `/(sysadmin)/sysadmin/achievements` | Sysadmin Achievements | {title} |
| `/(sysadmin)/sysadmin/actions` | Operator Actions | is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/adapters-and-runtime` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/admin-center` | System Administration Center | {title}; Open Alerts ({alerts.length}); Backup Policies; Recent Backup Executions ({executions.length}) |
| `/(sysadmin)/sysadmin/agent-command-center` | Agent Command Center | is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/ai` | Sysadmin AI | {SECTIONS.find((s) => s.id === activeSection)?.label}; Control Plane; Agent / Kernel Throughput; LLM Circuit |
| `/(sysadmin)/sysadmin/alerts` | Redirect | Redirects to `/sysadmin?view=alerts` |
| `/(sysadmin)/sysadmin/alerts/rules` | Alert Rules | Sysadmin creates, enables/disables, and reviews threshold alert rules (metric, threshold, breach duration, severity, OpsGenie/PagerDuty/webhook/email channel) and their trigger-event history via /api/admin/alerts/rules. |
| `/(sysadmin)/sysadmin/alumni/auto` | Redirect | Redirects to `/sysadmin?view=alumni` |
| `/(sysadmin)/sysadmin/alumni/deprovisioned` | Redirect | Redirects to `/sysadmin?view=alumni` |
| `/(sysadmin)/sysadmin/alumni/graduated` | Redirect | Redirects to `/sysadmin?view=alumni` |
| `/(sysadmin)/sysadmin/alumni` | Alumni | Redirects to `/sysadmin?view=alumni` |
| `/(sysadmin)/sysadmin/analytics` | Sys Admin Analytics | Gate traffic; On campus over time; Department breakdown; Role distribution |
| `/(sysadmin)/sysadmin/announcements` | Sys Admin Announcements | {title} |
| `/(sysadmin)/sysadmin/app-map` | App Map | {roleLabel(role)}{" "} ({pages.length}) |
| `/(sysadmin)/sysadmin/application-health` | Application Health | {title} |
| `/(sysadmin)/sysadmin/approvals` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/attendance` | Overview | {title}; {s.icon} {s.title} |
| `/(sysadmin)/sysadmin/audit` | Redirect | Redirects to `/sysadmin?view=audit` |
| `/(sysadmin)/sysadmin/autonomous` | Autonomous Monitoring | {title} |
| `/(sysadmin)/sysadmin/autopilot` | Redirect | Redirects to `/sysadmin?view=autopilot` |
| `/(sysadmin)/sysadmin/backup-maintenance` | Backup &amp; Maintenance Center | Storage Devices; Backup History ({manifests.length}); Restic Snapshots ({snapshots.length}); USB Hardware Discovery |
| `/(sysadmin)/sysadmin/backup` | Sysadmin Backup | {title} |
| `/(sysadmin)/sysadmin/bot` | Telegram Bot Assistant @cej_server_bot | Sysadmin manages the Telegram outpass bot (@cej_server_bot): syncs student emails, generates batch deep links, searches students by link/verification status, generates/confirms 6-digit Telegram verification codes via /api/bot/telegram-sync and /api/bot/telegram-verify. |
| `/(sysadmin)/sysadmin/campus-map` | Campus Map | Checking your session…; Loading your dashboard… |
| `/(sysadmin)/sysadmin/center` | System Administration Center | {title} |
| `/(sysadmin)/sysadmin/classes` | Admin Classes | {title} |
| `/(sysadmin)/sysadmin/coc` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/communities` | Sysadmin Communities | {title} |
| `/(sysadmin)/sysadmin/compliance` | Redirect | Redirects to `/sysadmin?view=compliance` |
| `/(sysadmin)/sysadmin/consent` | Sysadmin Consent | {title} |
| `/(sysadmin)/sysadmin/cron` | Sysadmin Cron | {title} |
| `/(sysadmin)/sysadmin/data` | Data Management Hub | {title}; Database Backup & Restore |
| `/(sysadmin)/sysadmin/database-health` | Database Health | {title} |
| `/(sysadmin)/sysadmin/departments` | Redirect | Redirects to `/sysadmin?view=departments` |
| `/(sysadmin)/sysadmin/deployments` | Redirect | Redirects to `/sysadmin?view=deployments` |
| `/(sysadmin)/sysadmin/devices` | Sysadmin Devices | Sysadmin enables/disables gate-turnstile verification hardware modes — thumbprint biometrics, facial recognition, barcode, and QR scanners — via /api/admin/device-settings. |
| `/(sysadmin)/sysadmin/docker-services` | Docker Services | {title} |
| `/(sysadmin)/sysadmin/events` | Sysadmin Events | {title} |
| `/(sysadmin)/sysadmin/exam-day` | Sysadmin Exam Day | {title} |
| `/(sysadmin)/sysadmin/exit-reasons` | Exit Reasons | {title} |
| `/(sysadmin)/sysadmin/faculty-assignments` | Admin Faculty Assignments | {title} |
| `/(sysadmin)/sysadmin/feature-flags` | Redirect | Redirects to `/sysadmin?view=feature-flags` |
| `/(sysadmin)/sysadmin/gate-schedule` | Sysadmin Gate Schedule | {title}; {selectedDateLabel} |
| `/(sysadmin)/sysadmin/gates` | Updated | {editing ? : } {editing ? "Edit Gate" : "New Gate"}; Assign Operator → {assigningGate.name} |
| `/(sysadmin)/sysadmin/governance` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/health/[tab]` | Health Tab | Server component: validates the [tab] param and renders the client content. Invalid tab → 404. |
| `/(sysadmin)/sysadmin/health` | SysAdminHealthIndex | Redirects to `/sysadmin/application-health` |
| `/(sysadmin)/sysadmin/hostel-tickets` | Hostel Tickets | {title}; {s.icon} {s.title} |
| `/(sysadmin)/sysadmin/infrastructure` | Infrastructure | Job &amp; Agent Log |
| `/(sysadmin)/sysadmin/integrations` | Redirect | Redirects to `/sysadmin?view=integrations` |
| `/(sysadmin)/sysadmin/jobs` | Redirect | Redirects to `/sysadmin?view=jobs` |
| `/(sysadmin)/sysadmin/kernel-health` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/maintenance` | Redirect | Redirects to `/sysadmin?view=maintenance` |
| `/(sysadmin)/sysadmin/manage` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/mess/analytics` | Sysadmin Mess Analytics | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/mess/days` | Sysadmin Mess Days | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/mess/items` | Sysadmin Mess Items | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/mess` | Sysadmin Mess | Redirects to `/sysadmin/mess/items` |
| `/(sysadmin)/sysadmin/mess/today` | Sysadmin Mess Today | {title}; is always emitted (visually hidden on md+) so every page has a * single accessible heading for screen readers and deep-link clarity. */ export function PageHeader({ title, subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride, showMobileTitle = true, }: PageHeaderProps) { useEffect(() => { if (title && typeof document !== "undefined") { document.title = `${title} \\| Gate Monitor`; } }, [title]); // Keep unused-destructure lint clean without a no-op render. void [subtitle, onRefresh, refreshing, actions, breadcrumb, pathOverride]; if (!title) return null; return ( {title} |
| `/(sysadmin)/sysadmin/modules` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/monitoring/containers` | Monitoring Containers | Container; State; CPU % |
| `/(sysadmin)/sysadmin/monitoring/database` | Monitoring Database | {title} |
| `/(sysadmin)/sysadmin/monitoring/grafana` | Monitoring Grafana | Checking Grafana availability…; Grafana Dashboards; Grafana unavailable |
| `/(sysadmin)/sysadmin/monitoring/logs` | Monitoring Logs | Observability Stack & Live Container Logs |
| `/(sysadmin)/sysadmin/monitoring/metrics` | Monitoring Metrics | Sysadmin views Prometheus metrics — API throughput, latency, and scrape-target health (DualThroughputCurve) served by the /api/admin/monitoring named-query proxy. |
| `/(sysadmin)/sysadmin/monitoring` | Monitoring Hub | the central infrastructure observability hub. Read-only: host system health + observability stack + API throughput. SysAdmin RBAC via AuthGuard. No destructive actions. |
| `/(sysadmin)/sysadmin/navigation` | Navigation Editor | {title} |
| `/(sysadmin)/sysadmin/notifications` | Redirect | Redirects to `/sysadmin?view=notifications` |
| `/(sysadmin)/sysadmin` | Sysadmin Command Center | {selectedIncident.title}; Production Server Clusters & Bare-Metal Topology; Incident Response Queue; Automated Fleet Compliance Controls |
| `/(sysadmin)/sysadmin/parents` | Error | Enrollment Code — {userName}; Register Parent / Guardian |
| `/(sysadmin)/sysadmin/people` | Redirect | Redirects to `/sysadmin?view=people` |
| `/(sysadmin)/sysadmin/policy-console` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/policy` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/profile` | Telemetry Notice | {profile?.name \\|\\| authUser?.name \\|\\| "System Administrator"} |
| `/(sysadmin)/sysadmin/promotions` | Redirect | Redirects to `/sysadmin?view=promotions` |
| `/(sysadmin)/sysadmin/reasons` | Sysadmin Reasons | Sysadmin adds, edits, deletes workflow-specific custom permission reasons (label + code) for hostel outpass, exam & certificate, department memo, and staff leave, filtered by workflow tab/search via /api/config/custom-reasons. |
| `/(sysadmin)/sysadmin/redis-worker` | Redis Worker | {title} |
| `/(sysadmin)/sysadmin/reports` | Sys Admin Reports | Generate report; Recent reports |
| `/(sysadmin)/sysadmin/retention-policies` | Sysadmin Retention Policies | {title} |
| `/(sysadmin)/sysadmin/roles` | Role Hierarchy | {title}; System Governance Control Modules; Live System Audit Telemetry Stream |
| `/(sysadmin)/sysadmin/runbooks` | Redirect | Redirects to `/sysadmin?view=runbooks` |
| `/(sysadmin)/sysadmin/runtime` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/safety` | Redirect | Redirects to `/sysadmin?view=safety` |
| `/(sysadmin)/sysadmin/scheduled-jobs` | Redirect | Redirects to `/sysadmin?view=scheduled-jobs` |
| `/(sysadmin)/sysadmin/scheduling` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/security-and-topology` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/security` | Sysadmin Security | Enterprise Infrastructure Controls & Compliance; {control.name} |
| `/(sysadmin)/sysadmin/security/posture` | Security Posture | Batch {batch} |
| `/(sysadmin)/sysadmin/sessions` | Redirect | Redirects to `/sysadmin?view=sessions` |
| `/(sysadmin)/sysadmin/settings` | Sysadmin Alias | Redirects to `/sysadmin` |
| `/(sysadmin)/sysadmin/sms/templates` | Sysadmin Sms Templates | {title} |
| `/(sysadmin)/sysadmin/staff` | Redirect | Redirects to `/sysadmin?view=staff` |
| `/(sysadmin)/sysadmin/students/[id]` | {person?.fullName ?? person?.name ?? "Student"} | {title} |
| `/(sysadmin)/sysadmin/students` | Linked | Recently Added; Add New Student; Edit Student — {editingStudent.roll \\|\\| editingStudent.uniqueId}; Link Guardian — {linkStudent.roll \\|\\| linkStudent.uniqueId \\|\\| linkStudent.name} |
| `/(sysadmin)/sysadmin/subjects` | Admin Subjects | {title} |
| `/(sysadmin)/sysadmin/support` | Sys Admin Support | {title} |
| `/(sysadmin)/sysadmin/system` | System Hub | {title} |
| `/(sysadmin)/sysadmin/webhooks` | Redirect | Redirects to `/sysadmin?view=webhooks` |
| `/sysadmin/roles-hierarchy` | Roles Hierarchy Standalone | {title}; Enterprise Role Command Center; {currentHierarchy.title}; {node.label} |

## vice-principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/vice-principal/academics/departments` | Page | {title} |
| `/(approver)/vice-principal/academics/exceptions` | Page | {title} |
| `/(approver)/vice-principal/academics` | Page | Redirects to `/vice-principal/academics/departments` |
| `/(approver)/vice-principal/analytics` | Vp Analytics | {title}; Campus Analytics &amp; People Telemetry |
| `/(approver)/vice-principal/approvals/all` | Page | {title} |
| `/(approver)/vice-principal/approvals/escalated` | Page | {title} |
| `/(approver)/vice-principal/approvals` | Page | Redirects to `/vice-principal/approvals/pending` |
| `/(approver)/vice-principal/approvals/pending` | Vp Pending | Redirects to `/vice-principal/pending-approvals` |
| `/(approver)/vice-principal/attendance-exceptions` | Vp Attendance Exceptions | {title} |
| `/(approver)/vice-principal/decision-history` | Vp Decision History | {title} |
| `/(approver)/vice-principal/delegated-responsibilities` | Examination coordination | {title} |
| `/(approver)/vice-principal/department-performance` | Vp Department Performance | {title} |
| `/(approver)/vice-principal/escalated-requests` | Vp Escalated | {title} |
| `/(approver)/vice-principal/examination-coordination` | Vp Examination | {title} |
| `/(approver)/vice-principal/examinations` | Vp Examinations | Redirects to `/vice-principal/examination-coordination` |
| `/(approver)/vice-principal/hierarchy` | Vice Principal Hierarchy | Scoped hierarchy view drilled into this role's org branch. |
| `/(approver)/vice-principal/history/30-days` | Page | {title} |
| `/(approver)/vice-principal/history/7-days` | Page | {title} |
| `/(approver)/vice-principal/history/90-days` | Page | {title} |
| `/(approver)/vice-principal/history` | Page | Redirects to `/vice-principal/history/30-days` |
| `/(approver)/vice-principal/home` | Overview | Role home — dashboard with onboarding and live panels for this role. |
| `/(approver)/vice-principal/hostel-security-summaries` | Hostel security rollup | {title} |
| `/(approver)/vice-principal` | Page | {title} |
| `/(approver)/vice-principal/pending-approvals` | Vp Pending Approvals | {title}; Pending Decisions ({items.length}) |
| `/(approver)/vice-principal/profile` | Vice Principal Profile | {profile.name} |
| `/(approver)/vice-principal/students/[id]` | Vice Principal Student Detail | {title}; {s.name}; {icon} {title} |
| `/(approver)/vice-principal/students` | Vice Principal Students | {title} |

## visitor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/visitor/approval-status` | Visitor | Redirects to `/visitor` |
| `/visitor/checkin-out` | Visitor | Redirects to `/visitor/visit` |
| `/visitor/history` | History | {title} |
| `/visitor/host-info` | Visitor | Redirects to `/visitor/visit` |
| `/visitor` | Visitor Portal | {title} |
| `/visitor/profile` | Visitor Profile | Account & Support Utilities |
| `/visitor/registration` | Registration | {title} |
| `/visitor/request` | Visit Request | {title} |
| `/visitor/visit-details` | Visitor | Redirects to `/visitor/visit` |
| `/visitor/visit` | Your visit | {title} |

## warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/warden` | Warden Redirect | Warden role folded into principal — redirects to /principal. |

## worker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/worker/history` | Worker History | Loading page...; Column 1; Column 2 |
| `/(operator)/worker` | Worker | Role home — dashboard with onboarding and live panels for this role. |
| `/(operator)/worker/profile` | Worker Profile | Occasional Role Settings |
| `/(operator)/worker/shifts` | My Shift | {title} |
| `/(operator)/worker/work-orders` | My Work Orders | {title} |