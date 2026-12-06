// src/lib/mock/orgData.ts
//
// In-memory organizational corpus for mock mode: positions, hierarchy
// relationships and the contact directory. Backs the universal profile
// preview, position registry, hierarchy explorer and directory so the UI
// renders with realistic data when there is no live backend.
//
// Entity IDs mirror the MOCK_USERS ids (u-admin, u-principal, …) so a
// relationship pointing at a person resolves to a real mock person.

export interface MockPosition {
  id: string;
  position_key: string;
  display_title: string;
  description: string;
  scope_type: string;
  associated_roles: string[];
  occupants: Array<{ userId: string; name: string; isOccupant: boolean; acting: boolean }>;
}

export interface MockRelationship {
  id: string;
  sourceType: "user" | "position";
  sourceId: string;
  sourceName: string | null;
  sourcePosition: string | null;
  targetType: "user" | "position";
  targetId: string;
  targetName: string | null;
  targetPosition: string | null;
  relationship:
    | "reports_to" | "supervises" | "delegates_to" | "escalates_to"
    | "coordinates_with" | "collaborates_with" | "acts_on_behalf_of" | "associated_with";
  scope_type: string;
  scope_id: string | null;
  status: "active" | "pending" | "expired";
  effective_from: string;
  effective_to: string | null;
  description: string | null;
}

// ── Position registry ──────────────────────────────────────────────────────
export const mockPositions: MockPosition[] = [
  {
    id: "pos-principal",
    position_key: "principal",
    display_title: "Principal",
    description: "Institutional academic and administrative head.",
    scope_type: "institutional",
    associated_roles: ["principal"],
    occupants: [{ userId: "u-principal", name: "Principal", isOccupant: true, acting: false }],
  },
  {
    id: "pos-vice-principal",
    position_key: "vice_principal",
    display_title: "Vice Principal",
    description: "Delegated academic and administrative responsibilities.",
    scope_type: "institutional",
    associated_roles: ["vice_principal"],
    occupants: [{ userId: "u-vice-principal", name: "Vice Principal", isOccupant: true, acting: false }],
  },
  {
    id: "pos-dean",
    position_key: "dean",
    display_title: "Dean (Academic)",
    description: "Academic leadership across departments and schools.",
    scope_type: "institutional",
    associated_roles: ["dean"],
    occupants: [{ userId: "u-dean", name: "Dean (Academic)", isOccupant: true, acting: false }],
  },
  {
    id: "pos-hod-cse",
    position_key: "hod",
    display_title: "Head of Department (CSE)",
    description: "Departmental academic leadership for Computer Science & Engineering.",
    scope_type: "department",
    associated_roles: ["hod"],
    occupants: [{ userId: "u-hod", name: "HOD CSE", isOccupant: true, acting: false }],
  },
  {
    id: "pos-ctrl-exams",
    position_key: "controller_examinations",
    display_title: "Controller of Examinations",
    description: "Examination leadership and oversight.",
    scope_type: "exam",
    associated_roles: ["controller_examinations"],
    occupants: [{ userId: "u-controller-exams", name: "Controller of Examinations", isOccupant: true, acting: false }],
  },
  {
    id: "pos-addl-results",
    position_key: "addl_controller_results",
    display_title: "Additional Controller (Results)",
    description: "Results administration, processing and publication.",
    scope_type: "exam",
    associated_roles: ["addl_controller_results"],
    occupants: [{ userId: "u-addl-results", name: "Addl. Controller (Results)", isOccupant: true, acting: false }],
  },
  {
    id: "pos-chief-warden",
    position_key: "chief_warden",
    display_title: "Chief Warden",
    description: "Hostel leadership and oversight.",
    scope_type: "hostel",
    associated_roles: ["chief_warden"],
    occupants: [{ userId: "u-chief-warden", name: "Chief Warden", isOccupant: true, acting: false }],
  },
  {
    id: "pos-hostel-manager",
    position_key: "hostel_manager",
    display_title: "Hostel Manager",
    description: "Day-to-day hostel operations and facilities.",
    scope_type: "hostel",
    associated_roles: ["hostel_manager"],
    occupants: [{ userId: "u-hostel-manager", name: "Hostel Manager", isOccupant: true, acting: false }],
  },
  {
    id: "pos-mess-incharge",
    position_key: "mess_incharge",
    display_title: "Mess In-Charge",
    description: "Mess and dining facility operations.",
    scope_type: "hostel",
    associated_roles: ["mess_incharge"],
    occupants: [{ userId: "u-mess-incharge", name: "Mess In-Charge", isOccupant: true, acting: false }],
  },
];

// ── Hierarchy relationships ────────────────────────────────────────────────
// Reporting / supervision / delegation / escalation kept as independent
// typed rows — a pair can carry several at once.
export const mockHierarchy: MockRelationship[] = [
  // principal supervises vice-principal + dean
  {
    id: "rel-1", sourceType: "user", sourceId: "u-principal", sourceName: "Principal", sourcePosition: null,
    targetType: "user", targetId: "u-vice-principal", targetName: "Vice Principal", targetPosition: null,
    relationship: "supervises", scope_type: "institutional", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
  {
    id: "rel-2", sourceType: "user", sourceId: "u-principal", sourceName: "Principal", sourcePosition: null,
    targetType: "user", targetId: "u-dean", targetName: "Dean (Academic)", targetPosition: null,
    relationship: "supervises", scope_type: "institutional", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
  // dean supervises HOD
  {
    id: "rel-3", sourceType: "user", sourceId: "u-dean", sourceName: "Dean (Academic)", sourcePosition: null,
    targetType: "user", targetId: "u-hod", targetName: "HOD CSE", targetPosition: null,
    relationship: "supervises", scope_type: "department", scope_id: "cse",
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
  // controller of exams reports to OIE position
  {
    id: "rel-4", sourceType: "user", sourceId: "u-controller-exams", sourceName: "Controller of Examinations", sourcePosition: null,
    targetType: "position", targetId: "pos-ctrl-exams", targetName: null, targetPosition: "controller_examinations",
    relationship: "associated_with", scope_type: "exam", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: "Occupancy of the Controller of Examinations office.",
  },
  {
    id: "rel-5", sourceType: "user", sourceId: "u-addl-results", sourceName: "Addl. Controller (Results)", sourcePosition: null,
    targetType: "user", targetId: "u-controller-exams", targetName: "Controller of Examinations", targetPosition: null,
    relationship: "reports_to", scope_type: "exam", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
  // chief warden supervises hostel manager
  {
    id: "rel-6", sourceType: "user", sourceId: "u-chief-warden", sourceName: "Chief Warden", sourcePosition: null,
    targetType: "user", targetId: "u-hostel-manager", targetName: "Hostel Manager", targetPosition: null,
    relationship: "supervises", scope_type: "hostel", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
  // hostel manager delegates mess to mess in-charge
  {
    id: "rel-7", sourceType: "user", sourceId: "u-hostel-manager", sourceName: "Hostel Manager", sourcePosition: null,
    targetType: "user", targetId: "u-mess-incharge", targetName: "Mess In-Charge", targetPosition: null,
    relationship: "delegates_to", scope_type: "hostel", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: "Mess & dining operations delegated to the in-charge.",
  },
  // mess in-charge escalates to chief warden
  {
    id: "rel-8", sourceType: "user", sourceId: "u-mess-incharge", sourceName: "Mess In-Charge", sourcePosition: null,
    targetType: "user", targetId: "u-chief-warden", targetName: "Chief Warden", targetPosition: null,
    relationship: "escalates_to", scope_type: "hostel", scope_id: null,
    status: "active", effective_from: "2024-01-01", effective_to: null, description: null,
  },
];

// ── Contact directory (official institutional fields only) ────────────────
export interface MockDirectoryEntry {
  userId: string;
  name: string;
  role: string;
  officialEmail: string;
  officialPhone: string | null;
  office: string | null;
  department: string | null;
  escalationContact: string | null; // userId of the escalation contact
}

export const mockDirectory: MockDirectoryEntry[] = [
  { userId: "u-principal", name: "Principal", role: "principal", officialEmail: "principal@gate.local", officialPhone: "+91-422-2310001", office: "Principal's Office, Admin Block", department: "Administration", escalationContact: null },
  { userId: "u-dean", name: "Dean (Academic)", role: "dean", officialEmail: "dean@gate.local", officialPhone: "+91-422-2310002", office: "Academic Office, Block A", department: "Academics", escalationContact: "u-principal" },
  { userId: "u-hod", name: "HOD CSE", role: "hod", officialEmail: "hod@gate.local", officialPhone: "+91-422-2310003", office: "CSE Dept Office", department: "CSE", escalationContact: "u-dean" },
  { userId: "u-faculty", name: "Dr. A. Faculty", role: "faculty", officialEmail: "faculty@gate.local", officialPhone: "+91-422-2310004", office: "CSE Dept Office", department: "CSE", escalationContact: "u-hod" },
  { userId: "u-controller-exams", name: "Controller of Examinations", role: "controller_examinations", officialEmail: "controller@gate.local", officialPhone: "+91-422-2310005", office: "OIE, Examination Cell", department: "Examinations", escalationContact: "u-principal" },
  { userId: "u-chief-warden", name: "Chief Warden", role: "chief_warden", officialEmail: "chief-warden@gate.local", officialPhone: "+91-422-2310006", office: "Hostel Office", department: "Hostels", escalationContact: "u-principal" },
  { userId: "u-mess-incharge", name: "Mess In-Charge", role: "mess_incharge", officialEmail: "mess@gate.local", officialPhone: "+91-422-2310007", office: "Mess Office, Hostel", department: "Hostels", escalationContact: "u-chief-warden" },
];
