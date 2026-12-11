# Page Context by Role

Every screen in Gate Monitor (`src/app/**/page.tsx`, 625 pages). For each page: what it is (title, from the page's `<h1>`/metadata) and what's on it / when you use it (the page's `<h2>` sections, or the component it delegates to). Pages are grouped by role/route segment.

> Source of truth: the page files themselves. Who can reach a page is decided by route-level RBAC (`AuthGuard allowedRoles`) + capabilities (`hasCapability`); see `RBAC.md` and `docs/feature-context-by-role.md`. Regenerate after adding pages with the same extraction.

## about

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/about` | About {COLLEGE.officialName} | Accreditation; Programmes; Campus; What the portal does |

## admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(admin)/admin/academic-automation` | AcademicAutomationPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/academic` | Academic Catalogs & Schedule Exceptions | Academic Years ({years.length}); Branches ({branches.length}); Schedule Exceptions ({exceptions.length}); Institutional Deadlines ({deadlines.length}) |
| `/(admin)/admin/alerts` | Alert Center | Delegates to components: admin/shared/ConfirmDialog, admin/shared/analytics/AnalyticsChartCard |
| `/(admin)/admin/alumni` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/analytics/advanced` | AdvancedAnalyticsPage | Delegates to components: admin/AdvancedAnalytics |
| `/(admin)/admin/analytics/occupancy` | OccupancyPage | Delegates to components: admin/OccupancyAnalytics |
| `/(admin)/admin/analytics` | AdminAnalyticsPage | Delegates to components: admin/shared/ChartRenderer, admin/shared/ChartTypeSwitcher, admin/shared/PageHeader |
| `/(admin)/admin/analytics/predictive` | PredictiveAnalyticsPage | Delegates to components: admin/PredictiveAnalytics |
| `/(admin)/admin/analytics/sustainability` | SustainabilityPage | Delegates to components: admin/SustainabilityAnalytics |
| `/(admin)/admin/analytics/traffic` | TrafficPage | Delegates to components: admin/TrafficAnalytics |
| `/(admin)/admin/analytics/users` | UserAnalyticsPage | Delegates to components: admin/UserAnalytics |
| `/(admin)/admin/announcements` | AnnouncementsPage | Delegates to components: admin/AnnouncementsManager, admin/shared/PageHeader |
| `/(admin)/admin/anti-ragging-config` | Anti-Ragging Alert Configuration | — |
| `/(admin)/admin/assignment-tree` | Hierarchy &amp; Student Assignment Tree | — |
| `/(admin)/admin/attendance/bulk-import` | Result | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/attendance/hierarchy` | Attendance Hierarchy | — |
| `/(admin)/admin/attendance` | Overview | Attendance |
| `/(admin)/admin/audit-logs` | AdminAuditLogsPage | Delegates to components: admin/AdminAuditLogViewer |
| `/(admin)/admin/cases` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/circulars` | Circular OCR, Classification & Approval | — |
| `/(admin)/admin/classes/[id]` | — | — |
| `/(admin)/admin/classes/[id]/timetable` | AdminClassTimetablePage | — |
| `/(admin)/admin/classes/lifecycle` | ClassLifecyclePage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/classes` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/complaints/categories` | Complaint categories | — |
| `/(admin)/admin/complaints/chains` | Complaint escalation chains | — |
| `/(admin)/admin/dashboard` | AdminDashboardRedirect | — |
| `/(admin)/admin/departments/import` | AdminDepartmentsImportPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/departments` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/events` | AdminEventsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/exceptions` | AdminExceptionsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/faculty-assignments` | AdminFacultyAssignmentsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/faculty/[id]` | AdminFacultyDetailPage | Delegates to components: admin/shared/PageHeader, admin/shared/SectionCard |
| `/(admin)/admin/faculty` | AdminFacultyPage | Delegates to components: admin/CampusStatusBar, admin/FacultyTracking |
| `/(admin)/admin/gate-device-configuration` | AdminGateDeviceConfigurationPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/gates/[id]` | GateDetailPage | Delegates to components: admin/StatCard, admin/shared/ConfirmDialog |
| `/(admin)/admin/gates` | Gates | New Gate |
| `/(admin)/admin/gates/schedule` | GateSchedulePage | Delegates to components: admin/GateSchedule |
| `/(admin)/admin/health` | System Health | Delegates to components: admin/HealthDashboard |
| `/(admin)/admin/holidays` | {MONTHS[month]} {year} | {MONTHS[month]} {year}; Upcoming Holidays |
| `/(admin)/admin/institutional-configuration` | AdminInstitutionalConfigurationPage | Delegates to components: admin/CollegeInfoForm, admin/ExitReasonsManager, admin/PassTypesForm |
| `/(admin)/admin/kb` | AdminKbPage | Delegates to components: admin/shared/PageHeader, admin/shared/SectionCard |
| `/(admin)/admin/lockdown` | AdminLockdownPage | Delegates to components: admin/shared/ConfirmDialog, admin/shared/PageHeader, admin/shared/SectionCard |
| `/(admin)/admin/mess/analytics` | AdminMessAnalyticsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/mess/days` | AdminMessDaysPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/mess/items` | AdminMessItemsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/mess` | AdminMessPage | — |
| `/(admin)/admin/mess/today` | AdminMessTodayPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/notification-settings` | Channel volume | Channel volume; Delivery queue depth |
| `/(admin)/admin/occupancy` | OccupancyPage | Delegates to components: admin/CampusDigitalTwin, admin/OccupancyHeatmap, admin/shared/PageHeader |
| `/(admin)/admin/ops` | Admin Operations, Drills & Compliance | — |
| `/(admin)/admin/overview` | Overview | Live Telemetry &amp; Infographics |
| `/(admin)/admin` | AdminDashboardPage | — |
| `/(admin)/admin/parents` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/passes` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/permission-policies` | Read-only view | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/profile/appearance` | AdminProfileAppearance | — |
| `/(admin)/admin/profile` | AdminProfilePage | — |
| `/(admin)/admin/profile/personal` | AdminProfilePersonal | — |
| `/(admin)/admin/profile/security` | AdminProfileSecurity | — |
| `/(admin)/admin/reports` | Reports | — |
| `/(admin)/admin/roles` | Role hierarchy | Role hierarchy; Membership by role |
| `/(admin)/admin/sessions` | Revoke failed | Delegates to components: admin/shared/ConfirmDialog, admin/shared/PageHeader |
| `/(admin)/admin/settings` | AdminSettingsPage | Delegates to components: admin/CollegeInfoForm, admin/PassTypesForm, admin/shared/PageHeader |
| `/(admin)/admin/sms/compose` | AdminSmsComposePage | Delegates to components: admin/shared/PageHeader, admin/sms/SmsComposer |
| `/(admin)/admin/sms/queue` | AdminSmsQueuePage | Delegates to components: admin/shared/PageHeader, admin/sms/SmsQueue |
| `/(admin)/admin/staff/[id]` | AdminStaffDetailPage | Delegates to components: admin/shared/PageHeader, admin/shared/SectionCard |
| `/(admin)/admin/staff` | Overview | Delegates to components: admin/kit, admin/shared/PageHeader |
| `/(admin)/admin/student-representatives` | Student representatives | Delegates to components: admin/shared/ConfirmDialog |
| `/(admin)/admin/students/[id]` | AdminStudentDetailPage | Delegates to components: admin/shared/PageHeader, admin/shared/SectionCard |
| `/(admin)/admin/students/import` | AdminStudentsImportPage | Delegates to components: admin/CsvValidationPreview, admin/shared/PageHeader |
| `/(admin)/admin/students` | Overview | Delegates to components: admin/kit, admin/shared/PageHeader |
| `/(admin)/admin/subjects` | AdminSubjectsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/support` | AdminSupportPage | Delegates to components: admin/SupportDashboard, admin/shared/PageHeader |
| `/(admin)/admin/sustainability` | SustainabilityPage | Delegates to components: admin/SustainabilityDashboard, admin/shared/PageHeader |
| `/(admin)/admin/users` | Overview | Role changes require sysadmin |
| `/(admin)/admin/visitors` | AdminVisitorsPage | Delegates to components: admin/shared/PageHeader |
| `/(admin)/admin/workers` | AdminWorkersPage | Delegates to components: admin/CampusStatusBar, admin/WorkerShiftTracker, admin/WorkerTypeAndBlockPanel |
| `/(admin)/admin/workflow-configuration` | Read-only view | Delegates to components: admin/shared/PageHeader |
| `/admin/duty-schedule` | Recurring shifts | Recurring shifts; This week's shifts |
| `/admin/hierarchy` | Hierarchy Admin | — |
| `/admin/hostel-structure` | Building created | Buildings |
| `/admin/profile-config` | Profile Configuration | — |
| `/admin/spatial-map` | AdminSpatialMapPage | — |

## alerts

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/alerts/[id]` | {alert.title} | — |

## autopilot

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/autopilot` | AutopilotPage | — |

## bootstrap

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/bootstrap` | Activate Your Account | — |

## campus

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/campus/events/[id]` | {event.title} | — |
| `/campus` | CampusEngagementPage | — |

## caretaker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/caretaker/audit` | CaretakerAuditPage | — |
| `/(approver)/caretaker/complaints/[id]` | Page | — |
| `/(approver)/caretaker/complaints` | CaretakerComplaintsIndex | — |
| `/(approver)/caretaker/duty` | Today | Today; My standing schedule |
| `/(approver)/caretaker/home` | CaretakerPage | — |
| `/(approver)/caretaker/maintenance` | Maintenance &amp; Complaints | — |
| `/(approver)/caretaker/mess` | Block {data.block_id} • {data.session.meal_type} ({data.session.meal_date}) | Not Yet Scanned ({notScanned.length}); Report Mess Issue |
| `/(approver)/caretaker/mess/presence` | Meal presence — update | — |
| `/(approver)/caretaker` | Page | — |
| `/(approver)/caretaker/profile` | CaretakerProfilePage | — |
| `/(approver)/caretaker/roster` | CaretakerRosterPage | — |
| `/(approver)/caretaker/students/[id]` | {resident?.name ?? "Resident"} | Gate Pass History |
| `/(approver)/caretaker/students` | Students — {data.blockId} | — |
| `/(approver)/caretaker/workers` | Workers | — |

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
| `/class-advisor/spatial-map` | ClassAdvisorSpatialMapPage | — |

## class-sessions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/class-sessions/[sessionId]` | {s.className} | Roster · {data.summary.total} students |

## dean

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/dean/spatial-map` | DeanSpatialMapPage | — |

## deputy-warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/deputy-warden/complaints/[id]` | Page | — |
| `/(approver)/deputy-warden/complaints` | Page | — |
| `/(approver)/deputy-warden/curfew-oversight` | Curfew Oversight | — |
| `/(approver)/deputy-warden/curfew` | Page | — |
| `/(approver)/deputy-warden/daily-overview` | Outpass Queue | — |
| `/(approver)/deputy-warden/decision-history` | DeputyWardenDecisionHistoryPage | — |
| `/(approver)/deputy-warden/delegated-approvals` | DeputyWardenDelegatedApprovalsPage | — |
| `/(approver)/deputy-warden/gate-movement` | DeputyWardenGatemovementPage | — |
| `/(approver)/deputy-warden/hierarchy` | DeputyWardenHierarchyPage | — |
| `/(approver)/deputy-warden/home` | DeputyWardenPage | — |
| `/(approver)/deputy-warden/incident-reporting` | DeputyWardenIncidentsPage | — |
| `/(approver)/deputy-warden/leave-requests` | DeputyWardenLeavePage | — |
| `/(approver)/deputy-warden` | DeputyWardenOutpassPage | — |
| `/(approver)/deputy-warden/profile` | DeputyWardenProfilePage | — |
| `/(approver)/deputy-warden/shift-handover` | DeputyWardenHandoverPage | — |

## directory

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/directory` | Directory | — |

## emo

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/emo/complaints/[id]` | Page | — |
| `/(approver)/emo/complaints` | Page | — |
| `/(approver)/emo` | Electrical Maintenance Officer (EMO) | — |
| `/(approver)/emo/profile` | EmoProfilePage | — |

## exam

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/exam/permissions/oie` | ExamPermissionsOie | — |
| `/(approver)/exam/permissions` | ExamPermissionsPage | — |
| `/(approver)/exam/permissions/vice-principal` | ExamPermissionsVp | — |
| `/exam/superintendent/hierarchy` | ExamSuperintendentHierarchyPage | — |
| `/exam/superintendent/home` | ExamSuperintendentPage | — |
| `/exam/superintendent/incidents` | ExamSuperintendentIncidentsPage | — |
| `/exam/superintendent` | Recent Authorisations | — |
| `/exam/superintendent/reports` | ExamSuperintendentReportsPage | — |
| `/exam/superintendent/schedule` | Live | — |

## exam-branch

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-branch/calendar` | ExamBranchCalendarPage | — |
| `/exam-branch/discrepancies` | ExamBranchDiscrepanciesPage | — |
| `/exam-branch/docs` | ExamBranchDocsPage | — |
| `/exam-branch/hierarchy` | ExamBranchHierarchyPage | — |
| `/exam-branch/home` | ExamBranchPage | — |
| `/exam-branch/oie-approval-requests` | Overview | — |
| `/exam-branch/oie-handoff` | OIE Handoff | — |
| `/exam-branch` | ExamBranchPassQueuePage | — |
| `/exam-branch/profile` | ExamBranchProfilePage | — |
| `/exam-branch/records` | Overview | — |
| `/exam-branch/reports` | N/A | — |
| `/exam-branch/spatial-map` | ExamBranchSpatialMapPage | — |
| `/exam-branch/verification` | ExamBranchVerificationPage | — |

## exam-superintendent

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/exam-superintendent/spatial-map` | ExamSuperintendentSpatialMapPage | — |

## faculty

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/faculty/academics` | Academics | — |
| `/faculty/assignments/[assignmentId]` | {a?.title ?? "Assignment"} | — |
| `/faculty/assignments` | Assignments | — |
| `/faculty/attendance/command-center` | AttendanceCommandCenter | Delegates to components: admin/shared/PageHeader |
| `/faculty/attendance/live/[id]` | {session.classLabel} · Period {session.periodNo} {session.subjectCode ? ` · ${session.subjectCode}` : ""} | — |
| `/faculty/attendance/live` | Live attendance | — |
| `/faculty/attendance` | Live attendance session | — |
| `/faculty/attendance/pre-class` | PreClassAttendancePage | Delegates to components: admin/shared/PageHeader |
| `/faculty/attendance/take` | Take attendance | — |
| `/faculty/bridge` | LegacyBridge | — |
| `/faculty/evaluations` | LegacyEvaluations | — |
| `/faculty/internal-exams` | LegacyInternalExams | — |
| `/faculty/marks` | CIE &amp; internal marks | — |
| `/faculty/marks/student/[studentId]` | {name} | — |
| `/faculty/materials` | Study materials | — |
| `/faculty/mentees/[studentId]` | {mentee.name} | — |
| `/faculty/mentees` | LegacyMentees | — |
| `/faculty` | FacultyPage | — |
| `/faculty/periods/[periodNo]` | Period {periodNo \\|\\| "—"} · {className} | — |
| `/faculty/profile` | {identity.name ?? "Faculty"} | — |
| `/faculty/schedule` | FacultySchedulePage | — |
| `/faculty/spatial-map` | FacultySpatialMapPage | — |

## family

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(family)/family` | FamilyPage | — |
| `/(family)/family/passes` | FamilyPassesPage | — |

## forbidden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/forbidden` | 403 — Access Restricted | — |

## gate

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/gate/[gateId]` | Your gate | Scanner paused |
| `/(operator)/gate` | GateRoot | — |

## guardian

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/guardian/child-attendance` | No linked children found | — |
| `/(approver)/guardian/child-movement` | Page | — |
| `/(approver)/guardian/child-requests` | Overview | Pending Requests |
| `/(approver)/guardian/child-status` | No Linked Wards | — |
| `/(approver)/guardian/child` | Page | — |
| `/(approver)/guardian/contact-info` | Registered details | Registered details; Update name &amp; phone |
| `/(approver)/guardian/movement-info` | Recent gate movements | Recent gate movements |
| `/(approver)/guardian/notifications` | NotificationsPage | — |
| `/(approver)/guardian` | Overview | — |
| `/(approver)/guardian/pass-leave-submission` | New request | New request; Ward request timeline |
| `/(approver)/guardian/passes` | Page | — |
| `/(approver)/guardian/profile` | GuardianProfilePage | — |
| `/(approver)/guardian/request-status` | Ward requests | Ward requests |
| `/(approver)/guardian/settings` | Page | — |
| `/(approver)/guardian/visit-schedule` | No upcoming campus events | — |

## help

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/help` | Help &amp; Frequently Asked Questions | Contact support |

## hierarchy

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/hierarchy` | HierarchyHub | — |

## hod

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hod/approvals/escalated` | EscalatedApprovalsPage | — |
| `/(approver)/hod/approvals` | ApprovalsPage | — |
| `/(approver)/hod/approvals/pending` | HodPendingPage | — |
| `/(approver)/hod/attendance` | HodAttendancePerformancePage | — |
| `/(approver)/hod/class-reviews` | HodClassReviewsPage | — |
| `/(approver)/hod/classes/[id]/attendance` | HodClassAttendancePage | — |
| `/(approver)/hod/classes/[id]/representatives` | HodClassRepresentativesPage | — |
| `/(approver)/hod/classes/[id]/teacher` | HodClassTeacherPage | — |
| `/(approver)/hod/classes/[id]/timetable` | HodClassTimetablePage | — |
| `/(approver)/hod/classes/create` | HodCreateClassPage | — |
| `/(approver)/hod/classes` | ClassesPage | — |
| `/(approver)/hod/complaints/[id]` | HodComplaintDetailPage | — |
| `/(approver)/hod/contents` | Department Contents | — |
| `/(approver)/hod/dashboard` | HodOsDashboardPage | — |
| `/(approver)/hod/eligibility` | HodEligibilityPage | — |
| `/(approver)/hod/exam-review` | ExamReviewPage | — |
| `/(approver)/hod/faculty/[id]/classes` | FacultyDrillDownPage | — |
| `/(approver)/hod/faculty/attendance` | FacultyAttendancePage | — |
| `/(approver)/hod/faculty/directory` | FacultyDirectoryPage | — |
| `/(approver)/hod/faculty` | FacultyPage | — |
| `/(approver)/hod/flexible-class` | FlexibleClassPage | — |
| `/(approver)/hod/freeze-status` | HodFreezeStatusPage | — |
| `/(approver)/hod/hierarchy` | HodHierarchyPage | — |
| `/(approver)/hod/home` | Overview | — |
| `/(approver)/hod/member/[id]` | {m.name} | — |
| `/(approver)/hod/os` | HodOsPage | — |
| `/(approver)/hod` | PendingApprovalsPage | — |
| `/(approver)/hod/profile` | ProfilePage | — |
| `/(approver)/hod/pulse` | PulsePage | — |
| `/(approver)/hod/records` | HodRecordsHubPage | — |
| `/(approver)/hod/reports` | ReportsPage | — |
| `/(approver)/hod/representatives` | HodRepresentativesPage | — |
| `/(approver)/hod/schedule` | HodSchedulePage | — |
| `/(approver)/hod/students/[id]` | HodStudentDetailPage | — |
| `/(approver)/hod/students` | StudentDirectoryPage | — |

## hostel

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel/bridge-and-telemetry` | HostelBridgePage | — |
| `/(approver)/hostel/mess-and-config` | HostelMessConfigPage | — |
| `/(approver)/hostel` | HostelGatePage | — |
| `/(approver)/hostel/permissions` | Live Gate Occupancy | Live Gate Occupancy |

## hostel-manager

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/hostel-manager/allocation` | HostelManagerAllocationPage | — |
| `/(approver)/hostel-manager/complaints/[id]` | Page | — |
| `/(approver)/hostel-manager/complaints` | Page | — |
| `/(approver)/hostel-manager/hierarchy` | HostelManagerHierarchyPage | — |
| `/(approver)/hostel-manager/home` | HostelManagerPage | — |
| `/(approver)/hostel-manager/housekeeping-tasks` | Housekeeping Tasks | — |
| `/(approver)/hostel-manager/maintenance` | HostelManagerMaintenancePage | — |
| `/(approver)/hostel-manager` | HostelManagerTicketsPage | — |
| `/(approver)/hostel-manager/profile` | HostelManagerProfilePage | — |
| `/(approver)/hostel-manager/residents` | HostelManagerResidentsPage | — |
| `/(approver)/hostel-manager/resource-management` | HostelManagerResourceManagementPage | — |
| `/(approver)/hostel-manager/rooms` | HostelManagerRoomsPage | — |

## lock

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/lock` | Account locked | — |

## login

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/login/[role]` | Login \\| Gate Monitor | — |
| `/login/operator` | OperatorLoginRedirect | — |
| `/login` | JNTUH UCEJ Gate Monitor | JNTUH UCEJ Gate Monitor |

## mentor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mentor/spatial-map` | MentorSpatialMapPage | — |

## mess

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(mess)/mess/consumption-reports` | MessConsumptionReportsPage | — |
| `/(mess)/mess/daily-meal-counts` | MessDailyMealCountsPage | — |
| `/(mess)/mess/inventory-stock` | MessInventoryStockPage | — |
| `/(mess)/mess/live` | {data.session.meal_type} • {data.session.meal_date} | Special Items; Live Anomalies |
| `/(mess)/mess/meal-attendance` | MessMealAttendancePage | — |
| `/(mess)/mess/menu-management` | MessMenuPage | — |
| `/(mess)/mess/mess-issues` | Overview | — |
| `/(mess)/mess/operational-requests` | Request raised | — |
| `/(mess)/mess` | View token records → | — |
| `/(mess)/mess/polls` | Mess Interest Polls | — |
| `/(mess)/mess/profile` | MessProfilePage | — |
| `/(mess)/mess/reviews` | MessReviewsPage | — |
| `/(mess)/mess/scan-v2` | — | — |
| `/(mess)/mess/scan` | Attendance station closed | — |
| `/(mess)/mess/special-events` | MessSpecialEventsPage | — |
| `/(mess)/mess/special` | Special Item Schedules | — |
| `/(mess)/mess/token-claims` | MessTokenClaimsPage | — |
| `/(mess)/mess/token-usage/[block]` | {BLOCK_LABELS[block]} | Token consumption unavailable |
| `/(mess)/mess/verify-token` | VerifyTokenPage | — |
| `/mess/default` | Defaults saved | Default Meal |

## mess-incharge

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/mess-incharge/spatial-map` | MessInchargeSpatialMapPage | — |

## movements

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/movements/[id]` | {movement.personName ?? "Unknown person"}{" "} {inbound ? "entered" : "exited"} {movement.gateName ?? "campus"} | — |

## oie

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/oie/access-exceptions` | Overview | — |
| `/(approver)/oie/bridge` | OieBridgePage | — |
| `/(approver)/oie/candidate-attendance` | Overview | — |
| `/(approver)/oie/decision-history` | DecisionHistoryPage | — |
| `/(approver)/oie/exam-branch-coordination` | exam_branch | — |
| `/(approver)/oie/exam-ops` | OieExamOpsPage | — |
| `/(approver)/oie/examination-day-access` | exam | — |
| `/(approver)/oie/examination-reports` | Examination reports (30-day) | — |
| `/(approver)/oie/hierarchy` | OieHierarchyPage | — |
| `/(approver)/oie/marks-publish` | MarksPublishPage | — |
| `/(approver)/oie` | Officer In-Charge of Examinations (OIE) | — |
| `/(approver)/oie/profile` | OieProfilePage | — |
| `/(approver)/oie/queue/escalated` | Page | — |
| `/(approver)/oie/queue/history` | Page | — |
| `/(approver)/oie/queue` | Page | — |
| `/(approver)/oie/queue/pending` | Page | — |
| `/(approver)/oie/records` | Overview | — |
| `/(approver)/oie/regulations` | OieRegulationsPage | — |

## operator

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/operator/advanced` | Operator Advanced Desk | — |
| `/(operator)/operator/announcements` | Announcements | Announcements |
| `/(operator)/operator/cctv-emergency` | CctvEmergencyPage | — |
| `/(operator)/operator/claim` | Claim your gate | — |
| `/(operator)/operator/exceptions` | OperatorExceptionsPage | — |
| `/(operator)/operator/gate-records` | GateRecordsPage | — |
| `/(operator)/operator/hierarchy` | OperatorHierarchyPage | — |
| `/(operator)/operator/kiosk-pin` | Kiosk PIN | — |
| `/(operator)/operator/lookup` | Lookup failed | — |
| `/(operator)/operator/manual-entry` | Manual Entry Recorded | Lookup failed |
| `/(operator)/operator/mode` | Gate Mode | Gate Mode |
| `/(operator)/operator/notifications` | Notifications | Notifications |
| `/(operator)/operator` | OperatorPage | — |
| `/(operator)/operator/pass-verification` | PassVerificationPage | — |
| `/(operator)/operator/password` | Change Password | Change Password |
| `/(operator)/operator/profile` | My Profile | My Profile |
| `/(operator)/operator/stats` | My Stats | My Stats |
| `/(operator)/operator/transactions` | Today&rsquo;s Gate Transactions | Today&rsquo;s Gate Transactions |

## ops

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(ops)/ops` | OpsPage | — |
| `/(ops)/ops/work-orders` | OpsWorkOrdersPage | — |

## org-map

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/org-map` | OrgMapPage | — |

## page.tsx

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(home)` | HomePage | — |

## permissions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/permissions/[ticket]` | PermissionTicketPage | — |

## person

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(person)/person/[id]` | StandaloneStudentDetailPage | — |
| `/(person)/person` | Gate Pass Requests | Gate Pass Requests; Personal Entrance History; Account Profile; Digital Campus ID Card |

## positions

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/positions/[positionId]` | Position | — |

## principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/principal/approvals/delegated` | Page | — |
| `/(approver)/principal/approvals/escalated` | Page | — |
| `/(approver)/principal/approvals/overdue` | Page | — |
| `/(approver)/principal/approvals` | PrincipalApprovalsPage | — |
| `/(approver)/principal/approvals/pending` | PrincipalPendingRedirect | — |
| `/(approver)/principal/attention` | What needs your attention | {i.title} |
| `/(approver)/principal/cases` | Overview | {CASE_TYPE_LABEL[c.type] ?? c.type} · {c.ref} |
| `/(approver)/principal/circulars` | Principal Circular Approvals & Compliance | — |
| `/(approver)/principal/contents` | PrincipalContentsPage | — |
| `/(approver)/principal/decisions` | Provenance | — |
| `/(approver)/principal/emergency` | Overview | {c.state} |
| `/(approver)/principal/escalations` | Why it was generated | {e.reason} |
| `/(approver)/principal/examinations` | Page | — |
| `/(approver)/principal/governance/analytics` | PrincipalGovernanceAnalyticsPage | — |
| `/(approver)/principal/governance/audit` | Provenance | — |
| `/(approver)/principal/governance/delegations` | Page | — |
| `/(approver)/principal/governance` | Page | — |
| `/(approver)/principal/governance/regulations` | PrincipalRegulationsPage | — |
| `/(approver)/principal/governance/reports` | Page | — |
| `/(approver)/principal/hierarchy` | PrincipalHierarchyPage | — |
| `/(approver)/principal/home` | Executive Operations & Adherence | — |
| `/(approver)/principal/operations/gates/[id]` | Verification &amp; Perimeter Setup | Verification &amp; Perimeter Setup; Active Operator on Post; Recent Scans ({gate.recentScans.length}) |
| `/(approver)/principal/operations/gates` | Page | — |
| `/(approver)/principal/operations/hostel` | Page | — |
| `/(approver)/principal/operations/incidents` | Page | — |
| `/(approver)/principal/operations` | Page | — |
| `/(approver)/principal/os/oversight` | PrincipalOversightPage | — |
| `/(approver)/principal/os` | PrincipalCommandPage | — |
| `/(approver)/principal/os/policies` | PrincipalPoliciesPage | — |
| `/(approver)/principal` | Overview | Delegates to components: sysadmin/kit/sidebar |
| `/(approver)/principal/passes` | Generate Pass | Recently generated · click any row to inspect |
| `/(approver)/principal/people/assignment-tree` | Hierarchy &amp; Student Assignment Tree | — |
| `/(approver)/principal/people/attendance` | Page | — |
| `/(approver)/principal/people/departments/[code]` | Department Exceptions ({deptFlagged.length + deptLate.length}) | Department Exceptions ({deptFlagged.length + deptLate.length}); Leadership &amp; Scope; Department Permission Requests ({deptPerms.length}) |
| `/(approver)/principal/people/departments` | Page | — |
| `/(approver)/principal/people` | Page | — |
| `/(approver)/principal/people/presence` | PrincipalPresencePage | — |
| `/(approver)/principal/profile` | PrincipalProfilePage | — |
| `/(approver)/principal/role-overview` | PrincipalRoleOverviewPage | — |
| `/(approver)/principal/staff` | Page | — |
| `/(approver)/principal/students/[id]` | PrincipalStudentDetailPage | — |
| `/(approver)/principal/students` | PrincipalStudentsPage | Delegates to components: admin/StudentList |

## profile

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/profile/[userId]` | Profile | — |
| `/profile` | ProfilePage | — |
| `/profile/personal` | Personal details | Personal details |

## record

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/record/[type]/[id]` | Person | — |

## reset-password

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/reset-password` | Password updated | — |

## security

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security/[category]` | {details.title} | Container Parameters ({details.metrics.length}) |
| `/security` | Security Hub | {p.label} |

## security-lead

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/security-lead/spatial-map` | SecurityLeadSpatialMapPage | — |

## settings

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/settings/notifications` | Notification Channels | Notification Channels; Alert Categories; Quiet Hours |
| `/settings` | Settings | — |
| `/settings/password` | ChangePasswordPage | — |

## staff

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/staff/assigned-tasks` | Assigned Tasks | — |
| `/(approver)/staff/circulars` | Staff Circulars & Operational Duties | Circulars Requiring Staff Action ({actionItems.length}); Personal Notices ({personalItems.length}) |
| `/(approver)/staff/duties` | Duties | — |
| `/(approver)/staff/history` | Staff History | — |
| `/(approver)/staff/leaves` | StaffLeavesPage | — |
| `/(approver)/staff/my-day` | My Day | — |
| `/(approver)/staff/my-profile` | Staff Profile | — |
| `/(approver)/staff/notifications` | Notifications | — |
| `/(approver)/staff` | StaffPage | — |
| `/(approver)/staff/profile` | StaffProfilePage | — |
| `/(approver)/staff/request-status` | Request Status | Live |
| `/(approver)/staff/requests` | Staff Requests | — |

## student

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(student)/student/academics` | Academic workspace | Academic workspace |
| `/(student)/student/achievements` | Achievements & Goals | — |
| `/(student)/student/activity` | My Activity | — |
| `/(student)/student/anti-ragging` | Case filed successfully | — |
| `/(student)/student/assignments` | My Assignments | Assigned work |
| `/(student)/student/attendance-calendar` | Attendance Calendar | — |
| `/(student)/student/attendance/dispute` | File attendance dispute | — |
| `/(student)/student/attendance/live` | Live attendance | Open sessions; Class results |
| `/(student)/student/attendance` | AttendancePage | — |
| `/(student)/student/bridge` | StudentBridgePage | — |
| `/(student)/student/calendar` | My Calendar | — |
| `/(student)/student/campus` | CampusPage | — |
| `/(student)/student/class-dashboard` | {heading} | — |
| `/(student)/student/class-requests` | Class requests | Raise a request; My requests |
| `/(student)/student/complaints/[id]` | Page | — |
| `/(student)/student/complaints/new` | New Complaint | — |
| `/(student)/student/complaints` | Page | — |
| `/(student)/student/coordinator` | Class Coordinator Portal | Relay inbox; Collect a concern; Class open requests |
| `/(student)/student/dashboard` | {user?.name ?? "Student"} | Campus pulse; Today at a glance |
| `/(student)/student/exams` | ExamsPage | — |
| `/(student)/student/faculty/[id]` | {data.name} | — |
| `/(student)/student/fees` | FeesPage | — |
| `/(student)/student/gate-pass` | GatePassRedirect | — |
| `/(student)/student/history` | Gate Scan History | — |
| `/(student)/student/hostel-mess` | StudentHostelMessPage | — |
| `/(student)/student/hub` | StudentHubPage | — |
| `/(student)/student/id` | Digital Campus ID | — |
| `/(student)/student/knowledge` | Knowledge &amp; Feedback | Campus glossary |
| `/(student)/student/leave-requests` | LeaveRequestsRedirect | — |
| `/(student)/student/library` | LibraryPage | — |
| `/(student)/student/marks` | MarksPage | — |
| `/(student)/student/materials` | {m.title} | {m.title} |
| `/(student)/student/mess-bill` | Mess Bill & Meal Opt-Outs | What&apos;s on this bill; Opt out of a upcoming meal |
| `/(student)/student/mess/hierarchy` | Mess role hierarchy | — |
| `/(student)/student/mess` | Mess &amp; Dining | My meal history |
| `/(student)/student/mess/qr` | My Rotating Mess Token | Open Dish Interest Polls |
| `/(student)/student/mess/reviews` | Quick mood check | — |
| `/(student)/student/mess/special` | Mess — menu, specials &amp; tokens | — |
| `/(student)/student/mess/token/[eventId]` | MyTokenPage | — |
| `/(student)/student/mess/token` | Mess Meal Token | — |
| `/(student)/student/my-events` | My Events | Delegates to components: admin/shared/PageHeader |
| `/(student)/student/notifications/alerts` | Alerts | — |
| `/(student)/student/notifications/announcements` | Announcements | — |
| `/(student)/student/notifications` | Notifications | {n.title} |
| `/(student)/student` | StudentEntry | — |
| `/(student)/student/pass-application` | PassApplicationRedirect | — |
| `/(student)/student/passes/[ticket]` | PassLifecyclePage | — |
| `/(student)/student/passes` | My Gate Passes | — |
| `/(student)/student/permissions/new` | New Permission &amp; Leave Request | — |
| `/(student)/student/permissions` | My Permission &amp; Leave Requests | No permission requests found |
| `/(student)/student/profile-security` | Profile &amp; Account Security | — |
| `/(student)/student/profile-security/pass-qr` | {ticket.reason \\|\\| "Pass QR"} | {ticket.reason \\|\\| "Pass QR"} |
| `/(student)/student/profile-security/sessions` | Active sessions | — |
| `/(student)/student/profile` | Your Student Profile &amp; Settings | — |
| `/(student)/student/profile/privacy` | Privacy &amp; Consent | — |
| `/(student)/student/qr` | StudentQrRedirect | — |
| `/(student)/student/recap` | {r.userName} | Couldn&apos;t load your recap |
| `/(student)/student/register` | Course Registration | — |
| `/(student)/student/request-tracking` | RequestTrackingRedirect | — |
| `/(student)/student/scholarships` | ScholarshipsPage | — |
| `/(student)/student/services` | StudentServicesPage | — |
| `/(student)/student/session-distribution` | Session distribution | Student attendance |
| `/(student)/student/session-overview` | Session overview | — |
| `/(student)/student/sos` | Campus Emergency SOS | — |
| `/(student)/student/subject/[code]` | {data.name} | — |
| `/(student)/student/timetable` | StudentTimetablePage | — |
| `/(student)/student/today-class` | Today&apos;s classes | — |
| `/student/attendance/confirm` | LegacyStudentConfirmPage | — |

## super-admin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/super-admin/spatial-map` | SuperAdminSpatialMapPage | — |

## supervisor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(supervisor)/supervisor/gates/activity` | GateActivityPage | — |
| `/(supervisor)/supervisor/gates/live` | GateLivePage | — |
| `/(supervisor)/supervisor/gates/monitoring` | Gate Monitoring | — |
| `/(supervisor)/supervisor/gates` | GatesIndexPage | — |
| `/(supervisor)/supervisor/gates/wall` | GateWallPage | — |
| `/(supervisor)/supervisor/hierarchy` | SupervisorHierarchyPage | — |
| `/(supervisor)/supervisor/home` | SupervisorTodayPage | — |
| `/(supervisor)/supervisor` | ApprovalsPage | — |
| `/(supervisor)/supervisor/profile` | ProfilePage | — |
| `/(supervisor)/supervisor/reports` | ReportsPage | — |
| `/(supervisor)/supervisor/response/escalations` | EscalationsPage | — |
| `/(supervisor)/supervisor/response/exceptions` | ExceptionsPage | — |
| `/(supervisor)/supervisor/response/incidents` | IncidentsPage | — |
| `/(supervisor)/supervisor/response` | ResponseIndexPage | — |
| `/(supervisor)/supervisor/security` | Campus Security & Shift Operations | — |
| `/(supervisor)/supervisor/security/presence` | SecurityPresenceHistoryPage | — |
| `/(supervisor)/supervisor/shift/handover` | ShiftHandoverPage | — |
| `/(supervisor)/supervisor/shift/history` | ShiftHistoryPage | — |
| `/(supervisor)/supervisor/shift/live` | ShiftLivePage | — |
| `/(supervisor)/supervisor/shift` | ShiftIndexPage | — |
| `/(supervisor)/supervisor/team/curfew` | TeamCurfewPage | — |
| `/(supervisor)/supervisor/team` | TeamIndexPage | — |
| `/(supervisor)/supervisor/team/posts` | GuardPostsPage | — |
| `/(supervisor)/supervisor/team/shifts` | TeamShiftsPage | — |
| `/(supervisor)/supervisor/team/workers` | WorkersPage | — |
| `/supervisor/spatial-map` | SecuritySupervisorSpatialMapPage | — |

## support

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/support` | Sent | — |

## sysadmin

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(sysadmin)/sysadmin/academic-status` | Academic Status Manager | Pending Two-Person Approvals ({pendingFlags.length}); {editing.name} ({editing.roll}) |
| `/(sysadmin)/sysadmin/access-keys` | Code generated | Generate code for a student; Recently issued codes |
| `/(sysadmin)/sysadmin/access` | Access & Identity Governance | — |
| `/(sysadmin)/sysadmin/achievements` | SysadminAchievementsPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/actions` | OperatorActionsPage | — |
| `/(sysadmin)/sysadmin/adapters-and-runtime` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/admin-center` | System Administration Center | PostgreSQL |
| `/(sysadmin)/sysadmin/agent-command-center` | AgentCommandCenterPage | Delegates to components: sysadmin/agent-command-center/AgentCommandCenter |
| `/(sysadmin)/sysadmin/ai` | SysadminAIPage | Delegates to components: sysadmin/controlplane/SysadminControlPlane |
| `/(sysadmin)/sysadmin/alerts` | RedirectPage | — |
| `/(sysadmin)/sysadmin/alerts/rules` | Error | — |
| `/(sysadmin)/sysadmin/alumni/auto` | RedirectPage | — |
| `/(sysadmin)/sysadmin/alumni/deprovisioned` | RedirectPage | — |
| `/(sysadmin)/sysadmin/alumni/graduated` | RedirectPage | — |
| `/(sysadmin)/sysadmin/alumni` | AlumniPage | — |
| `/(sysadmin)/sysadmin/analytics` | Gate traffic | Gate traffic; On campus over time; Department breakdown; Role distribution |
| `/(sysadmin)/sysadmin/announcements` | SysAdminAnnouncementsPage | Delegates to components: admin/AnnouncementsManager, admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/app-map` | {roleLabel(role)}{" "} ({pages.length}) | {roleLabel(role)}{" "} ({pages.length}) |
| `/(sysadmin)/sysadmin/application-health` | Recent Alerts | Delegates to components: sysadmin/monitoring/ObservabilityStackPanel |
| `/(sysadmin)/sysadmin/approvals` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/attendance` | Overview | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/audit` | RedirectPage | — |
| `/(sysadmin)/sysadmin/autonomous` | Autonomous Monitoring | — |
| `/(sysadmin)/sysadmin/autopilot` | RedirectPage | — |
| `/(sysadmin)/sysadmin/backup-maintenance` | Backup &amp; Maintenance Center | Storage Devices; Backup History ({manifests.length}); Restic Snapshots ({snapshots.length}); USB Hardware Discovery |
| `/(sysadmin)/sysadmin/backup` | Recent Dumps | Delegates to components: sysadmin/BackupManagement |
| `/(sysadmin)/sysadmin/bot` | Telegram Bot Assistant @cej_server_bot | — |
| `/(sysadmin)/sysadmin/campus-map` | CampusMapPage | Delegates to components: sysadmin/map/CampusMap |
| `/(sysadmin)/sysadmin/center` | System Administration Center | PostgreSQL Connections |
| `/(sysadmin)/sysadmin/classes` | AdminClassesPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/coc` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/communities` | SysadminCommunitiesPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/compliance` | RedirectPage | — |
| `/(sysadmin)/sysadmin/consent` | SysadminConsentPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/cron` | SysadminCronPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/data` | Data Governance & Backups | Delegates to components: sysadmin/BackupManagement |
| `/(sysadmin)/sysadmin/database-health` | Governed | — |
| `/(sysadmin)/sysadmin/departments` | RedirectPage | — |
| `/(sysadmin)/sysadmin/deployments` | RedirectPage | — |
| `/(sysadmin)/sysadmin/devices` | SysadminDevicesPage | — |
| `/(sysadmin)/sysadmin/docker-services` | DockerServicesPage | Delegates to components: sysadmin/kit/viz, sysadmin/monitoring/DockerFleetPanel, sysadmin/monitoring/ObservabilityStackPanel |
| `/(sysadmin)/sysadmin/events` | SysadminEventsPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/exam-day` | Pending approvals by stage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/exit-reasons` | ExitReasonsPage | — |
| `/(sysadmin)/sysadmin/faculty-assignments` | AdminFacultyAssignmentsPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/feature-flags` | RedirectPage | — |
| `/(sysadmin)/sysadmin/gate-schedule` | SysadminGateSchedulePage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/gates` | Updated | {editing ? : } {editing ? "Edit Gate" : "New Gate"}; Assign Operator → {assigningGate.name} |
| `/(sysadmin)/sysadmin/governance` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/health/[tab]` | HealthTabPage | — |
| `/(sysadmin)/sysadmin/health` | SysAdminHealthIndex | — |
| `/(sysadmin)/sysadmin/hostel-tickets` | Hostel Tickets | — |
| `/(sysadmin)/sysadmin/infrastructure` | InfrastructurePage | Delegates to components: sysadmin/SysAdminTelemetryGrid, sysadmin/monitoring/DockerFleetPanel |
| `/(sysadmin)/sysadmin/integrations` | RedirectPage | — |
| `/(sysadmin)/sysadmin/jobs` | RedirectPage | — |
| `/(sysadmin)/sysadmin/kernel-health` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/maintenance` | RedirectPage | — |
| `/(sysadmin)/sysadmin/manage` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/mess/analytics` | SysadminMessAnalyticsPage | — |
| `/(sysadmin)/sysadmin/mess/days` | SysadminMessDaysPage | — |
| `/(sysadmin)/sysadmin/mess/items` | SysadminMessItemsPage | — |
| `/(sysadmin)/sysadmin/mess` | SysadminMessPage | — |
| `/(sysadmin)/sysadmin/mess/today` | SysadminMessTodayPage | — |
| `/(sysadmin)/sysadmin/modules` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/monitoring/containers` | MonitoringContainersPage | Delegates to components: sysadmin/monitoring/DockerFleetPanel |
| `/(sysadmin)/sysadmin/monitoring/database` | MonitoringDatabasePage | — |
| `/(sysadmin)/sysadmin/monitoring/grafana` | MonitoringGrafanaPage | Delegates to components: sysadmin/monitoring/GrafanaEmbed |
| `/(sysadmin)/sysadmin/monitoring/logs` | MonitoringLogsPage | Delegates to components: sysadmin/monitoring/ObservabilityStackPanel |
| `/(sysadmin)/sysadmin/monitoring/metrics` | MonitoringMetricsPage | Delegates to components: sysadmin/kit/viz |
| `/(sysadmin)/sysadmin/monitoring` | MonitoringHubPage | Delegates to components: sysadmin/kit/viz, sysadmin/monitoring/MonitoringHubNav, sysadmin/monitoring/ObservabilityStackPanel |
| `/(sysadmin)/sysadmin/navigation` | NavigationEditorPage | — |
| `/(sysadmin)/sysadmin/notifications` | RedirectPage | — |
| `/(sysadmin)/sysadmin` | SysadminCommandCenterPage | Delegates to components: sysadmin/SentinelSysAdminDashboard |
| `/(sysadmin)/sysadmin/parents` | Error | Enrollment Code — {userName}; Register Parent / Guardian |
| `/(sysadmin)/sysadmin/people` | RedirectPage | — |
| `/(sysadmin)/sysadmin/policy-console` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/policy` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/profile` | Telemetry Notice | {profile?.name \\|\\| authUser?.name \\|\\| "System Administrator"} |
| `/(sysadmin)/sysadmin/promotions` | RedirectPage | — |
| `/(sysadmin)/sysadmin/reasons` | No reasons found | — |
| `/(sysadmin)/sysadmin/redis-worker` | RedisWorkerPage | — |
| `/(sysadmin)/sysadmin/reports` | Generate report | Generate report; Recent reports |
| `/(sysadmin)/sysadmin/retention-policies` | SysadminRetentionPoliciesPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/roles` | Role Hierarchy | Delegates to components: sysadmin/SysAdminControlPanel, sysadmin/SysAdminGovernanceModules |
| `/(sysadmin)/sysadmin/runbooks` | RedirectPage | — |
| `/(sysadmin)/sysadmin/runtime` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/safety` | RedirectPage | — |
| `/(sysadmin)/sysadmin/scheduled-jobs` | RedirectPage | — |
| `/(sysadmin)/sysadmin/scheduling` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/security-and-topology` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/security` | SysadminSecurityPage | Delegates to components: sysadmin/AegisSysOpsDashboard |
| `/(sysadmin)/sysadmin/security/posture` | Batch {batch} | Batch {batch} |
| `/(sysadmin)/sysadmin/sessions` | RedirectPage | — |
| `/(sysadmin)/sysadmin/settings` | SysadminAliasPage | — |
| `/(sysadmin)/sysadmin/sms/templates` | SysadminSmsTemplatesPage | Delegates to components: admin/shared/PageHeader, admin/sms/SmsTemplates |
| `/(sysadmin)/sysadmin/staff` | RedirectPage | — |
| `/(sysadmin)/sysadmin/students/[id]` | {person?.fullName ?? person?.name ?? "Student"} | — |
| `/(sysadmin)/sysadmin/students` | Linked | Recently Added; Add New Student; Edit Student — {editingStudent.roll \\|\\| editingStudent.uniqueId}; Link Guardian — {linkStudent.roll \\|\\| linkStudent.uniqueId \\|\\| linkStudent.name} |
| `/(sysadmin)/sysadmin/subjects` | AdminSubjectsPage | Delegates to components: admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/support` | SysAdminSupportPage | Delegates to components: admin/SupportDashboard, admin/shared/PageHeader |
| `/(sysadmin)/sysadmin/system` | System Operations & Integrations | — |
| `/(sysadmin)/sysadmin/webhooks` | RedirectPage | — |
| `/sysadmin/roles-hierarchy` | RolesHierarchyStandalonePage | Delegates to components: sysadmin/SysAdminRolesHierarchyMap |

## vice-principal

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(approver)/vice-principal/academics/departments` | Page | — |
| `/(approver)/vice-principal/academics/exceptions` | Page | — |
| `/(approver)/vice-principal/academics` | Page | — |
| `/(approver)/vice-principal/analytics` | VpAnalyticsPage | — |
| `/(approver)/vice-principal/approvals/all` | Page | — |
| `/(approver)/vice-principal/approvals/escalated` | Page | — |
| `/(approver)/vice-principal/approvals` | Page | — |
| `/(approver)/vice-principal/approvals/pending` | VpPendingRedirect | — |
| `/(approver)/vice-principal/attendance-exceptions` | VpAttendanceExceptionsPage | — |
| `/(approver)/vice-principal/decision-history` | VpDecisionHistoryPage | — |
| `/(approver)/vice-principal/delegated-responsibilities` | Examination coordination | — |
| `/(approver)/vice-principal/department-performance` | VpDepartmentPerformancePage | — |
| `/(approver)/vice-principal/escalated-requests` | VpEscalatedPage | — |
| `/(approver)/vice-principal/examination-coordination` | VpExaminationPage | — |
| `/(approver)/vice-principal/examinations` | VpExaminationsPage | — |
| `/(approver)/vice-principal/hierarchy` | VicePrincipalHierarchyPage | — |
| `/(approver)/vice-principal/history/30-days` | Page | — |
| `/(approver)/vice-principal/history/7-days` | Page | — |
| `/(approver)/vice-principal/history/90-days` | Page | — |
| `/(approver)/vice-principal/history` | Page | — |
| `/(approver)/vice-principal/home` | Overview | — |
| `/(approver)/vice-principal/hostel-security-summaries` | Hostel security rollup | — |
| `/(approver)/vice-principal` | Page | — |
| `/(approver)/vice-principal/pending-approvals` | VpPendingApprovalsPage | — |
| `/(approver)/vice-principal/profile` | Vice Principal Profile | {profile.name} |
| `/(approver)/vice-principal/students/[id]` | VicePrincipalStudentDetailPage | — |
| `/(approver)/vice-principal/students` | VicePrincipalStudentsPage | Delegates to components: admin/StudentList |

## visitor

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/visitor/approval-status` | VisitorRedirect | — |
| `/visitor/checkin-out` | VisitorRedirect | — |
| `/visitor/history` | History | — |
| `/visitor/host-info` | VisitorRedirect | — |
| `/visitor` | Visitor Portal | — |
| `/visitor/profile` | VisitorProfilePage | — |
| `/visitor/registration` | Registration | — |
| `/visitor/request` | Visit Request | — |
| `/visitor/visit-details` | VisitorRedirect | — |
| `/visitor/visit` | Your visit | — |

## warden

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/warden` | WardenRedirectPage | — |

## worker

| Route | Page title | Sections / when you use it |
|---|---|---|
| `/(operator)/worker/history` | WorkerHistoryPage | — |
| `/(operator)/worker` | WorkerPage | — |
| `/(operator)/worker/profile` | Worker Profile | — |
| `/(operator)/worker/shifts` | My Shift | — |
| `/(operator)/worker/work-orders` | My Work Orders | — |
