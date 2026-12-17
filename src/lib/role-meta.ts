// src/lib/role-meta.ts
// Central, human-readable role metadata.
//
// One source of truth for:
//   - the display label of a role (student → "Student", hod → "Head of Dept")
//   - a one-line "what this role is for" description
//   - the fixed duties / what-they-manage list
//
// Used by the person profile (PersonProfileDrawer + /record/user/:id) and the
// principal operations view so every role is shown in plain language instead of
// a raw token. Roles are fixed in `roles.ts`; the duties below reflect what
// each role's own workspace actually manages. Adding a role = add its entry here
// (and the key in roles.ts + the DB CHECK migration, per roles.ts comment).

import type { Role } from "@/lib/roles";

export interface RoleMeta {
  /** Display label. */
  label: string;
  /** One-line purpose. */
  description: string;
  /** The fixed things this role manages / owns. */
  duties: string[];
}

export const ROLE_META: Record<Role, RoleMeta> = {
  operator: {
    label: "Operator",
    description: "Runs a gate station day-to-day.",
    duties: ["Gate scans", "Pass verification", "Exceptions", "Gate transactions"],
  },
  admin: {
    label: "Administrator",
    description: "System steward — full platform control.",
    duties: ["Users & roles", "System settings", "Integrations", "Audits"],
  },
  sysadmin: {
    label: "System Admin",
    description: "Top-level platform authority.",
    duties: ["All admin functions", "Security policy", "Maintenance", "Data & imports"],
  },
  supervisor: {
    label: "Supervisor",
    description: "Watches live gate activity across posts.",
    duties: ["Live gate feed", "Team posts", "Security incidents", "Shifts"],
  },
  guardian: {
    label: "Guardian",
    description: "An approved adult who can act for a student.",
    duties: ["Guardian passes", "Consent", "Pickup requests"],
  },
  parent: {
    label: "Parent",
    description: "A student's parent — views their child.",
    duties: ["Child's records", "Parent passes", "Notifications"],
  },
  hod: {
    label: "Head of Department",
    description: "Leads one academic department.",
    duties: ["Department faculty", "Classes", "Attendance", "HOD approvals"],
  },
  student: {
    label: "Student",
    description: "A learner on campus.",
    duties: ["Own attendance", "Passes & leaves", "Academics", "Profile"],
  },
  faculty: {
    label: "Faculty",
    description: "Teaches and manages classes.",
    duties: ["Teaching load", "Class attendance", "Marks", "Assignments", "Materials"],
  },
  staff: {
    label: "Staff",
    description: "Campus staff member on duty.",
    duties: ["Duty roster", "Assigned tasks", "Leaves", "Reports"],
  },
  worker: {
    label: "Worker",
    description: "On-campus operations staff.",
    duties: ["Shifts", "Duty posts", "Operations tasks"],
  },
  visitor: {
    label: "Visitor",
    description: "A registered on-campus visitor.",
    duties: ["Visitor pass", "Visit details"],
  },
  caretaker: {
    label: "Caretaker",
    description: "Manages campus upkeep & mess operations.",
    duties: ["Mess", "Facilities", "Ground upkeep", "Inventory"],
  },
  deputy_warden: {
    label: "Deputy Warden",
    description: "Assists hostel & campus security oversight.",
    duties: ["Hostel oversight", "Security escalations", "Curfew"],
  },
  hostel_manager: {
    label: "Hostel Manager",
    description: "Runs a hostel block.",
    duties: ["Hostel occupancy", "Rooms", "Curfew", "Resident records"],
  },
  principal: {
    label: "Principal",
    description: "Data owner — final authority on campus records.",
    duties: ["All approvals", "Campus operations", "Escalations", "Policies"],
  },
  vice_principal: {
    label: "Vice Principal",
    description: "Deputy to the principal; handles delegated areas.",
    duties: ["Delegated approvals", "Academic oversight", "Discipline"],
  },
  oie: {
    label: "OIE Officer",
    description: "Outreach & institutional engagement.",
    duties: ["OIE queue", "Bridge replies", "Regulations"],
  },
  exam_branch: {
    label: "Exam Branch",
    description: "Exam administration unit.",
    duties: ["Exam schedule", "Results", "Hall sheets"],
  },
  exam_superintendent: {
    label: "Exam Superintendent",
    description: "Oversees examinations end-to-end.",
    duties: ["Exam lifecycle", "Result publishing", "Held results"],
  },
  mess_incharge: {
    label: "Mess In-Charge",
    description: "Runs the mess/canteen.",
    duties: ["Mess menu", "Arrivals", "Consumption", "Violations"],
  },
  emo: {
    label: "EMO",
    description: "Environmental management officer.",
    duties: ["Sustainability metrics", "Compliance", "Reports"],
  },
  dean: {
    label: "Dean",
    description: "Senior academic leadership over one domain.",
    duties: ["Domain academic policy", "Faculty review", "Deadlines"],
  },
  chief_warden: {
    label: "Chief Warden",
    description: "Overall campus security leadership.",
    duties: ["Security posture", "Gates", "Lockdown", "Shifts"],
  },
  controller_examinations: {
    label: "Controller of Examinations",
    description: "Owns the examinations function.",
    duties: ["Exam policy", "Results", "Condonations"],
  },
  addl_controller_academic: {
    label: "Additional Controller (Academic)",
    description: "Supports academic administration.",
    duties: ["Academic records", "Schedules", "Catalogs"],
  },
  addl_controller_results: {
    label: "Additional Controller (Results)",
    description: "Supports results administration.",
    duties: ["Results", "Grades", "Certificates"],
  },
  addl_controller_automation: {
    label: "Additional Controller (Automation)",
    description: "Supports automated academic processes.",
    duties: ["Automation jobs", "Schedules", "Exports"],
  },
  // T0 statutory / advisory committees — ratify & oversee; they do not
  // operate day-to-day. Custodian stays SYSADMIN (is_super = false).
  council: {
    label: "University Council",
    description: "Statutory governing body — ratifies institutional policy.",
    duties: ["Institutional policy", "Budgets", "Statutory appointments"],
  },
  senate: {
    label: "University Senate",
    description: "Academic policy & standards body.",
    duties: ["Academic standards", "Regulations", "Curriculum policy"],
  },
  board_of_studies: {
    label: "Board of Studies (BoS)",
    description: "Reviews syllabi & academic schemes.",
    duties: ["Syllabi review", "Scheme of studies", "Course approval"],
  },
  curricular_advisory: {
    label: "Curricular Advisory Committee",
    description: "Advises on curriculum & program structure.",
    duties: ["Program structure", "Curriculum advisory", "Accreditation input"],
  },
  iqac: {
    label: "IQAC",
    description: "Internal quality assurance & accreditation.",
    duties: ["Quality audits", "NAAC/CIQAC", "Performance indicators"],
  },
  academic_audit: {
    label: "Academic Audit Committee",
    description: "Audits academic records & outcomes.",
    duties: ["Academic audits", "Outcome review", "Compliance"],
  },
  anti_ragging_committee: {
    label: "Anti-Ragging Committee",
    description: "Owns anti-ragging policy, reporting & action.",
    duties: ["Anti-ragging reports", "Case action", "Awareness drives"],
  },
  grievance_committee: {
    label: "Grievance / Redressal Committee",
    description: "Handles stakeholder grievances & redressal.",
    duties: ["Grievance intake", "Redressal", "Tracking to closure"],
  },
  timetable_committee: {
    label: "Timetable Committee",
    description: "Owns class & exam timetable construction.",
    duties: ["Class timetables", "Exam slots", "Conflicts & adjustments"],
  },
  estate_committee: {
    label: "Estate & Establishment Committee",
    description: "Oversees campus buildings, utilities & procurement.",
    duties: ["Establishment", "Procurement", "Maintenance oversight"],
  },
  learner: {
    label: "Learner (read-only)",
    description: "Read-only audience for courses, progress, and assessments.",
    duties: ["My courses", "Progress tracking", "Knowledge assessments", "Resources"],
  },
  hostel: {
    label: "Hostel",
    description: "Hostel operations (legacy role, folded into hostel_manager).",
    duties: ["Hostel records", "Occupancy"],
  },
};

/** Display label for a role string (tolerant of unknown/legacy values). */
export function roleLabel(role: string | null | undefined): string {
  if (!role) return "—";
  return ROLE_META[role as Role]?.label ?? role;
}

/** One-line description for a role. */
export function roleDescription(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_META[role as Role]?.description ?? "";
}

/** The fixed duties a role manages. */
export function roleDuties(role: string | null | undefined): string[] {
  if (!role) return [];
  return ROLE_META[role as Role]?.duties ?? [];
}