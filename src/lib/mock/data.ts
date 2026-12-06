// Frontend-independence (U3): comprehensive mock data collection for all admin endpoints.
import type { Role } from "@/lib/types";
import { STUDENT_MOCK } from "./studentData";
import {
  FACULTY_GATEKEEPER_MOCK,
  FACULTY_CATALOG_MOCK,
  FACULTY_MY_CLASSES_MOCK,
  FACULTY_STUDY_MATERIALS_MOCK,
  FACULTY_REVIEWS_MOCK,
  FACULTY_TODAY_CONFIRMATIONS_MOCK,
  FACULTY_PROFILE_MOCK,
  FACULTY_MARKS_MOCK,
  FACULTY_ASSIGNMENTS_MOCK,
  FACULTY_INTERNAL_EXAMS_MOCK,
} from "./facultyData";

export interface MockUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: string;
  phone?: string;
  uniqueId?: string;
  departmentId?: string;
  gateId?: string;
  studentDetails?: Record<string, unknown>;
}

export const MOCK_PASSWORD = "password123";

export const MOCK_USERS: MockUser[] = [
  { id: "u-admin", name: "Campus Administrator", email: "admin@gate.local", role: "admin", status: "ACTIVE" },
  { id: "u-sysadmin", name: "System Admin", email: "sysadmin@gate.local", role: "sysadmin", status: "ACTIVE" },
  { id: "u-principal", name: "Principal", email: "principal@gate.local", role: "principal", status: "ACTIVE" },
  { id: "u-hod", name: "HOD CSE", email: "hod@gate.local", role: "hod", status: "ACTIVE", departmentId: "cse" },
  { id: "u-faculty", name: "Dr. A. Faculty", email: "faculty@gate.local", role: "faculty", status: "ACTIVE", departmentId: "cse" },
  { id: "u-staff", name: "Support Staff", email: "staff@gate.local", role: "staff", status: "ACTIVE" },
  { id: "u-operator", name: "Gate Operator", email: "operator@gate.local", role: "operator", status: "ACTIVE", gateId: "gate-01" },
  { id: "u-student", name: "Student One", email: "student@gate.local", role: "student", status: "ACTIVE", uniqueId: "27112faa" },
  { id: "u-mess-incharge", name: "Mess In-Charge", email: "mess@gate.local", role: "mess_incharge", status: "ACTIVE" },
  { id: "u-caretaker", name: "Caretaker", email: "caretaker@gate.local", role: "caretaker", status: "ACTIVE" },
  { id: "u-dean", name: "Dean (Academic)", email: "dean@gate.local", role: "dean", status: "ACTIVE" },
  { id: "u-controller-exams", name: "Controller of Examinations", email: "controller@gate.local", role: "controller_examinations", status: "ACTIVE" },
  { id: "u-addl-academic", name: "Addl. Controller (Academic)", email: "addl-academic@gate.local", role: "addl_controller_academic", status: "ACTIVE" },
  { id: "u-addl-results", name: "Addl. Controller (Results)", email: "addl-results@gate.local", role: "addl_controller_results", status: "ACTIVE" },
  { id: "u-addl-automation", name: "Addl. Controller (Automation)", email: "addl-automation@gate.local", role: "addl_controller_automation", status: "ACTIVE" },
  { id: "u-hostel", name: "Hostel Warden", email: "hostel@gate.local", role: "hostel", status: "ACTIVE" },
  { id: "u-supervisor", name: "Supervisor", email: "supervisor@gate.local", role: "supervisor", status: "ACTIVE" },
  { id: "u-guardian", name: "Guardian One", email: "guardian@gate.local", role: "guardian", status: "ACTIVE" },
  { id: "u-parent", name: "Parent One", email: "parent@gate.local", role: "parent", status: "ACTIVE" },
  { id: "u-worker", name: "Campus Worker", email: "worker@gate.local", role: "worker", status: "ACTIVE" },
  { id: "u-visitor", name: "Visitor", email: "visitor@gate.local", role: "visitor", status: "ACTIVE" },
  { id: "u-deputy-warden", name: "Deputy Warden", email: "deputy-warden@gate.local", role: "deputy_warden", status: "ACTIVE" },
  { id: "u-hostel-manager", name: "Hostel Manager", email: "hostel-manager@gate.local", role: "hostel_manager", status: "ACTIVE" },
  { id: "u-vice-principal", name: "Vice Principal", email: "vice-principal@gate.local", role: "vice_principal", status: "ACTIVE" },
  { id: "u-oie", name: "OIE Officer", email: "oie@gate.local", role: "oie", status: "ACTIVE" },
  { id: "u-exam-branch", name: "Exam Branch Officer", email: "exam-branch@gate.local", role: "exam_branch", status: "ACTIVE" },
  { id: "u-exam-superintendent", name: "Exam Superintendent", email: "exam-superintendent@gate.local", role: "exam_superintendent", status: "ACTIVE" },
  { id: "u-emo", name: "EMO Officer", email: "emo@gate.local", role: "emo", status: "ACTIVE" },
  { id: "u-chief-warden", name: "Chief Warden", email: "chief-warden@gate.local", role: "chief_warden", status: "ACTIVE" },
];

export function findMockUser(identifier: string): MockUser | undefined {
  const q = identifier.toLowerCase().trim();
  return MOCK_USERS.find(
    (u) =>
      u.email.toLowerCase() === q ||
      u.role.toLowerCase() === q ||
      u.name.toLowerCase() === q ||
      (u.uniqueId && u.uniqueId.toLowerCase() === q),
  );
}

const GATES = [
  { id: "gate-01", name: "Main Gate", status: "active", readers: 4, todayCount: 1843, lastEventAt: "2026-12-04T09:30:00Z" },
  { id: "gate-02", name: "North Gate", status: "active", readers: 2, todayCount: 512, lastEventAt: "2026-12-04T09:21:00Z" },
  { id: "gate-03", name: "Visitor Gate", status: "offline", readers: 1, todayCount: 0, lastEventAt: "2026-12-03T18:00:00Z" },
];

const STUDENTS = [
  { id: "s1", rollNo: "C20240001", name: "Aarav Mehta", branch: "CSE", year: 3, attendance: 94, lastSeen: "2026-12-04T09:10:00Z", status: "ACTIVE" },
  { id: "s2", rollNo: "C20240002", name: "Diya Nair", branch: "CSE", year: 3, attendance: 88, lastSeen: "2026-12-04T08:55:00Z", status: "ACTIVE" },
  { id: "s3", rollNo: "C20240103", name: "Rohan Iyer", branch: "CSE", year: 4, attendance: 76, lastSeen: "2026-12-03T14:20:00Z", status: "ACTIVE" },
];

const FACULTY = [
  { id: "f1", employeeId: "FAC001", name: "Dr. A. Faculty", department: "CSE", designation: "Professor", email: "faculty@gate.local", status: "ACTIVE", classes: ["CSE-3A", "CSE-3B"] },
  { id: "f2", employeeId: "FAC002", name: "Dr. K. Rao", department: "CSE", designation: "Associate Professor", email: "k.rao@gate.local", status: "ACTIVE", classes: ["CSE-2A"] },
  { id: "f3", employeeId: "FAC003", name: "Dr. S. Iyer", department: "ECE", designation: "Assistant Professor", email: "s.iyer@gate.local", status: "ACTIVE", classes: ["ECE-3A"] },
];

const INCIDENTS = [
  { id: "inc-1", severity: "critical", title: "Unauthorized Gate Bypass Attempt", description: "Gate 3 sensor mismatch detected", createdAt: "2026-12-04T08:15:00Z", resolved: false },
  { id: "inc-2", severity: "high", title: "MFA Verification Spike", description: "Multiple retries on node-auth", createdAt: "2026-12-04T07:30:00Z", resolved: true },
];

const AUDIT_LOGS = [
  { id: "evt-1", action: "GATE_SCAN_OVERRIDE", userName: "Gate Operator", userRole: "operator", timestamp: "2026-12-04T09:24:00Z" },
  { id: "evt-2", action: "PASS_APPROVED", userName: "Chief Warden", userRole: "chief_warden", timestamp: "2026-12-04T09:12:00Z" },
  { id: "evt-3", action: "POLICY_UPDATED", userName: "Campus Administrator", userRole: "admin", timestamp: "2026-12-04T08:45:00Z" },
  { id: "evt-4", action: "LOGIN_SUCCESS", userName: "Campus Administrator", userRole: "admin", timestamp: "2026-12-04T08:30:00Z" },
];

export const MOCK_DATA: Record<string, { success: boolean; data: unknown }> = {
  "/api/auth/session": { success: true, data: null },
  "/api/admin/overview": {
    success: true,
    data: {
      stats: { totalUsers: 412, activeSessions: 18, gatesOnline: 3, totalScans: 2355 },
      gateStatus: { online: 3, offline: 1, total: 4 },
      recentActivity: AUDIT_LOGS.slice(0, 5),
      systemHealth: { cpu: 23, memory: 45, disk: 67 },
    },
  },
  "/api/admin/users": { success: true, data: { items: MOCK_USERS, count: MOCK_USERS.length } },
  "/api/admin/roles": {
    success: true,
    data: {
      roles: [
        { id: "admin", label: "Administrator", permissions: ["*"] },
        { id: "sysadmin", label: "System Admin", permissions: ["system:*"] },
        { id: "principal", label: "Principal", permissions: ["academic:*", "gate:*"] },
        { id: "hod", label: "HOD", permissions: ["academic:dept:*"] },
        { id: "faculty", label: "Faculty", permissions: ["academic:class:*"] },
        { id: "staff", label: "Staff", permissions: ["admin:support"] },
        { id: "operator", label: "Gate Operator", permissions: ["gate:scan"] },
        { id: "student", label: "Student", permissions: ["student:*"] },
      ],
    },
  },
  "/api/admin/audit": { success: true, data: { items: AUDIT_LOGS, count: AUDIT_LOGS.length } },
  "/api/admin/health": { success: true, data: { status: "healthy", latency: 12 } },
  "/api/admin/health/full": {
    success: true,
    data: {
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: 4500000,
      components: {
        database: { status: "healthy", latency: 12 },
        redis: { status: "healthy", latency: 2 },
        gateways: { status: "healthy", online: 3, offline: 1, total: 4 },
        services: {
          status: "healthy",
          auth: { status: "healthy" },
          worker: { status: "healthy" },
        },
        env: { status: "healthy" },
      },
      metrics: {
        activeUsers: 412,
        activeSessions: 18,
        requestsPerMinute: 142,
        errorRate: 0.2,
        avgResponseTime: 88,
      },
      recentAlerts: [
        { id: "alert-1", severity: "warning", message: "Visitor gate is offline", timestamp: "2026-12-04T08:45:00Z" },
        { id: "alert-2", severity: "info", message: "Backup completed successfully", timestamp: "2026-12-04T06:00:00Z" },
      ],
    },
  },
  "/api/admin/departments/bulk/validate": {
    success: true,
    data: {
      validRows: [
        { code: "CSE", name: "Computer Science & Engineering", hodEmail: "hod.cse@college.edu" },
        { code: "ECE", name: "Electronics & Communication Engineering", hodEmail: "hod.ece@college.edu" },
      ],
      errors: [],
      skippedRows: [],
      summary: { valid: 2, invalid: 0, skipped: 0, total: 2 },
    },
  },
  "/api/admin/departments/bulk/commit": {
    success: true,
    data: { inserted: 2, skipped: 0, total: 2, errors: [] },
  },
  "/api/admin/students/import": {
    success: true,
    data: {
      route: "/admin/students/import",
      items: [],
      metrics: { total: 0, active: 0, health: "optimal" },
      timestamp: new Date().toISOString(),
    },
  },
  "/api/admin/faculty-tracking/monthly": {
    success: true,
    data: {
      period: "this-month",
      range: { from: "2026-11-01", to: "2026-11-30" },
      faculty: [
        { id: "F1", name: "Dr. Anitha Rao", department: "CSE", hoursOnCampus: 142.5, lateCount: 2, daysPresent: 21, nextClass: "CS301", nextClassTime: "09:00", disputesCount: 0 },
        { id: "F2", name: "Prof. Meera Nair", department: "ECE", hoursOnCampus: 138.0, lateCount: 0, daysPresent: 22, nextClass: "EC201", nextClassTime: "10:30", disputesCount: 1 },
        { id: "F3", name: "Dr. Vikram Shah", department: "MECH", hoursOnCampus: 129.5, lateCount: 4, daysPresent: 20, nextClass: "ME202", nextClassTime: "11:15", disputesCount: 0 },
      ],
      summary: { totalHours: 410.0, lastMonthHours: 392.5, hoursDelta: 17.5, facultyCount: 3 },
    },
  },
  "/api/admin/staff-tracking/monthly": {
    success: true,
    data: {
      period: "this-month",
      range: { from: "2026-11-01", to: "2026-11-30" },
      staff: [
        { id: "S1", name: "Ramesh Kumar", department: "Admin", designation: "Office Asst.", hoursOnCampus: 150.0, lateCount: 1, daysPresent: 22, onTimeRate: 0.95 },
        { id: "S2", name: "Latha Devi", department: "Library", designation: "Librarian", hoursOnCampus: 145.5, lateCount: 0, daysPresent: 22, onTimeRate: 1.0 },
        { id: "S3", name: "Suresh Babu", department: "Accounts", designation: "Accountant", hoursOnCampus: 140.0, lateCount: 3, daysPresent: 21, onTimeRate: 0.88 },
      ],
      summary: { totalHours: 435.5, lastMonthHours: 420.0, hoursDelta: 15.5, staffCount: 3 },
    },
  },
  "/api/admin/worker-shifts/monthly": {
    success: true,
    data: {
      period: "this-month",
      range: { from: "2026-11-01", to: "2026-11-30" },
      summary: { totalHours: 980.0, lateCount: 7, workerCount: 4, lastMonthHours: 940.0, hoursDelta: 40.0, lateDelta: -2 },
      contractors: [
        { contractor: "SwiftClean Co.", workers: 2, totalHours: 480.0, lateCount: 3 },
        { contractor: "GreenScape LLP", workers: 2, totalHours: 500.0, lateCount: 4 },
      ],
      workers: [
        { id: "W1", name: "Mohan Raj", contractor: "SwiftClean Co.", totalHours: 240.0, overtimeHours: 12.0, lateCount: 1, shiftCount: 30 },
        { id: "W2", name: "Kavitha S.", contractor: "SwiftClean Co.", totalHours: 240.0, overtimeHours: 8.0, lateCount: 2, shiftCount: 30 },
        { id: "W3", name: "Arun P.", contractor: "GreenScape LLP", totalHours: 250.0, overtimeHours: 15.0, lateCount: 2, shiftCount: 31 },
        { id: "W4", name: "Deepa M.", contractor: "GreenScape LLP", totalHours: 250.0, overtimeHours: 10.0, lateCount: 2, shiftCount: 31 },
      ],
    },
  },
  "/api/complaints/monthly-review": {
    success: true,
    data: {
      period: "this-month",
      range: { from: "2026-11-01", to: "2026-11-30" },
      summary: { total: 48, resolved: 41, open: 7, avgResolutionHours: 18.5, lastMonthTotal: 52, lastMonthResolved: 40, totalDelta: -4, resolutionRate: 0.85 },
      trend: [
        { day: "2026-11-01", count: 2 },
        { day: "2026-11-05", count: 5 },
        { day: "2026-11-10", count: 3 },
        { day: "2026-11-15", count: 6 },
        { day: "2026-11-20", count: 4 },
        { day: "2026-11-25", count: 1 },
      ],
      topCategories: [
        { code: "INFRA", count: 14 },
        { code: "FACULTY", count: 11 },
        { code: "HOSTEL", count: 9 },
        { code: "MESS", count: 8 },
        { code: "OTHER", count: 6 },
      ],
    },
  },
  "/api/admin/holidays": {
    success: true,
    data: {
      count: 4,
      holidays: [
        { id: "hol-1", target_type: "campus", target_id: "all", exception_date: "2026-12-25", override_mode: "holiday", reason: "Christmas", created_at: "2026-11-01T09:00:00.000Z" },
        { id: "hol-2", target_type: "campus", target_id: "all", exception_date: "2026-11-14", override_mode: "holiday", reason: "Founders Day", created_at: "2026-10-20T09:00:00.000Z" },
        { id: "hol-3", target_type: "gate", target_id: "GATE-01", exception_date: "2026-11-20", override_mode: "holiday", reason: "North Gate Maintenance", created_at: "2026-11-10T09:00:00.000Z" },
        { id: "hol-4", target_type: "class", target_id: "CSE-A", exception_date: "2026-11-06", override_mode: "holiday", reason: "CSE-A Field Trip", created_at: "2026-10-25T09:00:00.000Z" },
      ],
    },
  },
  "/api/admin/holidays/bulk/validate": {
    success: true,
    data: {
      validRows: [
        { date: "2026-12-25", name: "Christmas", scope: "campus", target: "all" },
        { date: "2026-11-14", name: "Founders Day", scope: "campus", target: "all" },
      ],
      errors: [],
      skippedRows: [],
      summary: { valid: 2, invalid: 0, skipped: 0, total: 2 },
    },
  },
  "/api/admin/holidays/bulk/commit": {
    success: true,
    data: { inserted: 2, skipped: 0, total: 2, errors: [] },
  },
  "/api/admin/navigation": { success: true, data: { items: [] } },
  "/api/admin/alerts": { success: true, data: { items: INCIDENTS, count: INCIDENTS.length } },
  "/api/admin/gates": {
    success: true,
    data: [
      { id: "g1", gateCode: "MG", name: "Main Gate", location: "Campus Entrance", type: "vehicle", isActive: true, audience: "all", createdAt: "2026-01-01T00:00:00Z" },
      { id: "g2", gateCode: "NG", name: "North Gate", location: "North Wing", type: "vehicle", isActive: true, audience: "staff", createdAt: "2026-01-01T00:00:00Z" },
      { id: "g3", gateCode: "VG", name: "Visitor Gate", location: "Reception", type: "pedestrian", isActive: false, audience: "visitors", createdAt: "2026-01-01T00:00:00Z" },
    ],
  },
  "/api/gate/devices": { success: true, data: { items: GATES.map((g) => ({ ...g, assignedOperators: [] })), count: GATES.length } },
  "/api/students": { success: true, data: { items: STUDENTS, count: STUDENTS.length } },
  "/api/faculty": { success: true, data: { items: FACULTY, summary: { total: 3 }, departmentSummaries: [] } },
  "/api/faculty/state": {
    success: true,
    data: {
      identity: { name: "Dr. A. Faculty", role: "faculty" },
      scope: {
        classes: [
          { id: "c0ffee00-0000-4c5e-a111-000000000001", name: "CSE-3A", year: 3, section: "A", room: "B-101", isTeacher: true, subjects: ["DBMS"] },
          { id: "c0ffee00-0000-4c5e-a111-000000000002", name: "CSE-3B", year: 3, section: "B", room: "B-102", isTeacher: true, subjects: ["CSE"] },
        ],
        hasScope: true,
      },
      commandStrip: { todayPeriods: 4, slaOpen: 0, knowledgeGapCards: 0, atRiskMentees: 0 },
      today: [
        { classId: "c0ffee00-0000-4c5e-a111-000000000001", className: "CSE-3A", periodNo: 1, start: "09:00", end: "10:00", hall: "B-101", sessionId: "sess-t1", startTime: "09:00", confirmationState: "PENDING" },
        { classId: "c0ffee00-0000-4c5e-a111-000000000002", className: "CSE-3B", periodNo: 2, start: "10:15", end: "11:15", hall: "B-102", sessionId: "sess-t2", startTime: "10:15", confirmationState: "CONFIRMED" },
      ],
      slaQueue: [],
      knowledgeGaps: [],
      mentees: [],
      privateVault: [],
      schedule: [
        { day: 5, periods: [ { periodNo: 1, start: "09:00", end: "10:00", hall: "B-101", className: "CSE-3A" }, { periodNo: 2, start: "10:15", end: "11:15", hall: "B-101", className: "CSE-3B" } ] },
        { day: 6, periods: [ { periodNo: 1, start: "09:00", end: "10:00", hall: "B-102", className: "CSE-2A" } ] },
        { day: 1, periods: [] },
        { day: 2, periods: [] },
        { day: 3, periods: [] },
        { day: 4, periods: [] },
        { day: 7, periods: [] },
      ],
    },
  },
  "/api/attendance": { success: true, data: { items: STUDENTS, count: STUDENTS.length } },
  "/api/notifications": { success: true, data: { items: [], count: 0 } },
  "/api/incidents": { success: true, data: { items: INCIDENTS, count: INCIDENTS.length } },
  "/api/staff/stats": { success: true, data: { total: 58, onDuty: 41, offDuty: 17 } },
  "/api/students/stats": {
    success: true,
    data: {
      total: 412,
      presentToday: 388,
      absentToday: 24,
      byGender: [
        { gender: "Male", total: 245, present: 232 },
        { gender: "Female", total: 167, present: 156 },
      ],
      byHostel: [
        { hostel: "BH-12", total: 120, present: 115 },
        { hostel: "BH-13", total: 100, present: 95 },
      ],
      attendanceTrend: [
        { date: "2026-11-28", present: 380, total: 412 },
        { date: "2026-11-29", present: 375, total: 412 },
        { date: "2026-11-30", present: 382, total: 412 },
        { date: "2026-12-01", present: 388, total: 412 },
        { date: "2026-12-02", present: 385, total: 412 },
        { date: "2026-12-03", present: 370, total: 412 },
        { date: "2026-12-04", present: 388, total: 412 },
      ],
    },
  },
  "/api/admin/support/tickets": { success: true, data: { items: [], count: 0 } },
  "/api/admin/support/metrics": { success: true, data: { trend: [], total: 0, open: 0, resolved: 0 } },
  "/api/admin/institutional-configuration": { success: true, data: { securityPosture: {}, policies: [] } },
  "/api/admin/sms/templates": { success: true, data: { templates: [] } },
  "/api/admin/sms/queue": { success: true, data: { rows: [], total: 0 } },
  "/api/roles-graph": { success: true, data: { nodes: [], edges: [], totals: {} } },
  // (admin faculty-assignments + admin faculty stub routes removed — the real
  // assignment authority lives at /api/faculty-assignments, mocked above.)

  // ── Spread student-specific mock endpoints ───────────────────────────────
  ...STUDENT_MOCK,

  // ── Spread faculty-specific mock endpoints (gatekeeper + catalog) ───────
  ...FACULTY_GATEKEEPER_MOCK,
  ...FACULTY_CATALOG_MOCK,
  ...FACULTY_MY_CLASSES_MOCK,
  ...FACULTY_STUDY_MATERIALS_MOCK,
  ...FACULTY_REVIEWS_MOCK,
  ...FACULTY_TODAY_CONFIRMATIONS_MOCK,
  ...FACULTY_PROFILE_MOCK,
  ...FACULTY_MARKS_MOCK,
  ...FACULTY_ASSIGNMENTS_MOCK,
  ...FACULTY_INTERNAL_EXAMS_MOCK,
};