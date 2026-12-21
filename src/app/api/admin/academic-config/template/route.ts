// src/app/api/admin/academic-config/template/route.ts
// GET /api/admin/academic-config/template?mode=all|regulations|courses|assignments
//
// Downloadable starter JSON for the unified academic configuration importer.
// The template is validated against the same rules the importer enforces, so
// an admin can download it, edit the sample values, and paste/upload it back.
// `guide` documents each section's accepted fields (snake_case and camelCase
// aliases are both accepted by the importer).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { ImportMode } from "@/server/services/academic-config-import";

const MODES: ImportMode[] = ["all", "regulations", "courses", "assignments"];

const TEMPLATE = {
  regulations: [
    {
      code: "SAMPLE_R28",
      name: "Sample Regulation 2028",
      program_code: "BTECH",
      effective_from: "2028-07-01",
      effective_to_year: 2032,
      status: "DRAFT",
      version: 1,
      description: "Draft regulation imported from JSON. Publish through the governance workflow.",
      min_credits: 20,
      max_credits: 28,
      attendance_gate_pct: 75,
      condonation_floor_pct: 65,
      target_batches_label: "2028-2032",
      rules_payload: { notes: "Free-form policy metadata" },
      policy_rules: [
        {
          policy_category: "ATTENDANCE",
          sub_category: "MINIMUM",
          rule_expression: { gte: [["attendance_pct"], 75] },
          rule_metadata: { label: "Minimum attendance" },
        },
      ],
      bindings: [
        {
          branch_code: "05",
          scope_mode: "SINGLE_BRANCH",
          assignment_mode: "AUTO",
          allocation_window_status: "DRAFT",
          target_admission_years: [2028, 2029],
          assigned_sections: ["A"],
        },
      ],
      courses: [
        {
          code: "CS801PC",
          title: "Sample Core Course",
          branch_code: "05",
          semester_number: 1,
          credits: 4,
          is_active: true,
        },
      ],
    },
  ],
  courses: [
    {
      code: "CS802PE",
      title: "Sample Elective Course",
      branch_code: "05",
      regulation_code: "SAMPLE_R28",
      semester_number: 1,
      credits: 3,
      is_active: true,
    },
  ],
  assignments: [
    {
      faculty_email: "faculty@example.edu",
      department_id: "05",
      year: 3,
      section: "A",
      subject_code: "CS801PC",
      role: "subject_faculty",
      is_active: true,
    },
  ],
};

const GUIDE = [
  {
    section: "regulations[]",
    required: ["code", "program_code", "effective_from"],
    optional: [
      "name",
      "effective_to_year",
      "status (DRAFT | ARCHIVED; ACTIVE only for already-published rows)",
      "version",
      "description",
      "min_credits",
      "max_credits",
      "attendance_gate_pct",
      "condonation_floor_pct",
      "target_batches_label",
      "cloned_from_code",
      "is_active",
      "rules_payload",
      "policy_rules[]",
      "bindings[]",
      "courses[]",
    ],
    notes:
      "policy_rules require policy_category, sub_category, rule_expression. bindings require branch_code; scope_mode is SINGLE_BRANCH | SHARED_FIRST_YEAR | OPEN_ELECTIVE_ALL. Nested courses inherit the parent regulation_code.",
  },
  {
    section: "courses[]",
    required: ["code", "title", "branch_code", "regulation_code", "semester_number"],
    optional: ["credits", "is_active"],
    notes: "semester_number is an integer 1–12; credits 0–30. Existing codes are updated in place.",
  },
  {
    section: "assignments[]",
    required: ["faculty_email or faculty_id", "class_id OR department_id + year + section", "subject_code"],
    optional: ["role (subject_faculty | assistant)", "is_active"],
    notes: "Existing active assignments with the same role are skipped; inactive/role changes are updated.",
  },
];

export const GET = withApiChain(
  async (req: NextRequest) => {
    const raw = req.nextUrl.searchParams.get("mode") ?? "all";
    if (!(MODES as string[]).includes(raw)) {
      return fail("VALIDATION", `mode must be one of ${MODES.join(", ")}`, 400);
    }
    const mode = raw as ImportMode;
    const template =
      mode === "all"
        ? TEMPLATE
        : mode === "regulations"
          ? { regulations: TEMPLATE.regulations }
          : mode === "courses"
            ? { courses: TEMPLATE.courses }
            : { assignments: TEMPLATE.assignments };

    return ok({ mode, template, guide: GUIDE });
  },
  {
    route: "/api/admin/academic-config/template",
    auth: "user",
    requiredRole: ["admin", "sysadmin"],
    rateLimit: { keyPrefix: "admin_academic_template", maxRequests: 60, windowMs: 60_000 },
  },
);
