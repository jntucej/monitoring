import { COLLEGE } from "@/lib/college-config";

export const PAGE_META: Record<string, { title: string; description?: string }> = {
  "/admin": { title: "Admin Overview", description: "Campus dashboard and live telemetry" },
  "/admin/attendance": { title: "Attendance", description: "Student and staff attendance records" },
  "/admin/alerts": { title: "Alerts", description: "System alerts and notifications" },
  "/admin/exceptions": { title: "Scan Exceptions", description: "Today's flagged, denied, manual, and corrected gate scans across all gates" },
  "/admin/analytics": { title: "Analytics", description: "Occupancy trends and analytics" },
  "/admin/analytics/advanced": { title: "Advanced Analytics", description: "Deep-dive analytics and reporting" },
  "/admin/analytics/predictive": { title: "Predictive Analytics", description: "AI-powered predictions and forecasting" },
  "/admin/analytics/users": { title: "User Analytics", description: "User engagement and behavior metrics" },
  "/admin/announcements": { title: "Announcements", description: "Campus announcements and broadcasts" },
  "/admin/faculty": { title: "Faculty", description: "Faculty management and attendance" },
  "/admin/gates": { title: "Gates", description: "Gate hardware and status management" },
  "/admin/gates/schedule": { title: "Gate Schedules", description: "Gate access schedules and rules" },
  "/admin/health": { title: "System Health", description: "System health and operations monitoring" },
  "/admin/occupancy": { title: "Occupancy", description: "Live occupancy and density monitoring" },
  "/admin/overview": { title: "Overview", description: "Campus overview and module access" },
  "/admin/reports": { title: "Reports", description: "Generate and export reports" },
  "/admin/settings": { title: "Settings", description: "System settings and configuration" },
  "/admin/staff": { title: "Staff", description: "Staff management and oversight" },
  "/admin/students": { title: "Students", description: "Student roster and management" },
  "/admin/support": { title: "Support", description: "Support desk and ticket triage" },
  "/admin/sustainability": { title: "Sustainability", description: "Green IT and sustainability metrics" },
  "/admin/users": { title: "Users", description: "User accounts and roles management" },
  "/admin/workers": { title: "Workers", description: "Worker shift tracking and management" },
  "/admin/mess": { title: "Mess Configuration", description: "Mess menu items, meal days and analytics" },
  "/mess": { title: "Mess Incharge Dashboard", description: "Live mess counts, arrivals and token management" },
  "/mess/scan": { title: "Mess Token Scanner", description: "Scan or enter mess tokens to serve meals" },
  "/sysadmin": { title: "SysAdmin Control Panel", description: "System administration and governance" },
  "/sysadmin/access": { title: "Access Control", description: "IP allowlist and access management" },
  "/sysadmin/alerts/rules": { title: "Alert Rules", description: "Configure alert rules and thresholds" },
  "/sysadmin/audit": { title: "Audit Logs", description: "System audit trail and telemetry" },
  "/sysadmin/backup": { title: "Backup", description: "Database backup and restore operations" },
  "/sysadmin/backup-maintenance": { title: "Backup & Maintenance", description: "Hardware backup, storage devices, restic snapshots, and autonomous maintenance" },
  "/sysadmin/compliance": { title: "Compliance", description: "Data compliance and retention policies" },
  "/sysadmin/actions": { title: "Automation Actions", description: "Approval gate for automated and operator actions" },
  "/sysadmin/data": { title: "Data Management", description: "Data export, anonymization, and compliance" },
  "/sysadmin/departments": { title: "Departments", description: "Department and HOD management" },
  "/sysadmin/exit-reasons": { title: "Exit Reasons", description: "Exit reason and outpass configuration" },
  "/sysadmin/health": { title: "System Health", description: "Infrastructure health monitoring" },
  "/sysadmin/infrastructure": { title: "Infrastructure", description: "Infrastructure monitoring and scaling" },
  "/sysadmin/integrations": { title: "Integrations", description: "Third-party integration management" },
  "/sysadmin/jobs": { title: "Background Jobs", description: "Scheduled jobs and cron management" },
  "/sysadmin/navigation": { title: "Navigation Editor", description: "Dynamic sidebar navigation configuration" },
  "/sysadmin/people": { title: "People Management", description: "User provisioning and lifecycle" },
  "/sysadmin/promotions": { title: "Promotions", description: "Role promotions and approvals" },
  "/sysadmin/roles": { title: "Roles & Permissions", description: "Role registry and permission matrix" },
  "/sysadmin/s5-power-schedule": { title: "S5 Power Schedule", description: "Nightly auto power-off and RTC wake schedule" },
  "/sysadmin/safety": { title: "Safety", description: "Security status and zero-trust policies" },
  "/sysadmin/scheduling": { title: "Smart Scheduling", description: "AI-powered scheduling suggestions" },
  "/sysadmin/security": { title: "Security", description: "Zero-trust security and IP policies" },
  "/sysadmin/sessions": { title: "Sessions", description: "Active session management" },
  "/sysadmin/staff": { title: "Staff", description: "Staff accounts and oversight" },
  "/sysadmin/students": { title: "Students", description: "Student accounts and lifecycle" },
  "/sysadmin/bot": { title: "Telegram Bot (retired)", description: "Redirects to /sysadmin/agent-command-center (Telegram Gateway tab)" },
  "/sysadmin/parents": { title: "Parents & Guardians", description: "Parent accounts and guardian links" },
  "/sysadmin/system": { title: "System", description: "System configuration and monitoring" },
  "/gate/[gateId]": { title: "Gate Terminal", description: "Gate scanner desk and operations" },
  "/faculty": { title: "Faculty Dashboard", description: "Faculty attendance and approvals" },
  "/hod": { title: "HOD Dashboard", description: "Department head approvals and reports" },
  "/principal": { title: "Principal Command Center", description: "Campus command center: occupancy, alerts and pending passes" },
  "/principal/people/attendance": { title: "Institutional Attendance", description: "Staff attendance summary and breakdown" },
  "/principal/operations/gates": { title: "Gate Activity Overview", description: "Live gate presence and gate-level activity" },
  "/principal/people/departments": { title: "Department Performance", description: "Per-department student population and performance" },
  "/principal/operations/incidents": { title: "Incident Oversight", description: "Open campus incidents sorted by severity" },
  "/principal/governance/reports": { title: "Institutional Reports", description: "Institutional summary reports and analytics" },
  "/principal/approvals": { title: "Approvals and Decisions", description: "Pending approvals at the principal stage" },
  "/principal/governance/audit": { title: "Audit and Compliance", description: "Audit trail and compliance summary" },
  "/operator": { title: "Gate Operator", description: "Gate scanner desk operations" },
  "/supervisor": { title: "Supervisor Dashboard", description: "Supervisor approvals and curfew roster" },
  "/student": { title: "Student Dashboard", description: "Digital ID, gate pass, and scan logs" },
  "/student/history": { title: "Scan History", description: "Personal gate movement logs" },
  "/student/id": { title: "Digital ID", description: "Digital ID card and QR code" },
  "/student/passes": { title: "Outpass Requests", description: "Gate pass requests and approvals" },
  "/student/profile": { title: "Profile", description: "Student profile and settings" },
  "/guardian": { title: "Guardian Portal", description: "Child movement tracker" },
  "/guardian/movement-info": { title: "Gate Movement", description: "Child gate movement logs" },
  "/guardian/request-status": { title: "Outpass Approvals", description: "Outpass requests and approvals" },
  "/guardian/contact-info": { title: "Settings", description: "Parent notification preferences" },
  "/visitor": { title: "Visitor Portal", description: "Visitor check-in and management" },
  "/forbidden": { title: "Access Denied", description: "Insufficient permissions" },
  "/help": { title: "Help Center", description: "Documentation and support" },
  "/login": { title: "Login", description: "Sign in to Gate Monitor" },
  "/login/[role]": { title: "Login", description: "Role-based sign in" },
  "/profile": { title: "Profile", description: "User profile and settings" },
  "/settings": { title: "Settings", description: "Account and notification settings" },
  "/settings/notifications": { title: "Notifications", description: "Notification preferences" },
  "/settings/password": { title: "Password", description: "Change password and PIN" },
  "/about": { title: "About Campus", description: "College information" },
  "/support": { title: "Support", description: "Help and support desk" },
  "/metrics": { title: "Metrics", description: "System metrics and Prometheus endpoint" },
  "/health": { title: "Health", description: "System health check" },
};

export function metaFor(path: string): { title: string; description: string } {
  if (PAGE_META[path])
    return {
      title: PAGE_META[path].title,
      description: PAGE_META[path].description ?? `${COLLEGE.officialName} campus portal.`,
    };

  // Fallback: derive a human-readable title from the last path segment so
  // every route gets a sensible document.title even if it isn't in the map.
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0)
    return { title: COLLEGE.shortName, description: `${COLLEGE.officialName} campus portal.` };

  const last = parts[parts.length - 1];
  const label = last
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const roleLabel = parts[0]
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const title = parts.length === 1 ? label : `${label} · ${roleLabel}`;
  return {
    title: `${title} · ${COLLEGE.shortName}`,
    description: `${title} — ${COLLEGE.officialName} campus portal.`,
  };
}