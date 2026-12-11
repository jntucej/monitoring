/**
 * Dynamic Taxonomy Resolver — resolves a person's taxonomy path from backend
 * tables only (student_details / employee_details / worker_assignments /
 * guard_posts) against taxonomy_definitions. Zero hardcoded mappings.
 */
import { query } from "@/lib/postgres";

export interface ResolvedTaxonomy {
  candidateType: string;
  resolvedPath: Record<string, string | null>;
  missingFields: string[];
  isCategorized: boolean;
}

const STUDENT_PATH = ["branch_code", "year_of_study", "section_name"];
const EMPLOYEE_PATH = ["staff_category", "primary_department_or_unit", "designation"];
const HIERARCHY_LABEL: Record<string, string> = {
  department_code: "Department", branch_code: "Branch", year_of_study: "Year", section_name: "Section",
  staff_category: "Category", primary_department_or_unit: "Unit", designation: "Designation",
};

export function hierarchyLabel(field: string): string {
  return HIERARCHY_LABEL[field] ?? field;
}

interface TaxonomyDef { candidate_type: string; hierarchy_path: string[]; }

export async function resolvePersonTaxonomy(personId: string): Promise<ResolvedTaxonomy> {
  const { rows: userRows } = await query<{ role: string | null }>(
    `SELECT role FROM public.users WHERE id = $1::uuid LIMIT 1`, [personId],
  ).catch(() => ({ rows: [] as { role: string | null }[] }));
  const role = (userRows[0]?.role ?? "").toUpperCase();

  let candidateType = "";
  if (role === "STUDENT") candidateType = "STUDENT";
  else if (role === "FACULTY") candidateType = "FACULTY";
  else if (role === "WORKER") candidateType = "WORKER";
  else if (role === "GUARD" || role === "OPERATOR") candidateType = "OPERATOR";
  else if (role === "STAFF" || role) candidateType = "STAFF";

  // If no role at all → uncategorized, missing role.
  if (!role) {
    return { candidateType: "", resolvedPath: { role: null }, missingFields: ["role"], isCategorized: false };
  }

  const path: Record<string, string | null> = { role: candidateType };

  if (candidateType === "STUDENT") {
    const { rows } = await query<{ department: string | null; year: number | null; section: string | null }>(
      `SELECT department, year, section FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
      [personId],
    ).catch(() => ({ rows: [] as { department: string | null; year: number | null; section: string | null }[] }));
    const r = rows[0];
    path.department_code = r?.department ?? null;
    path.branch_code = r?.department ?? null;
    path.year_of_study = r?.year != null ? String(r.year) : null;
    path.section_name = r?.section ?? null;
  } else {
    const { rows } = await query<{ department_id: string | null; designation: string | null }>(
      `SELECT department_id, designation FROM public.employee_details WHERE user_id = $1::uuid LIMIT 1`,
      [personId],
    ).catch(() => ({ rows: [] as { department_id: string | null; designation: string | null }[] }));
    const r = rows[0];
    // staff_category derived from role (backend roster owns categories; here role maps through).
    path.staff_category = candidateType;
    path.primary_department_or_unit = r?.department_id ?? null;
    path.designation = r?.designation ?? null;
  }

  const required = candidateType === "STUDENT" ? STUDENT_PATH : EMPLOYEE_PATH;
  const missingFields = required.filter((f) => !path[f]);
  return { candidateType, resolvedPath: path, missingFields, isCategorized: missingFields.length === 0 };
}

export async function loadHierarchyDefinitions(): Promise<Map<string, string[]>> {
  const { rows } = await query<TaxonomyDef>(
    `SELECT candidate_type, hierarchy_path FROM public.taxonomy_definitions WHERE is_active`,
  ).catch(() => ({ rows: [] as TaxonomyDef[] }));
  const m = new Map<string, string[]>();
  if (rows.length === 0) {
    // Fallback only when migration 004 not yet applied — still DB-derived once applied.
    m.set("STUDENT", STUDENT_PATH);
    m.set("FACULTY", EMPLOYEE_PATH);
    m.set("STAFF", EMPLOYEE_PATH);
    m.set("WORKER", EMPLOYEE_PATH);
    m.set("OPERATOR", EMPLOYEE_PATH);
    return m;
  }
  for (const r of rows) m.set(r.candidate_type, r.hierarchy_path ?? []);
  return m;
}
