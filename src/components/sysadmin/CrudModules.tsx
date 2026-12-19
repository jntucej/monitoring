"use client";

import { useMemo, useState } from "react";
import { Grid3x3 } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { CrudModule, type CrudModuleConfig } from "@/components/sysadmin/CrudModule";
import { SysAdminRolesHierarchyMap } from "@/components/sysadmin/SysAdminRolesHierarchyMap";
import { SysAdminControlPanel } from "@/components/sysadmin/SysAdminControlPanel";
import { GovernanceModules } from "@/components/sysadmin/SysAdminGovernanceModules";

/**
 * CrudModules — the clean, responsive manage modules that replace the old
 * standalone pages. Each is a small CRUD panel (list + create/edit/delete)
 * wired to the real sysadmin write endpoints. Rendered as one "Manage"
 * workbench grid (1-col mobile / 2-col desktop), no stacked full pages.
 */
const MODULES: CrudModuleConfig[] = [
  {
    id: "role-hierarchy",
    title: "Role Hierarchy",
    subtitle: "6-hierarchy Role DAG (polar/tree) + governance modules grid + live backend accounts",
    render: () => (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-4">
          <SysAdminRolesHierarchyMap />
          <GovernanceModules />
        </div>
        <SysAdminControlPanel />
      </div>
    ),
  },
  {
    id: "alumni",
    title: "Alumni Cohorts",
    subtitle: "GET /api/admin/alumni/overview (status cohorts + recent alumni)",
    kind: "overview",
    overviewUrl: "/api/admin/alumni/overview",
    overviewCards: [
      { key: "total", label: "Total Students" },
      { key: "active", label: "Active", tone: "good" },
      { key: "deprovisioned", label: "Deprovisioned" },
      { key: "suspended", label: "Suspended", tone: "warn" },
      { key: "locked", label: "Locked", tone: "bad" },
      { key: "graduated", label: "Graduated" },
    ],
  },
  {
    id: "config-center",
    title: "Config Center",
    subtitle: "GET /api/admin/config-center/overview (subjects + nav + flags + reasons)",
    kind: "overview",
    overviewUrl: "/api/admin/config-center/overview",
    overviewCards: [
      { key: "subjects", label: "Subjects (total/active)" },
      { key: "navigation", label: "Nav Items" },
      { key: "feature_flags", label: "Feature Flags" },
      { key: "exit_reasons", label: "Exit Reason Keys" },
      { key: "custom_reasons", label: "Custom Reason Keys" },
    ],
  },
  {
    id: "gates",
    title: "Gates",
    subtitle: "POST /api/gates · [id] PATCH/DELETE",
    listUrl: "/api/gates",
    createUrl: "/api/gates",
    patchUrl: (id) => `/api/gates/${id}`,
    deleteUrl: (id) => `/api/gates/${id}`,
    columns: [{ key: "name", label: "Gate" }],
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "location", label: "Location" },
      { key: "type", label: "Type", type: "select", options: ["main", "secondary", "emergency"] },
      { key: "audience", label: "Audience", type: "select", options: ["all", "students", "staff"] },
      { key: "isActive", label: "Active", type: "checkbox" },
    ],
    rowLabel: (r) => String(r.name ?? r.location_code),
  },
  {
    id: "departments",
    title: "Departments",
    subtitle: "POST/DELETE /api/departments",
    listUrl: "/api/departments",
    createUrl: "/api/departments",
    deleteUrl: (id) => `/api/departments?code=${encodeURIComponent(id)}`,
    columns: [{ key: "name", label: "Name" }],
    fields: [
      { key: "code", label: "Code", required: true },
      { key: "name", label: "Name", required: true },
    ],
    idKey: "code",
    rowLabel: (r) => String(r.name ?? r.code),
  },
  {
    id: "classes",
    title: "Classes",
    subtitle: "POST /api/classes",
    listUrl: "/api/classes",
    createUrl: "/api/classes",
    columns: [{ key: "name", label: "Class" }],
    fields: [
      { key: "departmentId", label: "Department (id)" },
      { key: "year", label: "Year", type: "number" },
      { key: "section", label: "Section" },
    ],
    rowLabel: (r) => String(r.title ?? r.name ?? r.code),
  },
  {
    id: "exit-reasons",
    title: "Exit Reasons",
    subtitle: "/api/config/exit-reasons",
    listUrl: "/api/config/exit-reasons",
    createUrl: "/api/config/exit-reasons",
    columns: [{ key: "code", label: "Code" }],
    fields: [
      { key: "code", label: "Code", required: true },
      { key: "name", label: "Label", required: true },
    ],
    idKey: "code",
    rowLabel: (r) => String(r.name ?? r.code),
  },
  {
    id: "subjects",
    title: "Subjects",
    subtitle: "GET /api/config/subjects (read-only)",
    listUrl: "/api/config/subjects",
    columns: [{ key: "name", label: "Subject" }],
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "code", label: "Code" },
    ],
    idKey: "code",
    rowLabel: (r) => String(r.name ?? r.code),
  },
  {
    id: "announcements",
    title: "Announcements",
    subtitle: "POST /api/admin/announcements · [id] PATCH/DELETE",
    listUrl: "/api/admin/announcements",
    createUrl: "/api/admin/announcements",
    patchUrl: (id) => `/api/admin/announcements/${id}`,
    deleteUrl: (id) => `/api/admin/announcements/${id}`,
    columns: [{ key: "title", label: "Title" }],
    fields: [
      { key: "title", label: "Title", required: true },
      { key: "body", label: "Body" },
    ],
    rowLabel: (r) => String(r.title ?? r.subject),
  },
  {
    id: "webhooks",
    title: "Webhooks",
    subtitle: "GET /api/analytics/webhooks (predictions + anomalies)",
    kind: "overview",
    overviewUrl: "/api/analytics/webhooks",
    overviewCards: [
      { key: "predictions", label: "Predictions" },
      { key: "anomalies", label: "Anomalies" },
    ],
  },
  {
    id: "staff",
    title: "Staff & Users",
    subtitle: "POST /api/users (role=staff/faculty)",
    listUrl: "/api/users?role=staff",
    createUrl: "/api/users",
    columns: [{ key: "name", label: "Name" }],
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "email", label: "Email", required: true },
      { key: "role", label: "Role", type: "select", options: ["staff", "faculty", "operator", "supervisor"] },
    ],
    rowLabel: (r) => String(r.name ?? r.email),
  },
  {
    id: "students",
    title: "Students",
    subtitle: "GET /api/students (read; import via Data & Import)",
    listUrl: "/api/students",
    columns: [{ key: "name", label: "Student" }],
    fields: [
      { key: "name", label: "Name" },
      { key: "roll", label: "Roll" },
    ],
    rowLabel: (r) => String(r.name ?? r.roll ?? r.unique_id),
  },
  {
    id: "parents",
    title: "Parents",
    subtitle: "POST /api/parents",
    listUrl: "/api/parents",
    createUrl: "/api/parents",
    columns: [{ key: "name", label: "Parent" }],
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "email", label: "Email" },
      { key: "relationship", label: "Relationship" },
    ],
    rowLabel: (r) => String(r.name ?? r.email),
  },
  {
    id: "faculty",
    title: "Faculty Assignments",
    subtitle: "POST /api/faculty-assignments",
    listUrl: "/api/faculty-assignments",
    createUrl: "/api/faculty-assignments",
    columns: [{ key: "subject_code", label: "Subject" }],
    fields: [
      { key: "faculty_id", label: "Faculty (id)" },
      { key: "class_id", label: "Class (id)" },
      { key: "subject_code", label: "Subject Code" },
      { key: "role", label: "Role", type: "select", options: ["lead", "supporting"] },
    ],
    rowLabel: (r) => String(r.subject_code ?? r.class_id ?? r.faculty_id),
  },
  {
    id: "academic",
    title: "Academic Status",
    subtitle: "POST /api/academic-status (approvals)",
    listUrl: "/api/academic-status",
    columns: [{ key: "status", label: "Status" }],
    fields: [
      { key: "user", label: "User (id)" },
      { key: "year", label: "Year", type: "number" },
      { key: "academic", label: "Academic status" },
    ],
    rowLabel: (r) => String(r.name ?? r.roll ?? r.unique_id),
  },
  {
    id: "alert-rules",
    title: "Alert Rules",
    subtitle: "POST/PATCH /api/admin/alerts/rules",
    listUrl: "/api/admin/alerts/rules",
    listItemsKey: "rules",
    createUrl: "/api/admin/alerts/rules",
    patchUrl: (id) => `/api/admin/alerts/rules/${id}`,
    columns: [{ key: "name", label: "Rule" }],
    fields: [
      { key: "name", label: "Name", required: true },
      { key: "severity", label: "Severity", type: "select", options: ["critical", "high", "medium", "low"] },
      { key: "threshold", label: "Threshold", type: "number" },
      { key: "enabled", label: "Enabled", type: "checkbox" },
    ],
    rowLabel: (r) => String(r.name ?? r.rule),
  },
  {
    id: "retention",
    title: "Retention Policies",
    subtitle: "PATCH /api/admin/retention-policies",
    listUrl: "/api/admin/retention-policies",
    columns: [{ key: "policy", label: "Policy" }],
    fields: [
      { key: "policy", label: "Policy" },
      { key: "days", label: "Retention (days)", type: "number" },
    ],
    rowLabel: (r) => String(r.policy ?? r.name),
  },
  {
    id: "access-keys",
    title: "Enrollment Codes",
    subtitle: "GET /api/admin/users/enrollment-codes (read)",
    listUrl: "/api/admin/users/enrollment-codes",
    columns: [{ key: "code", label: "Code" }],
    fields: [{ key: "code", label: "Code" }],
    rowLabel: (r) => String(r.code ?? r.id),
  },
  {
    id: "mess",
    title: "Mess",
    subtitle: "High-context: /api/sysadmin/mess/overview (days + menu items)",
    kind: "overview",
    overviewUrl: "/api/sysadmin/mess/overview",
    overviewCards: [
      { key: "days_total", label: "Recent Days" },
      { key: "menu_items_total", label: "Menu Items" },
      { key: "days", label: "Latest Days" },
    ],
  },
  {
    id: "profile",
    title: "Profile & Auth",
    subtitle: "GET /api/profile + sessions (password via /api/auth/change-password)",
    kind: "overview",
    overviewUrl: "/api/profile",
    overviewCards: [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
      { key: "role", label: "Role" },
      { key: "sessions", label: "Sessions" },
    ],
  },
  {
    id: "actions",
    title: "Automation Actions",
    subtitle: "GET /api/sysadmin/actions (read; approve via Actions gate)",
    listUrl: "/api/sysadmin/actions",
    listItemsKey: "actions",
    columns: [{ key: "title", label: "Action" }],
    fields: [{ key: "title", label: "Title" }],
    rowLabel: (r) => String(r.title ?? r.kind),
  },
  {
    id: "campus-life",
    title: "Campus Life",
    subtitle: "High-context: events + communities + achievements + consent",
    kind: "overview",
    overviewUrl: "/api/campus/events",
    overviewCards: [
      { key: "data", label: "Events" },
    ],
    rowLabel: (r) => String(r.title ?? r.name),
  },
  {
    id: "campus-events",
    title: "Campus Events",
    subtitle: "GET /api/campus/events",
    listUrl: "/api/campus/events",
    listItemsKey: "events",
    columns: [{ key: "title", label: "Event" }],
    fields: [
      { key: "title", label: "Title" },
      { key: "date", label: "Date" },
    ],
    rowLabel: (r) => String(r.title ?? r.name),
  },
  {
    id: "campus-communities",
    title: "Communities",
    subtitle: "GET /api/campus/communities",
    listUrl: "/api/campus/communities",
    columns: [{ key: "name", label: "Community" }],
    fields: [{ key: "name", label: "Name" }],
    rowLabel: (r) => String(r.name ?? r.title),
  },
  {
    id: "campus-achievements",
    title: "Achievements",
    subtitle: "GET /api/campus/achievements",
    listUrl: "/api/campus/achievements",
    columns: [{ key: "title", label: "Achievement" }],
    fields: [{ key: "title", label: "Title" }],
    rowLabel: (r) => String(r.title ?? r.name),
  },
  {
    id: "consent",
    title: "Consent",
    subtitle: "GET /api/admin/consent/stats",
    kind: "overview",
    overviewUrl: "/api/admin/consent/stats",
    overviewCards: [
      { key: "total", label: "Total" },
      { key: "granted", label: "Granted", tone: "good" },
      { key: "records", label: "Records" },
    ],
  },
  {
    id: "alumni-management",
    title: "Alumni",
    subtitle: "High-context: /api/admin/alumni/overview (lifecycle)",
    kind: "overview",
    overviewUrl: "/api/admin/alumni/overview",
    overviewCards: [
      { key: "total", label: "Total Students" },
      { key: "active", label: "Active", tone: "good" },
      { key: "graduated", label: "Graduated" },
      { key: "deprovisioned", label: "Deprovisioned", tone: "warn" },
      { key: "suspended", label: "Suspended", tone: "bad" },
      { key: "status_breakdown", label: "Breakdown" },
    ],
  },
  {
    id: "exam-day",
    title: "Exam Day",
    subtitle: "High-context: /api/exam/access (stage summary + recent)",
    kind: "overview",
    overviewUrl: "/api/exam/access",
    overviewCards: [
      { key: "stage_summary", label: "Stage Summary" },
      { key: "recent", label: "Recent Requests" },
    ],
  },
  {
    id: "config-center",
    title: "Config Center",
    subtitle: "High-context: /api/admin/config-center/overview",
    kind: "overview",
    overviewUrl: "/api/admin/config-center/overview",
    overviewCards: [
      { key: "subjects", label: "Subjects" },
      { key: "navigation", label: "Navigation" },
      { key: "feature_flags", label: "Feature Flags" },
      { key: "exit_reasons", label: "Exit Reasons" },
      { key: "custom_reasons", label: "Custom Reasons" },
    ],
  },
  {
    id: "safety",
    title: "Safety",
    subtitle: "GET /api/admin/safety/overview (gates + incidents)",
    kind: "overview",
    overviewUrl: "/api/admin/safety/overview",
    overviewCards: [
      { key: "gate_states", label: "Gate States" },
      { key: "incidents", label: "Incidents" },
      { key: "open_incidents", label: "Open Incidents", tone: "bad" },
    ],
  },
  {
    id: "runbooks",
    title: "Alert Runbooks",
    subtitle: "GET /api/admin/alerts/runbooks/overview",
    kind: "overview",
    overviewUrl: "/api/admin/alerts/runbooks/overview",
    overviewCards: [
      { key: "items", label: "Runbooks" },
    ],
  },
  {
    id: "feature-flags",
    title: "Feature Flags",
    subtitle: "GET /api/admin/platform/feature-flags/overview",
    kind: "overview",
    overviewUrl: "/api/admin/platform/feature-flags/overview",
    overviewCards: [
      { key: "items", label: "Flags" },
    ],
  },
  {
    id: "hostel-tickets",
    title: "Hostel Tickets",
    subtitle: "GET /api/admin/hostel-tickets",
    listUrl: "/api/admin/hostel-tickets",
    columns: [{ key: "title", label: "Ticket" }],
    fields: [{ key: "title", label: "Title" }],
    rowLabel: (r) => String(r.title ?? r.id),
  },
  {
    id: "bot",
    title: "Bot & Notifications",
    subtitle: "GET /api/admin/platform/notifications/overview",
    kind: "overview",
    overviewUrl: "/api/admin/platform/notifications/overview",
    overviewCards: [
      { key: "counts", label: "Counts" },
      { key: "items", label: "Recent" },
    ],
  },
  {
    id: "promotions",
    title: "Promotions",
    subtitle: "GET /api/admin/promotions/overview",
    kind: "overview",
    overviewUrl: "/api/admin/promotions/overview",
    overviewCards: [
      { key: "items", label: "Promotions" },
    ],
  },
  {
    id: "sessions",
    title: "Active Sessions",
    subtitle: "GET /api/admin/sessions",
    listUrl: "/api/admin/sessions",
    columns: [{ key: "user", label: "Session" }],
    fields: [{ key: "user", label: "User" }],
    rowLabel: (r) => String(r.user ?? r.id),
  },
];

export function CrudModules() {
  const [tab, setTab] = useState("all");
  const shown = useMemo(
    () => (tab === "all" ? MODULES : MODULES.filter((m) => m.id === tab)),
    [tab]
  );

  return (
    <WidgetBoundary name="crud-modules">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab("all")}
            className={`px-2.5 min-h-[32px] rounded-lg text-[11px] font-medium ${tab === "all" ? "bg-[var(--accent)] text-white" : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5"}`}
          >
            <Grid3x3 className="w-3.5 h-3.5 inline" /> All ({MODULES.length})
          </button>
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTab(m.id)}
              className={`px-2.5 min-h-[32px] rounded-lg text-[11px] font-medium ${tab === m.id ? "bg-[var(--accent)] text-white" : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5"}`}
            >
              {m.title}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {shown.map((m) => (
            <CrudModule key={m.id} cfg={m} />
          ))}
        </div>
      </div>
    </WidgetBoundary>
  );
}
