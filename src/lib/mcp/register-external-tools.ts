// src/lib/mcp/register-external-tools.ts
// Populates the External Read-Only MCP Registry with approved read-only tools.
//
// Each tool wraps an existing internal read function but is independently
// registered in the EXTERNAL registry — never the internal one.
//
// RULE: Only read operations. No prepare/execute/validate/confirm tools.

import { registerExternalReadOnlyTool } from "./external-read-only-registry";
import { z } from "zod";
import { stripForbiddenFields, createScopedAuth } from "./data-isolation";
import { filterResponse } from "./response-filter";

type ToolSpec = {
  name: string;
  title: string;
  description: string;
  internalModule: string;
  internalFn: string;
};

// ── Academic domain read tools ──────────────────────────────────────────────

const ACADEMIC_TOOLS: ToolSpec[] = [
  { name: "academic.get_my_profile", title: "Get My Profile", description: "Read-only: retrieve authenticated user's profile", internalModule: "student/read-tools", internalFn: "getStudentContext" },
  { name: "academic.get_my_attendance", title: "Get My Attendance", description: "Read-only: retrieve authenticated user's attendance summary", internalModule: "student/read-tools", internalFn: "getStudentAttendanceSummary" },
  { name: "academic.get_my_results", title: "Get My Results", description: "Read-only: retrieve authenticated user's results", internalModule: "student/read-tools", internalFn: "getStudentResults" },
  { name: "academic.get_my_assignments", title: "Get My Assignments", description: "Read-only: retrieve authenticated user's assignments", internalModule: "student/read-tools", internalFn: "getStudentAssignments" },
  { name: "academic.get_my_timetable", title: "Get My Timetable", description: "Read-only: retrieve authenticated user's timetable", internalModule: "student/read-tools", internalFn: "getStudentTimetable" },
];

// ── Faculty domain read tools ────────────────────────────────────────────────

const FACULTY_TOOLS: ToolSpec[] = [
  { name: "faculty.get_my_profile", title: "Get Faculty Profile", description: "Read-only: retrieve faculty member's profile", internalModule: "faculty/read-tools", internalFn: "getFacultyContext" },
  { name: "faculty.get_my_classes", title: "Get My Classes", description: "Read-only: retrieve faculty's assigned classes", internalModule: "faculty/read-tools", internalFn: "getFacultyClasses" },
  { name: "faculty.get_my_students", title: "Get My Students", description: "Read-only: retrieve faculty's students", internalModule: "faculty/read-tools", internalFn: "getFacultyStudents" },
];

// ── Generic role read tools (context, dashboard, pending) ───────────────────

const ROLES = [
  "operator", "admin", "sysadmin", "supervisor", "guardian", "parent", "hod",
  "staff", "worker", "visitor", "learner", "caretaker", "deputy_warden",
  "hostel_manager", "principal", "vice_principal", "oie", "exam_branch",
  "exam_superintendent", "mess_incharge", "emo", "dean", "chief_warden",
  "controller_examinations", "addl_controller_academic", "addl_controller_results",
  "addl_controller_automation", "council", "senate", "board_of_studies",
  "curricular_advisory", "iqac", "academic_audit", "anti_ragging_committee",
  "grievance_committee", "timetable_committee", "estate_committee", "hostel",
];

function toPascal(role: string): string {
  return role.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
}

const ROLE_TOOLS: ToolSpec[] = ROLES.flatMap((role) => {
  const p = toPascal(role);
  return [
    { name: `${role}.get_context`, title: `${p} Context`, description: `Read-only: retrieve ${role} context`, internalModule: `${role}/read-tools`, internalFn: `get${p}Context` },
    { name: `${role}.get_dashboard`, title: `${p} Dashboard`, description: `Read-only: retrieve ${role} dashboard`, internalModule: `${role}/read-tools`, internalFn: `get${p}Dashboard` },
    { name: `${role}.get_pending`, title: `${p} Pending`, description: `Read-only: retrieve ${role} pending items`, internalModule: `${role}/read-tools`, internalFn: `get${p}Pending` },
  ];
});

const ALL_TOOLS = [...ACADEMIC_TOOLS, ...FACULTY_TOOLS, ...ROLE_TOOLS];

// ── Registration ────────────────────────────────────────────────────────────

let registered = false;

export function registerExternalReadOnlyTools(): void {
  if (registered) return;
  registered = true;

  for (const spec of ALL_TOOLS) {
    registerExternalReadOnlyTool({
      name: spec.name,
      title: spec.title,
      description: spec.description,
      // Strict schema: only allow safe query/pagination params, never identity/role/resource IDs
      inputSchema: z.object({
        limit: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
        cursor: z.string().optional(),
        search: z.string().max(200).optional(),
        page: z.number().int().min(1).optional(),
      }).strict(),
      risk: "read",
      handler: async (auth, args) => {
        // 1. Strip any client-supplied forbidden fields (identity, role, resource IDs)
        const safeArgs = stripForbiddenFields(args);
        // 2. Create scoped auth (only server-resolved fields)
        const scopedAuth = createScopedAuth(auth);
        // 3. Dynamic import to avoid loading all modules at startup
        const mod = await import(`@/lib/agent/tools/${spec.internalModule}`);
        const fn = mod[spec.internalFn];
        if (typeof fn !== "function") {
          throw new Error(`Internal function ${spec.internalFn} not found in ${spec.internalModule}`);
        }
        // 4. Call with scoped auth only — never pass client args as identity
        const rawResult = await fn(scopedAuth);
        // 5. Apply response filtering — data minimization + deny-list
        return filterResponse(spec.name, rawResult);
      },
    });
  }
}

// Auto-register on import
registerExternalReadOnlyTools();