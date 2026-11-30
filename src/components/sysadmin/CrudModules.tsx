"use client";

import { useMemo, useState } from "react";
import { Grid3x3 } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { CrudModule, type CrudModuleConfig } from "@/components/sysadmin/CrudModule";

/**
 * CrudModules — the clean, responsive manage modules that replace the old
 * standalone pages. Each is a small CRUD panel (list + create/edit/delete)
 * wired to the real sysadmin write endpoints. Rendered as one "Manage"
 * workbench grid (1-col mobile / 2-col desktop), no stacked full pages.
 */
const MODULES: CrudModuleConfig[] = [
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
    rowLabel: (r) => String(r.name ?? r.gate_code),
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
    subtitle: "GET /api/analytics/webhooks (read-only)",
    listUrl: "/api/analytics/webhooks",
    columns: [{ key: "name", label: "Name" }],
    fields: [
      { key: "name", label: "Name" },
      { key: "url", label: "URL" },
    ],
    rowLabel: (r) => String(r.name ?? r.url ?? r.label),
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
    id: "actions",
    title: "Automation Actions",
    subtitle: "GET /api/sysadmin/actions (read; approve via Actions gate)",
    listUrl: "/api/sysadmin/actions",
    columns: [{ key: "title", label: "Action" }],
    fields: [{ key: "title", label: "Title" }],
    rowLabel: (r) => String(r.title ?? r.kind),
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
