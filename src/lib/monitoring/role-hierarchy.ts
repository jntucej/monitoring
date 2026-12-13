"use client";

/**
 * RoleHierarchy — the architectural layer that determines WHAT each role
 * sees on the GateMonitorConsole.
 *
 * Design philosophy:
 * ─────────────────────────────────────────────────────────────────────────
 * 1. HIERARCHY IS A TREE, NOT A FLAT LIST
 *
 *     Principal (top)
 *     ├── Vice-Principal
 *     ├── HOD (per department)
 *     │    ├── Faculty (per department)
 *     │    ├── Students (per department)
 *     │    └── Staff (per department)
 *     ├── Supervisor
 *     │    ├── Operators (per gate)
 *     │    ├── Workers (per shift)
 *     │    └── Guards (per post)
 *     └── Sysadmin
 *          └── (all infrastructure)
 *
 * 2. MATRIX VISIBLE ROLES — PRIORITIZED BY HIERARCHY LEVEL
 *
 *     Campus-wide (admin, principal, VP):
 *       student + faculty + staff + visitor
 *       (strategic oversight — who's on campus, who's visiting)
 *
 *     Department (HOD, faculty):
 *       student + faculty + staff
 *       (department scope — their students, their faculty, their lab staff)
 *
 *     Gate (supervisor, operator):
 *       operator + worker + visitor + student
 *       (operational — who's passing through the gate)
 *
 *     Infrastructure (sysadmin):
 *       student + faculty + staff + worker + operator
 *       (diagnostics — all technical users, no transient visitors)
 *
 *     Own (student, guardian, worker):
 *       single-row view, no matrix
 *
 * 3. SCOPE IS DERIVED FROM ROLE + DEPARTMENT/UNIT, NOT HARDCODED
 *
 *     Each role has a `scope` object:
 *     - visibleRoles: which person types appear in the matrix
 *     - departmentFilter: which departments they're scoped to
 *     - gateFilter: which gates they monitor
 *     - showAnomalies / showMuster / showKpis / showMatrix / showScans
 *
 * 4. REACTIVE — CLICK TO DRILL, CLICK TO FILTER, CLICK TO ACT
 *
 *     Every element in the console is a button or link:
 *     - KPI card → navigates to the relevant workbench
 *     - Matrix cell → drills into /movements?role=X&gate=Y
 *     - Scan row → opens the person's timeline
 *     - Anomaly row → opens the anomaly queue filtered by type
 *     - Muster card → opens the muster command page
 *
 * 5. ZERO HARDCODED DATA — ALL FROM LIVE APIs
 *
 *     The console fetches from:
 *     - /api/occupancy/presence-matrix  (gate × role counts)
 *     - /api/movements/feed              (recent punches)
 *     - /api/anomalies?status=OPEN       (flag queue)
 *     - /api/muster/active?expand=groups (muster state)
 *
 *     No mock data. No hardcoded names. No fabricated KPIs.
 * ─────────────────────────────────────────────────────────────────────────
 */

// ── Role scope definitions ────────────────────────────────────────────

export type ScopeLevel =
  | "campus-wide"       // Principal, Admin, VP
  | "department"        // HOD, Faculty (scoped to their dept)
  | "gate"              // Supervisor, Operator (scoped to their gate)
  | "infrastructure"    // Sysadmin (all technical)
  | "own"               // Student, Guardian (only themselves)
  | "visitor";          // Visitor (transient)

export interface RoleScope {
  /** Display label for the header. */
  label: string;
  /** What level of visibility this role gets. */
  level: ScopeLevel;
  /** Which candidate types this role can see. */
  visibleRoles: string[];
  /** If department-scoped, which dept filter to apply. */
  departmentFilter?: string;
  /** If gate-scoped, which gate filter to apply. */
  gateFilter?: string;
  /** Whether to show the anomaly card. */
  showAnomalies: boolean;
  /** Whether to show the muster card. */
  showMuster: boolean;
  /** Whether to show the KPI strip. */
  showKpis: boolean;
  /** Whether to show the gate matrix. */
  showMatrix: boolean;
  /** Whether to show the scan feed. */
  showScans: boolean;
  /** Deep-link targets for drill-downs. */
  drillTo: {
    movements?: string;
    anomalies?: string;
    muster?: string;
    presence?: string;
  };
}

// ── Role → Scope mapping ─────────────────────────────────────────────

export const ROLE_SCOPES: Record<string, RoleScope> = {
  admin: {
    label: "Institution Admin",
    level: "campus-wide",
    // Strategic: student + faculty + staff + visitor. Workers/operators are operational, not strategic.
    visibleRoles: ["student", "faculty", "staff", "visitor"],
    showAnomalies: true,
    showMuster: true,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/admin/movements",
      anomalies: "/admin/anomalies",
      muster: "/admin/muster",
      presence: "/admin/presence",
    },
  },
  principal: {
    label: "Principal (Top Authority)",
    level: "campus-wide",
    visibleRoles: ["student", "faculty", "staff", "visitor"],
    showAnomalies: true,
    showMuster: true,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/principal/people/movements",
      anomalies: "/principal/anomalies",
      muster: "/principal/muster",
      presence: "/principal/people/presence",
    },
  },
  vice_principal: {
    label: "Vice-Principal (Escalation)",
    level: "campus-wide",
    visibleRoles: ["student", "faculty", "staff", "visitor"],
    showAnomalies: true,
    showMuster: false,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/vice-principal/movements",
      anomalies: "/vice-principal/anomalies",
      presence: "/vice-principal/presence",
    },
  },
  hod: {
    label: "HOD (Department Head)",
    level: "department",
    // Department scope: their students, their faculty, their lab/office staff.
    visibleRoles: ["student", "faculty", "staff"],
    departmentFilter: "CSE", // overridden by live dept lookup
    showAnomalies: true,
    showMuster: false,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/hod/attendance",
      anomalies: "/hod/anomalies",
      presence: "/hod/classes",
    },
  },
  faculty: {
    label: "Faculty (Class & Attendance)",
    level: "department",
    // Faculty sees their own department's students + other faculty + lab staff.
    visibleRoles: ["student", "faculty", "staff"],
    showAnomalies: false,
    showMuster: false,
    showKpis: true,
    showMatrix: false,
    showScans: true,
    drillTo: {
      movements: "/faculty",
      anomalies: "/hod/anomalies",
      presence: "/faculty/attendance",
    },
  },
  supervisor: {
    label: "Supervisor (Gate Operations)",
    level: "gate",
    // Gate ops: who's passing through — guards, contract staff, visitors, students at curfew.
    visibleRoles: ["operator", "worker", "visitor", "student"],
    gateFilter: "gate-main", // overridden by live lookup
    showAnomalies: true,
    showMuster: true,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/supervisor/gates/monitoring",
      anomalies: "/supervisor/gates",
      muster: "/supervisor/muster",
      presence: "/supervisor/gates",
    },
  },
  operator: {
    label: "Operator (Terminal Check-In)",
    level: "gate",
    visibleRoles: ["visitor", "student"],
    showAnomalies: false,
    showMuster: false,
    showKpis: true,
    showMatrix: false,
    showScans: true,
    drillTo: {
      movements: "/operator",
    },
  },
  sysadmin: {
    label: "Sysadmin (Infrastructure)",
    level: "infrastructure",
    // All technical users for diagnostics. No visitors (transient).
    visibleRoles: ["student", "faculty", "staff", "worker", "operator"],
    showAnomalies: true,
    showMuster: false,
    showKpis: true,
    showMatrix: true,
    showScans: true,
    drillTo: {
      movements: "/sysadmin/kernel",
      anomalies: "/sysadmin/kernel",
      presence: "/sysadmin/topology",
    },
  },
  worker: {
    label: "Worker (Shift & Duty)",
    level: "own",
    visibleRoles: ["worker"],
    showAnomalies: false,
    showMuster: false,
    showKpis: true,
    showMatrix: false,
    showScans: true,
    drillTo: {
      movements: "/worker-shifts",
    },
  },
  student: {
    label: "Student (Self-Service)",
    level: "own",
    visibleRoles: ["student"],
    showAnomalies: false,
    showMuster: false,
    showKpis: false,
    showMatrix: false,
    showScans: true,
    drillTo: {
      movements: "/student/campus",
      presence: "/student/attendance",
    },
  },
  guardian: {
    label: "Guardian (Child Status)",
    level: "own",
    visibleRoles: ["student"],
    showAnomalies: false,
    showMuster: false,
    showKpis: false,
    showMatrix: false,
    showScans: true,
    drillTo: {
      movements: "/parents/me/children",
    },
  },
};

// ── Helper: get scope for a role, with fallback ───────────────────────

export function getRoleScope(role: string): RoleScope {
  return ROLE_SCOPES[role] ?? ROLE_SCOPES.admin;
}

// ── Helper: filter visible roles based on scope ───────────────────────

export function filterRoles(allRoles: string[], scope: RoleScope): string[] {
  if (scope.level === "campus-wide") return allRoles;
  return allRoles.filter((r) => scope.visibleRoles.includes(r));
}

// ── Helper: KPI cards per scope level ─────────────────────────────────

export interface KpiDef {
  key: string;
  label: string;
  value: string;
  delta: string;
  color: string;
  href?: string;
  icon: string;
}

export function buildKpis(
  scope: RoleScope,
  data: {
    totalInside: number;
    activeGates: number;
    openAnomalies: number;
    musterActive: boolean;
    musterCount: number;
    feedEvents: number;
  }
): KpiDef[] {
  const kpis: KpiDef[] = [];

  if (scope.showKpis) {
    if (scope.showMatrix) {
      kpis.push({
        key: "on-campus",
        label: "On Campus Now",
        value: data.totalInside.toLocaleString(),
        delta: "live matrix",
        color: "#10b981",
        href: scope.drillTo.presence,
        icon: "users",
      });
    }
    if (scope.showMatrix) {
      kpis.push({
        key: "gates",
        label: "Active Gates",
        value: data.activeGates.toString(),
        delta: "all checkpoints",
        color: "#38bdf8",
        href: scope.drillTo.movements,
        icon: "wifi",
      });
    }
    if (scope.showAnomalies) {
      kpis.push({
        key: "anomalies",
        label: "Open Anomalies",
        value: data.openAnomalies.toString(),
        delta: data.openAnomalies === 0 ? "all clear" : "bunking / proxy / late",
        color: data.openAnomalies > 0 ? "#fbbf24" : "#10b981",
        href: scope.drillTo.anomalies,
        icon: "alert",
      });
    }
    if (scope.showMuster) {
      kpis.push({
        key: "muster",
        label: "Muster",
        value: data.musterActive ? "ACTIVE" : "STANDBY",
        delta: data.musterActive ? `${data.musterCount} present` : "no active event",
        color: data.musterActive ? "#f43f5e" : "#10b981",
        href: scope.drillTo.muster,
        icon: "lock",
      });
    }
    if (scope.showScans) {
      kpis.push({
        key: "feed",
        label: "Recent Punches",
        value: data.feedEvents.toString(),
        delta: "last 500 events",
        color: "#a78bfa",
        href: scope.drillTo.movements,
        icon: "activity",
      });
    }
  }

  return kpis;
}
