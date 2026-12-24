import type { Role } from "./roles";
import type { FlagLevel } from "./permission-model";

export type UUID = string & { readonly __brand: unique symbol };
export type RollNumber = string & { readonly __brand: unique symbol };

export { Role };

export type AccountStatus = "ACTIVE" | "LOCKED" | "SUSPENDED" | "DISABLED" | "DEPROVISIONED";

/** Code-of-conduct flag level — extends AccountStatus with graduated accountability.
 *  "clear" = no active flag. "watch" = minor violation. "probation" = dual approval.
 *  "suspended" = cannot act. "banned" = fully blocked. */
export type { FlagLevel };

export type WorkflowType = "hostel" | "exam" | "memo" | "staff_leave" | "lab_access";

export type PermissionStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "COMPLETED" | "ESCALATED";

export type PersonType =
  | "student"
  | "faculty"
  | "staff"
  | "worker"
  | "visitor"
  | "parent"
  | "guardian"
  | "hod"
  | "principal"
  | "operator"
  | "admin"
  | "sysadmin";

export interface StudentDetails {
  personId: string;
  roll: string;
  year?: number;
  section?: string;
  batch?: string;
  /** @deprecated use guardianId */
  parentId?: string;
  /** Guardian (parent/ward caretaker) user id */
  guardianId?: string;
  studentType?: StudentType;
  /**
   * Live entry-type selection for the hostel-permission flow
   * (student_details.current_entry_type). Populated at each IN scan via
   * POST /api/operator/entry-type; read on OUT scans to enforce scope.
   */
  currentEntryType?: "hosteller" | "day_scholar" | null;
  course?: string;
  fatherName?: string;
  landlineNumber?: string;
  hostelBlock?: string;
  roomNumber?: string;
  hostelCurfewTime?: string;
  gender?: "male" | "female";
  wardenId?: string;
  /** Graduation flag — student_details.completed (TRUE when graduated). */
  completed?: boolean;
  /** ISO timestamp when the student was marked graduated. */
  completedAt?: string;
  /* ── Academic & Personal (extended student_details) ─────────────── */
  department?: string;
  branch?: string;
  semester?: string;
  regulation?: string;
  admissionDate?: string;
  admissionCategory?: string;
  eamcetHtNo?: string;
  eamcetEcetRank?: string;
  htNo?: string;
  studentName?: string;
  identificationMarks1?: string;
  identificationMarks2?: string;
  mobile?: string;
  email?: string;
  bloodGroup?: string;
  nationality?: string;
  religion?: string;
  caste?: string;
  subcaste?: string;
  phStatus?: string;
  dob?: string;
  fatherGuardianName?: string;
  motherName?: string;
  parentMobile?: string;
  parentEmail?: string;
  fatherOccupation?: string;
  incomePerAnnum?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
}

export type StaffCategory =
  | "teaching_faculty"
  | "assistant_professor"
  | "associate_professor"
  | "professor"
  | "hod"
  | "lab_assistant"
  | "office_staff"
  | "support_staff"
  | "security"
  | "maintenance"
  | "canteen"
  | "driver"
  | "other";

export const STAFF_REGISTER_A: StaffCategory[] = [
  "teaching_faculty",
  "assistant_professor",
  "associate_professor",
  "professor",
  "hod",
];

export const STAFF_REGISTER_B: StaffCategory[] = [
  "lab_assistant",
  "office_staff",
  "support_staff",
  "security",
  "maintenance",
  "canteen",
  "driver",
  "other",
];

export interface EmployeeDetails {
  personId: string;
  employeeId: string;
  designation?: string;
  joiningDate?: string;
  isHod?: boolean;
  departmentId?: string;
  staffCategory?: StaffCategory;
}

export interface VisitorLog {
  id: string;
  personId: string;
  checkInAt: string;
  checkOutAt?: string;
  hostPersonId?: string;
  purpose?: string;
  status: "active" | "completed";
}

export interface Person {
  id: string;
  uniqueId: string;
  fullName: string;
  personType: PersonType;
  role?: Role | string;
  department?: string;
  designation?: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
  qrCode?: string;
  idValidUntil?: string;
  status: string;
  visitorHost?: string;
  visitorPurpose?: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  createdAt?: string;
  updatedAt?: string;
  /** True when a thumbprint (biometric) is registered for this person */
  thumbprintHash?: string;
  hasThumbprint?: boolean;
  thumbprintVerifiedAt?: string;
  /** Administrative flag status: null | "NONE" | "FLAGGED" | "SUSPENDED" */
  flagStatus?: string | null;
  /** Code-of-conduct flag level (from conduct_flags table). */
  conductFlag?: FlagLevel;
  conductFlagReason?: string;
  conductFlagExpiresAt?: string;
  // Related details if loaded
  studentDetails?: StudentDetails;
  employeeDetails?: EmployeeDetails;
  // Backwards compatibility aliases/flattened fields
  roll?: string;
  name?: string;
  photo?: string;
  year?: number;
  section?: string;
  batch?: string;
  course?: string;
  parentName?: string;
  parentPhone?: string;
  parentId?: string;
  guardianId?: string;
  studentType?: StudentType;
  gender?: "male" | "female";
  hostelBlock?: string;
  roomNumber?: string;
  hostelCurfewTime?: string;
  /**
   * P0: split residential status from campus presence.
   *
   * `residentialProfile` — WHERE this person lives (hostel or day scholar).
   *   This drives hostel-specific features (curfew, leave, mess, occupancy).
   *   It is a STABLE attribute that changes only on a residential-status edit.
   *
   * `campusPresence` — WHERE this person is RIGHT NOW (in/out/unknown).
   *   This is a LIVE state that changes on every gate scan.
   *   It is NEVER used as a proxy for residential status.
   *
   * Before this split, `currentEntryType` (residential) and `campusStatus`
   * (presence) were conflated: a day scholar who was OUT campus was
   * incorrectly treated as "not on campus" in hostel-leave logic. Now the
   * two are separate fields with distinct consumers.
   */
  residentialProfile?: ResidentialProfile;
  campusPresence?: CampusPresence;
  /**
   * Live entry-type selection for the hostel-permission flow. Mirrors
   * `studentDetails.currentEntryType`; sourced from
   * student_details.current_entry_type on the persons lookup.
   * (Retained for backwards compat alongside the new residentialProfile.)
   */
  currentEntryType?: "hosteller" | "day_scholar" | null;
  /** Graduation flag — true when the student has completed the programme. */
  completed?: boolean;
  /** ISO timestamp when the student was marked graduated. */
  completedAt?: string;
  wardenId?: string;
}

/**
 * P0: where the person lives. Derived from student_details.student_type
 * (HM/HF = hosteller, DM/DF = day_scholar). Stable; changes on edit.
 */
export interface ResidentialProfile {
  type: "hosteller" | "day_scholar" | "n_a";
  /** hostel block, when type === "hosteller". */
  hostelBlock?: string | null;
  /** hostel room, when type === "hosteller". */
  roomNumber?: string | null;
  /** when the residential status became effective (ISO). */
  effectiveFrom?: string | null;
  /** when it will end (e.g. end of semester). null = indefinite. */
  effectiveUntil?: string | null;
}

/**
 * P0: where the person is RIGHT NOW. Live state; changes on every gate scan.
 * NEVER used as a proxy for residential status.
 */
export type CampusPresence = "in_campus" | "out_campus" | "unknown";

// Keep Student interface for backwards compatibility (extends/aliases Person)
export type Student = Person;

export interface User {
  id: string;
  /** Fixed identifying detail (roll / employee id / phone) for lookup */
  uniqueId?: string;
  /** Friendly unique login handle */
  handle?: string;
  /** Active session token for single-device verification */
  currentSessionToken?: string;
  name: string;
  role: Role;
  roles?: Role[];
  gateId?: string;
  employeeId?: string;
  email?: string;
  phone?: string;
  /** @deprecated use guardianId */
  parentId?: string;
  /** Guardian (parent/ward caretaker) links to student_details.guardian_id */
  guardianId?: string;
  supervisedGates?: string[];
  assignedHostel?: string;
  isHod?: boolean;
  departmentId?: string;
  photoUrl?: string;
  avatarUrl?: string;
  identifier?: string;
  passwordHash?: string;
  canViewGender?: string[];
  status: AccountStatus;
  personType?: PersonType;
  /** Joined student_details row (present when fetched with student_details(*)) */
  studentDetails?: StudentDetails;
  /** Joined employee_details row (present when fetched with employee_details(*)) */
  employeeDetails?: EmployeeDetails;
  /** bcrypt hash of user's thumbprint/biometric signature (never raw) */
  thumbprintHash?: string;
  /** When thumbprint was last registered */
  thumbprintVerifiedAt?: string;
  /** Kiosk default operator flag (sysadmin/designated) */
  isKioskDefault?: boolean;
  /** Login identifier used by password login */
  loginIdentifier?: string;
}

export type ExitReason =
  | "Regular" | "Leave" | "Outing" | "Emergency"          // legacy
  | "Home Out" | "Day Out" | "Weekend Outing"                // legacy labels
  | "Daily Outing" | "Day Pass" | "Home In"                // new labels
  | "Special Leave" | "Day Scholar Out"                     // hostel-permission additions
  | "daily_outing" | "home_in" | "home_out" | "day_pass"   // canonical codes
  | "emergency" | "special_leave" | "day_scholar_out";     // hostel-permission canonical codes

/** Canonical exit-reason codes the config table is keyed on. */
export type ReasonCode =
  | "daily_outing" | "home_in" | "home_out" | "day_pass"
  | "emergency" | "special_leave" | "day_scholar_out";

// ---- Operator dashboard: category breakdown & outing tracking -------------
export type PersonCategoryKey =
  | "hostellers"
  | "dayscholars"
  | "facultyStaff"
  | "authorities"
  | "visitors"
  | "others";

export interface CategoryStat {
  /** People currently inside campus right now */
  inside: number;
  /** IN scans today */
  inToday: number;
  /** OUT scans today */
  outToday: number;
}

export type CategoryBreakdown = Record<PersonCategoryKey, CategoryStat>;

/** A person currently out on a no-permission short outing ("Day Out"). */
export interface OutingEntry {
  userId: string;
  name: string;
  roll: string;
  category: PersonCategoryKey;
  reason: string | null;
  outAt: string;
  minutesGone: number;
  limitMinutes: number;
  overdue: boolean;
}


export type StudentType = "HM" | "HF" | "DM" | "DF";

export type ScanDirection = "IN" | "OUT";

/**
 * P0: the direction the system *infers* for a person at the gate.
 *
 * "RECONCILIATION_REQUIRED" is emitted instead of guessing when the
 * last-known state is unreliable:
 *   - no scan history exists for this person (stale profile / first scan)
 *   - the most recent scan is older than the reconciliation threshold
 *     (simultaneous scans at two gates, or a stale/corrupt state)
 *
 * The gate scan handler routes this to the existing operator exception
 * queue (Supervisor review) rather than blindly choosing IN or OUT.
 */
export type InferredDirection = "IN" | "OUT" | "RECONCILIATION_REQUIRED";

/** If the last scan is older than this, the direction is unreliable. */
export const RECONCILIATION_STALE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface Scan {
  id: string;
  roll: string; // unique_id / roll
  uniqueId: string;
  name: string;
  personType: PersonType;
  department?: string;
  year?: number;
  direction: ScanDirection;
  reason?: ExitReason;
  gateId: string;
  locationName: string;
  operatorId: string;
  operatorName: string;
  timestamp: string;
  isManual: boolean;
  isCorrection: boolean;
  originalScanId?: string;
  personId?: string;
  student_photo?: string;
}

export type ScanLog = Scan;

/**
 * One row of the `daily_stats` table.
 * Tracking per-day entries/exits per gate; rolls to a fresh row at midnight
 * (new date), so historical days persist while today's counters start at 0.
 */
export interface DailyGateStats {
  date: string; // YYYY-MM-DD
  gateId: string;
  locationCode?: string;
  entries: number;
  exits: number;
  peakHour?: number;
  peakCount?: number;
  onCampusLast?: number;
  updatedAt?: string;
}

export interface GatePass {
  id: string;
  roll: string;
  studentName: string;
  department: string;
  reason: ExitReason;
  from: string;
  to: string;
  description?: string;
  requestedById: string;
  requestedByName: string;
  requestedAt: string;
  parentStatus: GatePassStatus;
  adminStatus: GatePassStatus;
  finalStatus: GatePassStatus;
  parentComment?: string;
  adminComment?: string;
  parentApproverId?: string;
  adminApproverId?: string;
  qrCode: string;
}

export type GatePassStatus = "PENDING" | "APPROVED" | "REJECTED" | "APPROVED_PARENT" | "APPROVED_ADMIN" | "COMPLETED" | "EXPIRED" | "CANCELLED";

export interface Alert {
  id: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  gateId?: string;
  studentRoll?: string;
  timestamp: string;
  resolved: boolean;
  /** Minimum role tier required to see this alert (0 = all roles). */
  minTier?: number;
  /** Restrict visibility to these roles; undefined = all roles. */
  visibleToRoles?: string[];
  /** Workflow lifecycle; absent on legacy rows = 'open' unless resolved. */
  status?: AlertStatus;
  resolvedAt?: string;
  resolvedBy?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  assignedTo?: string;
  assignedToName?: string;
  assignedAt?: string;
  escalationLevel?: number;
  resolutionNote?: string;
  dismissed?: boolean;
  dismissedBy?: string;
  dismissedAt?: string;
}

export type AlertSeverity = "low" | "medium" | "high" | "critical";

export type AlertStatus =
  | "open"
  | "acknowledged"
  | "assigned"
  | "investigating"
  | "resolved"
  | "closed"
  | "dismissed";

export interface AuditEntry {
  id: string;
  action: string;
  userId: string;
  userName: string;
  role: Role;
  timestamp: string;
  details: string;
  gateId?: string;
}

export interface Department {
  code: string;
  name: string;
  hod: string;
}

export type DepartmentCode = string;

  export interface Gate {
  id: string;
  locationCode?: string;
  name: string;
  location: string;
  type: string;
  isActive: boolean;
  /** Live operational status: true when the gate has an active operator
   *  session or recent scan traffic. Falls back to isActive when unknown. */
  isOnline?: boolean;
  latitude?: number;
  longitude?: number;
  allowedRadiusMeters?: number;
}

// Issue issue-398: include the PersonType in the stats object so consumers get
// type safety when iterating Object.entries(personTypeBreakdown). The type
// field duplicates the Record key but enables typed destructuring without
// a manual cast.
export interface PersonTypeStats {
  type?: PersonType; // optional for back-compat with existing callers
  total: number;
  onCampus: number;
  inToday: number;
  outToday: number;
  attendanceRate?: number;
}

// Keyed breakdown with each value carrying its own type tag
export type PersonTypeBreakdown = {
  [K in PersonType]: PersonTypeStats & { type: K };
};

export interface CampusStatusCardConfig {
  type: PersonType;
  label: string;
  icon: string;
  color: string;
  stats: PersonTypeStats;
  href: string;
  footer: string;
}

export interface DashboardData {
  onCampus: number;
  todayIn: number;
  todayOut: number;
  totalScans: number;
  activeAlerts: number;
  trendOnCampus: string;
  trendOut: string;
  trendScans: string;
  locations: Array<Gate & { currentScanCount: number; lastScan: Scan | null }>;
  activityFeed: Scan[];
  deptBreakdown: Array<{
    dept: string;
    deptCode: DepartmentCode;
    in: number;
    out: number;
    pct: number;
  }>;
  personTypeBreakdown: Record<PersonType, PersonTypeStats>;
  alerts: Alert[];
  gatePasses: GatePass[];
  facultyMetrics?: {
    totalFaculty: number;
    onCampus: number;
    inToday: number;
    outToday: number;
    attendancePercentage: number;
  };
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  code?: string;
}

export interface ExitReasonConfig {
  code: ExitReason;
  name: string;
  description: string;
  applicableTo: StudentType[];
  maxDurationHours?: number;
  requiresApproval: boolean;
  approvalBy?: "principal" | "faculty" | "admin" | "none";
  parentNotification: "silent" | "push" | "sms" | "urgent";
  autoApproveTimeRange?: string;
}

export const DEPARTMENT_CODES: Record<string, string> = {
  "02": "EEE",
  "03": "MECH",
  "04": "ECE",
  "05": "CSE",
  "12": "IT",
};

export const DEPARTMENT_CODE_TO_NAME: Record<string, string> = {
  "02": "Electrical & Electronics Engineering",
  "03": "Mechanical Engineering",
  "04": "Electronics & Communication Engineering",
  "05": "Computer Science & Engineering",
  "12": "Information Technology",
};

export interface HeatmapDay {
  date: string; // YYYY-MM-DD
  dayLabel: string; // e.g. "Mon, Oct 12"
  status: "ON_TIME" | "LATE" | "ABSENT" | "WEEKEND" | "INSIDE";
  inTime?: string | null;
  outTime?: string | null;
  hours?: number;
}

export interface MovementLogEntry {
  id: string;
  timestamp: string;
  direction: "IN" | "OUT";
  gate: string;
}

export interface FacultyMemberAttendance {
  id: string;
  uniqueId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  status: "INSIDE" | "OUTSIDE" | "ABSENT";
  firstInTime: string | null;
  lastOutTime: string | null;
  punctualityStatus: "ON_TIME" | "LATE" | "NOT_CHECKED_IN";
  // Issue issue-396: store minutes as a number — format at the view layer.
  // The old string (e.g. "5h 30m") can't be sorted or summed.
  totalMinutesToday?: number;
  totalHoursToday?: string;
  gateLocation: string | null;
  attendanceRate?: number;
  monthlyStats?: {
    presentDays: number;
    lateDays: number;
    absentDays: number;
    avgHoursPerDay: number;
  };
  attendanceHeatmap?: HeatmapDay[];
  recentLogs?: MovementLogEntry[];
}

export interface DepartmentAttendanceSummary {
  department: string;
  totalFaculty: number;
  presentToday: number;
  currentlyInside: number;
  onTimeToday?: number;
  lateToday?: number;
  attendanceRate: number;
  // Issue issue-396: minutes as number (was avgHoursToday: string)
  avgMinutesToday?: number;
  avgHoursToday?: string;
  presentCount?: number;
  insideCount?: number;
  outsideCount?: number;
}

/* ── Mess Food Preference System ─────────────────────────────────────────── */

/** Meal-day row from /api/mess/days. */
export interface MessDay {
  id: string;
  mealDate: string;
  dayType?: string;
  windowOpens?: string;
  windowCloses?: string;
  /** Menu item ids attached to this meal day. */
  itemIds?: string[];
}

/** Menu catalog row from /api/mess/menu-items. */
export interface MessMenuItem {
  id: string;
  code: string;
  label: string;
  isPrimary: boolean;
  sortOrder: number;
}

/** Arrival row from /api/mess/arrivals?dayId=. */
export interface MessArrival {
  userId: string;
  roll?: string;
  name?: string;
  primaryItem?: "VEG" | "NON_VEG";
  confirmed?: boolean;
  noShow?: boolean;
}

/** Analytics snapshot from /api/mess/analytics?dayId=. */
export interface MessAnalytics {
  totalHostellers: number;
  declaredPresent: number;
  confirmedPresent: number;
  notSelected: number;
  byBlock: { block: string; veg: number; nonVeg: number }[];
  byPrimary: { veg: number; nonVeg: number };
}

/** Token lookup result from /api/mess/token/:code. */
export interface MessToken {
  valid: boolean;
  primaryItem?: "VEG" | "NON_VEG";
  subItemLabels?: string[];
  usedAt?: string | null;
  revokedAt?: string | null;
  expiresAt?: string | null;
  studentRoll?: string;
  studentName?: string;
  reason?: string;
}


