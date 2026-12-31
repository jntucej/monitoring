"use client";
/* eslint-disable */

import { useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";

export interface NavItem {
  href: string;
  label: string;
  icon?: string;
  badge?: string;
  color?: string;
}

export interface NavGroup {
  groupLabel: string;
  items: NavItem[];
}

export function getDefaultNavigation(roleCode: string = "admin", isHod?: boolean, dept?: string): NavGroup[] {
  const accountGroup: NavGroup = {
    groupLabel: "Account",
    items: [
      { href: "/profile", label: "My Profile", icon: "User" },
      { href: "/profile/sessions", label: "Active Sessions", icon: "Shield" },
      { href: "/profile/export", label: "Export Data", icon: "Download" },
      { href: "/onboarding", label: "Onboarding", icon: "Rocket" },
      { href: "/chat/announcements", label: "Chat Announcements", icon: "MessageSquare" },
      { href: "/chat/capabilities", label: "Chat Capabilities", icon: "MessageSquare" },
      { href: "/home", label: "Home", icon: "Home" },
      { href: "/profile/presence", label: "Presence", icon: "MapPin" },
      { href: "/voice", label: "Voice Commands", icon: "Mic" },
      { href: "/account/delete", label: "Delete Account", icon: "Trash2" },
      { href: "/account/export", label: "Export Data", icon: "Download" },
      { href: "/directory", label: "Directory", icon: "Users" },
      { href: "/forgot-password", label: "Forgot Password", icon: "Key" },
      { href: "/offline", label: "Offline", icon: "WifiOff" },
      { href: "/session-expired", label: "Session Expired", icon: "Clock" },
      { href: "/unauthorized", label: "Unauthorized", icon: "Shield" },
      { href: "/hierarchy", label: "Hierarchy", icon: "Network" },
      { href: "/settings/notifications", label: "Notifications", icon: "Bell" },
      { href: "/settings", label: "Settings", icon: "Settings" },
      { href: "/help", label: "Help", icon: "BookOpen" },
    ],
  };

  let groups: NavGroup[] = [];

  if (isHod || roleCode === "hod") {
    // HOD Console navigation — flat 6-item list per spec section 12.
    // Approvals points to pending; Faculty points to directory.
    groups = [
      {
        groupLabel: "HOD Console",
        items: [
          { href: "/hod", label: "Today", icon: "LayoutDashboard" },
          { href: "/hod", label: "Approvals", icon: "CheckSquare" },
          { href: "/hod/faculty/directory", label: "Faculty", icon: "Users" },
          { href: "/hod/students", label: "Students", icon: "GraduationCap" },
          { href: "/hod/classes", label: "Classes", icon: "BookOpen" },
          { href: "/hod/reports", label: "Reports", icon: "FileBarChart" },
          { href: "/hod/leaves", label: "Hostel Leaves", icon: "Clock" },
          { href: "/hod/attendance-sessions", label: "Attendance Sessions", icon: "Users" },
          { href: "/hod/retention", label: "Retention", icon: "TrendingUp" },
          { href: "/hod/timetable", label: "Timetable", icon: "Calendar" },
          { href: "/hod/faculty", label: "Faculty Directory", icon: "Users" },
          { href: "/hod/reconciliation", label: "Reconciliation", icon: "Activity" },
          { href: "/hod/weekly-attendance-dashboard", label: "Weekly Attendance", icon: "CalendarCheck" },
          { href: "/hod/extended-absence-dashboard", label: "Extended Absence", icon: "Clock" },
        ],
      },
    ];
  }

  switch (roleCode) {
    case "caretaker":
      groups = [
        {
          groupLabel: "Caretaker Console",
          items: [
            { href: "/caretaker", label: "Complaints" },
            { href: "/caretaker/home", label: "Today" },
            { href: "/caretaker/maintenance", label: "Maintenance" },
            { href: "/caretaker/workers", label: "Workers" },
            { href: "/caretaker/mess", label: "Mess" },
            { href: "/caretaker/mess/presence", label: "Mess Presence" },
            { href: "/caretaker/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "hostel_manager":
      groups = [
        {
          groupLabel: "Hostel Manager Console",
          items: [
            { href: "/hostel-manager", label: "Today" },
            { href: "/hostel-manager", label: "Resident tickets" },
            { href: "/hostel-manager/complaints", label: "Complaints" },
            { href: "/hostel-manager/housekeeping-tasks", label: "Housekeeping" },
            { href: "/hostel-manager/resource-management", label: "Resources" },
            { href: "/hostel-manager/maintenance", label: "Maintenance" },
            { href: "/hostel-manager/residents", label: "All residents" },
            { href: "/hostel-manager/rooms", label: "Rooms" },
            { href: "/hostel-manager/allocation", label: "Allocation" },
            { href: "/hostel-manager/profile", label: "Profile" },
            { href: "/hostel/management", label: "Management", icon: "Building2" },
          ],
        },
      ];
      break;

    case "deputy_warden":
      groups = [
        {
          groupLabel: "Deputy Warden Console",
          items: [
            { href: "/deputy-warden", label: "Today" },
            { href: "/deputy-warden", label: "Outpass queue" },
            { href: "/deputy-warden/leave-requests", label: "Leave requests" },
            { href: "/deputy-warden/delegated-approvals", label: "Delegated" },
            { href: "/deputy-warden/daily-overview", label: "Overview" },
            { href: "/deputy-warden/gate-movement", label: "Gate movement" },
            { href: "/deputy-warden/curfew-oversight", label: "Curfew" },
            { href: "/deputy-warden/incident-reporting", label: "Incidents" },
            { href: "/deputy-warden/shift-handover", label: "Handover" },
            { href: "/deputy-warden/decision-history", label: "Decision history" },
            { href: "/deputy-warden/complaints", label: "Complaints" },
            { href: "/deputy-warden/leaves", label: "Leaves" },
            { href: "/deputy-warden/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "principal":
      groups = [
        {
          groupLabel: "Principal",
          items: [
            { href: "/principal", label: "Today", icon: "LayoutDashboard" },
            { href: "/principal/approvals", label: "Approvals", icon: "CheckSquare" },
            { href: "/principal/people/departments", label: "People", icon: "Users" },
            { href: "/principal/students", label: "Students", icon: "GraduationCap" },
            { href: "/principal/operations/gates", label: "Operations", icon: "DoorOpen" },
            { href: "/principal/examinations", label: "Exams", icon: "FileText" },
            { href: "/principal/circulars", label: "Circulars", icon: "FileText" },
            { href: "/principal/governance/audit", label: "Governance", icon: "Scale" },
            { href: "/principal/academics", label: "Academics", icon: "BookOpen" },
            { href: "/principal/people/reconciliation", label: "Reconciliation", icon: "Activity" },
            { href: "/principal/policies", label: "Policies", icon: "ScrollText" },
            { href: "/principal/governance/case-documents", label: "Case Documents", icon: "FileText" },
            { href: "/academic-audit", label: "Academic Audit", icon: "Scale" },
            { href: "/anti-ragging-committee", label: "Anti-Ragging Committee", icon: "Shield" },
            { href: "/board-of-studies", label: "Board of Studies", icon: "BookOpen" },
            { href: "/council", label: "Council", icon: "Users" },
            { href: "/curricular-advisory", label: "Curricular Advisory", icon: "BookOpen" },
            { href: "/estate-committee", label: "Estate Committee", icon: "Building2" },
            { href: "/grievance-committee", label: "Grievance Committee", icon: "Scale" },
            { href: "/iqac", label: "IQAC", icon: "Award" },
            { href: "/senate", label: "Senate", icon: "Users" },
            { href: "/timetable-committee", label: "Timetable Committee", icon: "Calendar" },
          ],
        },
      ];
      break;

    case "vice_principal":
      groups = [
        {
          groupLabel: "Vice Principal",
          items: [
            { href: "/vice-principal", label: "Today", icon: "LayoutDashboard" },
            { href: "/vice-principal", label: "Approvals", icon: "CheckSquare" },
            { href: "/vice-principal/students", label: "Students", icon: "GraduationCap" },
            { href: "/vice-principal/academics/departments", label: "Academics", icon: "GraduationCap" },
            { href: "/vice-principal/examinations", label: "Examinations", icon: "FileText" },
            { href: "/principal/circulars", label: "Circulars", icon: "FileText" },
            { href: "/vice-principal/history/30-days", label: "History", icon: "History" },
            { href: "/vice-principal/history", label: "Decision History", icon: "History" },
            { href: "/vice-principal/retention", label: "Retention", icon: "TrendingUp" },
            { href: "/vice-principal/profile", label: "Profile", icon: "UserCog" },
          ],
        },
      ];
      break;

    case "oie":
      groups = [
        {
          groupLabel: "OIE Console",
          items: [
            { href: "/oie", label: "Today" },
            { href: "/oie/queue/pending", label: "Pending" },
            { href: "/oie/queue/escalated", label: "Escalated" },
            { href: "/oie/queue/history", label: "History" },
            { href: "/oie/examination-day-access", label: "Day access" },
            { href: "/oie/access-exceptions", label: "Exceptions" },
            { href: "/oie/candidate-attendance", label: "Candidate attendance" },
            { href: "/oie/exam-branch-coordination", label: "Branch coordination" },
            { href: "/oie/records", label: "Records" },
            { href: "/oie/decision-history", label: "Decision history" },
            { href: "/oie/examination-reports", label: "Reports" },
            { href: "/oie/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "exam_superintendent":
      groups = [
        {
          groupLabel: "Exam Superintendent Console",
          items: [
            { href: "/exam/superintendent", label: "Today" },
            { href: "/exam/superintendent", label: "Access" },
            { href: "/exam/superintendent/schedule", label: "Schedule" },
            { href: "/exam/superintendent/incidents", label: "Incidents" },
            { href: "/exam/superintendent/reports", label: "Reports" },
            { href: "/exam-superintendent/spatial-map", label: "Spatial Map" },
          ],
        },
      ];
      break;

    case "exam_branch":
      groups = [
        {
          groupLabel: "Exam Branch Console",
          items: [
            { href: "/exam-branch", label: "Today" },
            { href: "/exam-branch", label: "Pass queue" },
            { href: "/exam-branch/oie-approval-requests", label: "OIE approvals" },
            { href: "/exam-branch/oie-handoff", label: "OIE handoff" },
            { href: "/exam-branch/records", label: "Records" },
            { href: "/exam-branch/verification", label: "Verification" },
            { href: "/exam-branch/discrepancies", label: "Discrepancies" },
            { href: "/exam-branch/calendar", label: "Calendar" },
            { href: "/exam-branch/docs", label: "Docs" },
            { href: "/exam-branch/reports", label: "Reports" },
            { href: "/exam-branch/profile", label: "Profile" },
            { href: "/exam-branch/spatial-map", label: "Spatial Map" },
          ],
        },
      ];
      break;



    case "principal":
      // Already handled above
      break;

    case "vice_principal":
      // Already handled above
      break;



    case "sysadmin":
      // SysAdmin is migrated to the RoleConsole shell (feed:application-health
      // via /api/sysadmin/application-health). Single console group of exactly
      // 5 items so the IconRail stays lean. No "System Governance" / "Security
      // & Policy" / "General & Information" groups. All 5 commands are pure
      // navigation to the real sysadmin sub-pages under /sysadmin/.
      groups = [
        {
          groupLabel: "SysAdmin Console",
          items: [
            { href: "/sysadmin/agent-command-center", label: "AI Command Center", icon: "Command", badge: "NEW" },
            { href: "/sysadmin/admin-center", label: "Admin Center", icon: "LayoutGrid", badge: "NEW" },
            { href: "/sysadmin/application-health", label: "Health", icon: "Activity", badge: "LIVE" },
            { href: "/sysadmin/cejos/monitoring", label: "Monitoring", icon: "BarChart3", badge: "LIVE" },
            { href: "/sysadmin/docker-services", label: "Services", icon: "Server" },
            { href: "/sysadmin/deployments", label: "Deployments", icon: "Rocket" },
            { href: "/sysadmin/backup", label: "Backup", icon: "HardDrive" },
            { href: "/sysadmin/backup-maintenance", label: "Backup & Maintenance", icon: "Wrench", badge: "NEW" },
            { href: "/sysadmin/audit", label: "Audit", icon: "ShieldAlert" },
            { href: "/sysadmin/sms/templates", label: "SMS Templates", icon: "FileText" },
          ],
        },
      ];
      break;

    case "admin":
      // Admin is migrated to the RoleConsole shell (feed:admin alerts via
      // /api/admin/alerts). Single console group of exactly 5 items so the
      // IconRail stays lean. No "Executive Command" / "Hostel & Mess" /
      // "Analytics & Intelligence" / "Administration & Settings" groups. All
      // 5 commands are pure navigation to the real admin sub-pages under
      // /admin/ (backup maps to /admin/health, the closest existing
      // admin sub-page, since a dedicated /admin/backup page does not exist).
      groups = [
        {
          groupLabel: "Admin Console",
          items: [
            { href: "/admin/alerts", label: "Alerts", icon: "Bell", badge: "ACTIVE" },
            { href: "/admin/announcements", label: "Announcements", icon: "Megaphone" },
            { href: "/admin/circulars", label: "Circulars (OCR)", icon: "FileText" },
            { href: "/admin/academic", label: "Academic Catalogs", icon: "GraduationCap" },
            { href: "/admin/ops", label: "Ops & Compliance", icon: "ShieldCheck" },
            { href: "/admin/audit-logs", label: "Audit", icon: "ScrollText" },
            { href: "/admin/health", label: "Backup", icon: "Activity" },
            { href: "/admin/reports", label: "Reports", icon: "FileSpreadsheet" },
            { href: "/admin/sms/compose", label: "Send SMS", icon: "MessageSquare" },
            { href: "/admin/sms/queue", label: "SMS Delivery", icon: "ListChecks" },
            { href: "/admin/academic-automation", label: "Automation", icon: "Zap" },
            { href: "/admin/profile-config", label: "Profile Config", icon: "Settings" },
            { href: "/admin/hierarchy", label: "Hierarchy", icon: "Network" },
            { href: "/admin/spatial-map", label: "Spatial Map", icon: "Map" },
            { href: "/admin/analytics", label: "Analytics", icon: "BarChart3" },
            { href: "/admin/analytics/inactive-users", label: "Inactive Users", icon: "UserX" },
            { href: "/admin/ueba", label: "UEBA", icon: "Shield" },
            { href: "/admin/sms/stats", label: "SMS Stats", icon: "MessageSquare" },
            { href: "/admin/generic", label: "Generic", icon: "Settings" },
            { href: "/admin/campus-feed/ingest", label: "Campus Feed Ingest", icon: "FileText" },
            { href: "/admin/integrations/lms", label: "LMS Integration", icon: "Link" },
            { href: "/admin/achievements", label: "Achievements", icon: "Award" },
            { href: "/admin/activity/authority-add", label: "Activity Authority", icon: "Activity" },
            { href: "/security/shifts/templates", label: "Shift Templates", icon: "Clock" },
            { href: "/class-advisor/spatial-map", label: "Class Advisor Spatial Map", icon: "Map" },
            { href: "/dean/spatial-map", label: "Dean Spatial Map", icon: "Map" },
            { href: "/mentor/spatial-map", label: "Mentor Spatial Map", icon: "Map" },
            { href: "/security-lead/spatial-map", label: "Security Lead Spatial Map", icon: "Map" },
            { href: "/super-admin/spatial-map", label: "Super Admin Spatial Map", icon: "Map" },
            { href: "/tpo/alumni", label: "TPO Alumni", icon: "GraduationCap" },
            { href: "/addl-controller-academic", label: "Addl Controller Academic", icon: "BookOpen" },
            { href: "/addl-controller-automation", label: "Addl Controller Automation", icon: "Zap" },
            { href: "/addl-controller-results", label: "Addl Controller Results", icon: "FileText" },
            { href: "/controller-examinations", label: "Controller Examinations", icon: "FileText" },
            { href: "/chief-warden", label: "Chief Warden", icon: "Shield" },
            { href: "/org-map", label: "Org Map", icon: "Network" },
            { href: "/person/learner", label: "Person Learner", icon: "User" },
            { href: "/family/imports/wizard", label: "Family Import Wizard", icon: "FileSpreadsheet" },
            { href: "/hostel/imports/wizard", label: "Hostel Import Wizard", icon: "FileSpreadsheet" },
            { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
            { href: "/autopilot", label: "Autopilot", icon: "Zap" },
          ],
        },
      ];
      break;

    case "operator":
      groups = [
        {
          groupLabel: "Gate Operations Desk",
          items: [
            { href: "/operator", label: "Desk" },
            { href: "/operator/transactions", label: "Transactions" },
            { href: "/operator/exceptions", label: "Exceptions" },
            { href: "/operator/manual-entry", label: "Manual entry" },
            { href: "/operator/pass-verification", label: "Pass verification" },
            { href: "/operator/claim", label: "Claim gate" },
            { href: "/operator/kiosk-pin", label: "Kiosk PIN" },
            { href: "/operator/visitor-passes", label: "Visitor Passes" },
            { href: "/gate/visitor-scan", label: "Visitor Scan" },
          ],
        },
      ];
      break;

    case "supervisor":
      return [
        {
          groupLabel: "Supervisor",
          items: [
            { href: "/supervisor", label: "Today", icon: "LayoutDashboard" },
            { href: "/supervisor/shift/live", label: "Shift", icon: "Clock" },
            { href: "/supervisor/team/workers", label: "Team", icon: "Users" },
            { href: "/supervisor/gates/live", label: "Gates", icon: "DoorOpen" },
            { href: "/supervisor/response/escalations", label: "Response", icon: "Siren" },
            { href: "/supervisor/reports", label: "Reports", icon: "BarChart3" },
            { href: "/supervisor/shifts", label: "Shifts", icon: "Clock" },
            { href: "/supervisor/response", label: "Response Centre", icon: "Siren" },
            { href: "/supervisor/escalation-centre", label: "Escalation Centre", icon: "AlertTriangle" },
            { href: "/supervisor/spatial-map", label: "Spatial Map", icon: "Map" },
            { href: "/supervisor/visitors/pre-register", label: "Visitor Pre-Register", icon: "UserPlus" },
          ],
        },
      ];

    case "mess_incharge":
      groups = [
        {
          groupLabel: "Mess Console",
          items: [
            { href: "/mess", label: "Today" },
            { href: "/mess/menu-management", label: "Menu" },
            { href: "/mess/daily-meal-counts", label: "Daily counts" },
            { href: "/mess/meal-attendance", label: "Attendance" },
            { href: "/mess/consumption-reports", label: "Consumption" },
            { href: "/mess/inventory-stock", label: "Stock" },
            { href: "/mess/special-events", label: "Special events" },
            { href: "/mess/reviews", label: "Reviews" },
            { href: "/mess/mess-issues", label: "Issues" },
            { href: "/mess/operational-requests", label: "Requests" },
            { href: "/mess/verify-token", label: "Verify token" },
            { href: "/mess/scan", label: "Scan" },
            { href: "/mess/polls", label: "Polls" },
            { href: "/mess/profile", label: "Profile" },
            { href: "/mess/scan-v2", label: "Scan v2" },
            { href: "/mess/special", label: "Special" },
            { href: "/mess-incharge/spatial-map", label: "Spatial Map" },
            { href: "/mess/violations", label: "Violations", icon: "AlertTriangle" },
          ],
        },
      ];
      break;

    case "faculty":
      groups = [
        {
          groupLabel: "Faculty Portal",
          items: [
            { href: "/faculty", label: "Workbench" },
            { href: "/faculty/attendance", label: "Attendance" },
            { href: "/faculty/attendance/take", label: "Take attendance" },
            { href: "/faculty/marks", label: "CIE marks" },
            { href: "/faculty/assignments", label: "Assignments" },
            { href: "/faculty/materials", label: "Materials" },
            { href: "/faculty/academics", label: "Academics" },
            { href: "/faculty/schedule", label: "Schedule" },
            { href: "/faculty/notifications", label: "Notifications" },
            { href: "/faculty/profile", label: "Profile" },
            { href: "/faculty/bridge", label: "Bridge" },
            { href: "/faculty/evaluations", label: "Evaluations" },
            { href: "/faculty/internal-exams", label: "Internal Exams" },
            { href: "/faculty/notifications/announcements", label: "Announcements" },
            { href: "/faculty/pre-class", label: "Pre-Class" },
          ],
        },
      ];
      break;

    case "staff":
      groups = [
        {
          groupLabel: "Staff Console",
          items: [
            { href: "/staff", label: "Today" },
            { href: "/staff/my-day", label: "My day" },
            { href: "/staff/assigned-tasks", label: "Assigned tasks" },
            { href: "/staff/duties", label: "Duties" },
            { href: "/staff/requests", label: "Requests" },
            { href: "/staff/leaves", label: "Leaves" },
            { href: "/staff/request-status", label: "Request status" },
            { href: "/staff/history", label: "History" },
            { href: "/staff/notifications", label: "Notifications" },
            { href: "/staff/circulars", label: "Circulars" },
            { href: "/staff/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "worker":
      groups = [
        {
          groupLabel: "Worker Console",
          items: [
            { href: "/worker", label: "Today" },
            { href: "/worker/shifts", label: "Shifts" },
            { href: "/worker/work-orders", label: "Work orders" },
            { href: "/worker/history", label: "History" },
            { href: "/worker/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "student":
      groups = [
        {
          groupLabel: "Student Console",
          items: [
            { href: "/student", label: "Home" },
            { href: "/student/permissions", label: "My tickets" },
            { href: "/student/permissions/new", label: "New request" },
            { href: "/student/request-tracking", label: "Tracking" },
            { href: "/student/id", label: "My ID" },
            { href: "/student/mess/token", label: "Meal token" },
            { href: "/student/mess/reviews", label: "Reviews" },
            { href: "/student/mess/special", label: "Special" },
            { href: "/student/mess-bill", label: "Bill" },
            { href: "/student/complaints", label: "Complaints" },
            { href: "/student/anti-ragging", label: "Anti-ragging" },
            { href: "/student/notifications", label: "Notifications" },
            { href: "/student/profile", label: "Profile" },
            { href: "/student/achievements", label: "Achievements" },
            { href: "/student/activity", label: "Activity" },
            { href: "/student/calendar", label: "Calendar" },
            { href: "/student/campus-feed", label: "Campus Feed" },
            { href: "/student/role-assessment", label: "Role Assessment" },
            { href: "/student/hub", label: "Hub" },
            { href: "/student/capabilities", label: "Capabilities" },
            { href: "/student/resources", label: "Resources" },
            { href: "/student/mentor", label: "Mentor" },
            { href: "/student/guardian", label: "Guardian" },
            { href: "/student/my-passes", label: "My Passes" },
            { href: "/student/pass-application", label: "Pass Application" },
            { href: "/student/pass-profile", label: "Pass Profile" },
            { href: "/student/period-feedback", label: "Period Feedback" },
            { href: "/student/facility-feedback", label: "Facility Feedback" },
            { href: "/student/curfew-acknowledge", label: "Curfew Acknowledge" },
            { href: "/student/emergency-alert", label: "Emergency Alert" },
            { href: "/student/security-presence", label: "Security Presence" },
            { href: "/student/state", label: "State" },
            { href: "/student/parent-visits", label: "Parent Visits" },
            { href: "/student/coordinator/attendance", label: "Coordinator Attendance" },
            { href: "/student/attendance/calendar", label: "Attendance Calendar" },
            { href: "/student/attendance/condonation", label: "Condonation" },
            { href: "/student/attendance/confirm", label: "Confirm Attendance" },
            { href: "/student/attendance/eligibility", label: "Eligibility" },
            { href: "/student/attendance/history", label: "Attendance History" },
            { href: "/student/attendance/logs", label: "Attendance Logs" },
            { href: "/student/profile-security/pass-qr", label: "Pass QR" },
          ],
        },
      ];
      break;

    case "parent":
      groups = [
        {
          groupLabel: "Parent Console",
          items: [
            { href: "/guardian", label: "Today" },
            { href: "/guardian/child-status", label: "Status" },
            // Sub-pages consolidated into the guardian portal (single source
            // of truth); the /parent/* slugs still redirect to these routes
            // so deep links keep working.
            { href: "/guardian/child-attendance", label: "Attendance" },
            { href: "/guardian/child-requests", label: "Requests" },
            { href: "/guardian/movement-info", label: "Movement" },
            { href: "/guardian/request-status", label: "Passes" },
            { href: "/guardian/pass-leave-submission", label: "Submit" },
            { href: "/guardian/contact-info", label: "Settings" },
            { href: "/guardian/contact-info", label: "Contact info" },
          ],
        },
      ];
      break;

    case "guardian":
      groups = [
        {
          groupLabel: "Guardian Portal",
          items: [
            { href: "/guardian/movement-info", label: "Child Movement Tracker", icon: "Users", badge: "LIVE" },
            { href: "/guardian/movement-info", label: "Gate Movement Logs", icon: "Clock" },
            { href: "/guardian/request-status", label: "Outpass Approvals", icon: "CheckSquare" },
            { href: "/guardian/profile", label: "Profile", icon: "User" },
            { href: "/guardian/settings", label: "Settings", icon: "Settings" },
          ],
        },
        {
          groupLabel: "Campus Life",
          items: [
            { href: "/campus", label: "My Campus", icon: "Sparkles" },
          ],
        },
        {
          groupLabel: "General",
          items: [
            { href: "/profile", label: "My Profile", icon: "User" },
            { href: "/about", label: "About Campus", icon: "HelpCircle" },
          ],
        },
      ];
      break;

    case "class_teacher":
      groups = [
        {
          groupLabel: "Faculty Portal",
          items: [
            { href: "/faculty", label: "Workbench" },
            { href: "/faculty/attendance", label: "Attendance" },
            { href: "/faculty/attendance/take", label: "Take attendance" },
            { href: "/faculty/marks", label: "CIE marks" },
            { href: "/faculty/assignments", label: "Assignments" },
            { href: "/faculty/materials", label: "Materials" },
            { href: "/faculty/academics", label: "Academics" },
            { href: "/faculty/schedule", label: "Schedule" },
            { href: "/faculty/notifications", label: "Notifications" },
            { href: "/faculty/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "subject_faculty":
      groups = [
        {
          groupLabel: "Subject Faculty Console",
          items: [
            { href: "/faculty", label: "Workbench" },
            { href: "/faculty/attendance", label: "Attendance" },
            { href: "/faculty/attendance/take", label: "Take attendance" },
            { href: "/faculty/marks", label: "CIE marks" },
            { href: "/faculty/assignments", label: "Assignments" },
            { href: "/faculty/academics", label: "Academics" },
            { href: "/faculty/schedule", label: "Schedule" },
            { href: "/faculty/profile", label: "Profile" },
          ],
        },
      ];
      break;

    case "visitor":
      groups = [
        {
          groupLabel: "Visitor Portal",
          items: [
            { href: "/visitor", label: "Home" },
            { href: "/visitor/registration", label: "Registration" },
            { href: "/visitor/host-info", label: "Host info" },
            { href: "/visitor/approval-status", label: "Approval status" },
            { href: "/visitor/visit-details", label: "Visit details" },
            { href: "/visitor/checkin-out", label: "Check in/out" },
            { href: "/visitor/history", label: "History" },
          ],
        },
      ];
      break;

    case "emo":
      groups = [
        {
          groupLabel: "EMO Console",
          items: [
            { href: "/emo", label: "Today" },
            { href: "/emo/complaints", label: "Complaints" },
            { href: "/emo/profile", label: "Profile" },
          ],
        },
      ];
      break;

    default:
      groups = [
        {
          groupLabel: "Campus Portal",
          items: [
            { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" },
            { href: "/profile", label: "My Profile", icon: "User" },
            { href: "/about", label: "About Campus", icon: "HelpCircle" },
          ],
        },
      ];
  }

  // Filter out any existing "General" group that overlaps with Account group (to avoid duplicates)
  const filteredGroups = groups.filter(g => g.groupLabel !== "General" && g.groupLabel !== "General & Information" && g.groupLabel !== "General & Support");

  // The operator role uses the console shell (RoleConsole + IconRail), so the
  // Account group is intentionally omitted to keep the nav set to 5 items.
  if (roleCode === "operator") {
    return filteredGroups;
  }

  // HOD is also on the RoleConsole shell, so it skips the Account group too —
  // mirroring the operator pattern above.
  if (roleCode === "hod" || isHod) {
    return filteredGroups;
  }

  // Staff + the faculty console roles (class_teacher / subject_faculty) run on
  // the RoleConsole shell with a compact icon rail — skip the Account group so
  // the nav stays to the role's console items only. Caretaker is on the same
  // shell (grid:facilities board), so it skips Account too.
  if (
    roleCode === "staff" ||
    roleCode === "class_teacher" ||
    roleCode === "subject_faculty" ||
    roleCode === "faculty" ||
    roleCode === "caretaker" ||
    roleCode === "deputy_warden" ||
    roleCode === "hostel_manager" ||
    roleCode === "oie" ||
    roleCode === "exam_superintendent" ||
    roleCode === "supervisor" ||
    roleCode === "parent" ||
    roleCode === "exam_branch" ||
    roleCode === "mess_incharge" ||
    roleCode === "sysadmin" ||
    roleCode === "principal" ||
    roleCode === "admin" ||
    roleCode === "vice_principal" ||
    roleCode === "worker"
  ) {
    return filteredGroups;
  }

  return [...filteredGroups, accountGroup];
}

export function useNavItems(roleCode?: string) {
  const [navigation, setNavigation] = useState<NavGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const authStore = useAuthStore();
  const isHod = authStore.user?.isHod;
  const dept = authStore.user?.departmentId || "Branch";

  useEffect(() => {
    if (!roleCode) {
       
      setNavigation([]);
      setLoading(false);
      return;
    }

    const defaults = getDefaultNavigation(roleCode, isHod, dept);
    const cacheKey = `cejos-nav-${roleCode}-${isHod ? 'hod' : 'regular'}`;
    const CACHE_TTL_MS = 5 * 60 * 1000;

    if (typeof window !== "undefined") {
      try {
        const cachedStr = localStorage.getItem(cacheKey);
        if (cachedStr) {
          const parsed = JSON.parse(cachedStr);
          if (parsed.timestamp && Date.now() - parsed.timestamp < CACHE_TTL_MS && Array.isArray(parsed.data)) {
            setNavigation(parsed.data);
            setLoading(false);
            return;
          }
        }
      } catch {}
    }

    const fetchNav = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/config/navigation?role=${roleCode}`, { cache: "no-store" });
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setNavigation(json.data);
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), data: json.data }));
          } catch {}
        } else {
          setNavigation(defaults);
        }
      } catch (err) {
        console.error("Navigation fetch failed, using defaults:", err);
        setNavigation(defaults);
      } finally {
        setLoading(false);
      };
    };
    fetchNav();
  }, [roleCode, isHod, dept]);

  return { navigation, loading };
}

/** @deprecated Use useNavItems — this name collides with the view-navigation hook. */
export const useNavigation = useNavItems;
