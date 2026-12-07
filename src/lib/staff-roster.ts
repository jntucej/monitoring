// src/lib/staff-roster.ts
//
// Pure, framework-agnostic core of the leadership staff-roster endpoint
// (GET /api/staff/roster). The HTTP/DB layer (route.ts) fetches base rows,
// today's movement, and open-approval counts, then hands them to the
// functions here to map roles → 5 leadership categories, group rows, and
// aggregate the KPI strip. Kept here (not inline in the route) so the
// category mapping and grouping logic is unit-testable without a live DB.

export type LeadershipCategory =
  | "academic_exam"
  | "admin_desk"
  | "technical_lab"
  | "hostel_estate_security_library"
  | "outsourced_contract"
  | "uncategorized";

/**
 * Role-key → leadership category. The keys mirror the `users.role` CHECK
 * constraint (database/schema.sql) plus the `staff_category` sub-types that
 * the roster query passes through. Unknown roles fall back to
 * "uncategorized" at group time.
 */
export const ROLE_TO_LEADERSHIP_CATEGORY: Record<
  string,
  LeadershipCategory
> = {
  // 1. Academic & Examination
  faculty: "academic_exam",
  hod: "academic_exam",
  dean: "academic_exam",
  vice_principal: "academic_exam",
  oie: "academic_exam",
  exam_branch: "academic_exam",
  exam_superintendent: "academic_exam",
  controller_examinations: "academic_exam",
  addl_controller_academic: "academic_exam",
  addl_controller_results: "academic_exam",
  addl_controller_automation: "academic_exam",
  mess_incharge: "academic_exam",
  emo: "academic_exam",
  principal: "academic_exam",
  // 2. Administrative & Office (STAFF role = the 4-desk counter staff)
  admin: "admin_desk",
  sysadmin: "admin_desk",
  staff: "admin_desk",
  operator: "admin_desk",
  caretaker: "admin_desk",
  // 3. Technical & Lab
  lab_assistant: "technical_lab",
  // 4. Hostel, Estate, Security & Library
  chief_warden: "hostel_estate_security_library",
  deputy_warden: "hostel_estate_security_library",
  hostel_manager: "hostel_estate_security_library",
  supervisor: "hostel_estate_security_library",
  worker: "hostel_estate_security_library",
};

export const LEADERSHIP_CATEGORY_LABEL: Record<
  LeadershipCategory,
  string
> = {
  academic_exam: "Academic & Examination",
  admin_desk: "Administrative, Office & Counter",
  technical_lab: "Technical & Lab",
  hostel_estate_security_library: "Hostel, Estate, Security & Library",
  outsourced_contract: "Outsourced / Contract",
  uncategorized: "Uncategorized",
};

export const LEADERSHIP_CATEGORY_ORDER: LeadershipCategory[] = [
  "academic_exam",
  "admin_desk",
  "technical_lab",
  "hostel_estate_security_library",
  "outsourced_contract",
  "uncategorized",
];

/** A single raw roster row as the HTTP layer assembles it. */
export interface RosterInputRow {
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  designation: string | null;
  department_code: string | null;
  department_name: string | null;
  staff_category: string | null;
  first_in: string | null;
  last_out: string | null;
  last_activity_at: string | null;
  open_approvals: number;
  open_watches: number;
}

export interface RosterRow extends Omit<RosterInputRow, "role"> {
  role: string;
  leadership_category: LeadershipCategory;
  current_status: "IN" | "OUT" | "UNKNOWN";
}

export interface RosterGroup {
  category: LeadershipCategory;
  label: string;
  count: number;
  active: number;
  open_approvals: number;
  open_watches: number;
  rows: RosterRow[];
}

/** Map a single input row to a fully-annotated roster row. */
export function annotateRosterRow(input: RosterInputRow): RosterRow {
  const role = input.role || "";
  const leadership_category =
    ROLE_TO_LEADERSHIP_CATEGORY[role] ?? "uncategorized";
  const current_status: RosterRow["current_status"] =
    input.first_in && !input.last_out
      ? "IN"
      : input.first_in || input.last_out
        ? "OUT"
        : "UNKNOWN";
  return { ...input, leadership_category, current_status };
}

export interface GroupResult {
  rows: RosterRow[];
  groups: RosterGroup[];
  total: number;
  active: number;
  open_approvals: number;
  open_watches: number;
}

/**
 * Group annotated rows by leadership category (stable order from
 * LEADERSHIP_CATEGORY_ORDER) and aggregate the KPI strip. `rows` are the
 * input rows; the returned `rows` are the annotated versions.
 */
export function groupRosterRows(inputs: RosterInputRow[]): GroupResult {
  const rows = inputs.map(annotateRosterRow);

  const groups: RosterGroup[] = LEADERSHIP_CATEGORY_ORDER.map((cat) => {
    const groupRows = rows.filter((r) => r.leadership_category === cat);
    return {
      category: cat,
      label: LEADERSHIP_CATEGORY_LABEL[cat],
      count: groupRows.length,
      active: groupRows.filter((r) => r.status === "ACTIVE").length,
      open_approvals: groupRows.reduce((s, r) => s + r.open_approvals, 0),
      open_watches: groupRows.reduce((s, r) => s + r.open_watches, 0),
      rows: groupRows,
    };
  }).filter((g) => g.count > 0);

  return {
    rows,
    groups,
    total: rows.length,
    active: rows.filter((r) => r.status === "ACTIVE").length,
    open_approvals: rows.reduce((s, r) => s + r.open_approvals, 0),
    open_watches: rows.reduce((s, r) => s + r.open_watches, 0),
  };
}

/**
 * Filter grouped rows by a category key / department / role / free-text
 * search. All filters are optional; a row must satisfy every provided
 * filter. Returns the filtered groups (empty groups dropped).
 */
export function filterRoster(
  groups: RosterGroup[],
  filters: {
    category?: LeadershipCategory | string | null;
    department?: string | null;
    role?: string | null;
    search?: string | null;
  },
): RosterGroup[] {
  const q = (filters.search || "").trim().toLowerCase();
  const out = groups
    .map((g) => ({
      ...g,
      rows: g.rows.filter((r) => {
        if (filters.category && r.leadership_category !== filters.category)
          return false;
        if (
          filters.department &&
          r.department_code !== filters.department &&
          r.department_name !== filters.department
        )
          return false;
        if (filters.role && r.role !== filters.role) return false;
        if (
          q &&
          !(
            r.name.toLowerCase().includes(q) ||
            (r.designation || "").toLowerCase().includes(q) ||
            (r.role || "").toLowerCase().includes(q)
          )
        )
          return false;
        return true;
      }),
    }))
    .map((g) => ({ ...g, count: g.rows.length }));
  return out.filter((g) => g.rows.length > 0);
}
