// src/lib/attendance/types.ts
// Shared attendance domain types for the unified Attendance module.
// Mirrors src/server/services/attendance-unified.ts response shapes.

export type MemberType = "student" | "faculty" | "staff" | "security" | "worker";

export type AttendanceStatus =
  | "present"
  | "absent"
  | "late"
  | "partial"
  | "excused"
  | "pending"
  | "not_scheduled";

export interface RosterRow {
  memberId: string;
  memberType: MemberType;
  name: string;
  identifier: string;
  department: string | null;
  sectionOrDesignation: string | null;
  firstIn: string | null;
  lastOut: string | null;
  durationMin: number | null;
  status: AttendanceStatus;
  lateFlag: boolean;
  earlyDepartureFlag: boolean;
  source: "rfid" | "manual" | "mixed" | "none";
  movementCount: number;
}

export interface RosterSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
}

export interface RosterResponse {
  date: string;
  memberType: string;
  search: string;
  status: string;
  department: string;
  page: number;
  limit: number;
  total: number;
  summary: RosterSummary;
  rows: RosterRow[];
}

export interface DailyDay {
  date: string;
  status: AttendanceStatus;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
  expected: number;
  completionPct: number | null;
  isHoliday: boolean;
  holidayReason: string | null;
}

export interface CalendarResponse {
  month: string;
  days: DailyDay[];
  summary: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    pending: number;
    off: number;
    completionPct: number | null;
  };
}

export interface SummaryResponse {
  date: string;
  totals: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    pending: number;
    total: number;
  };
  byType: Record<string, RosterSummary>;
}

export interface ActivityDay {
  date: string;
  expected: number;
  presentEquivalent: number;
  rate: number | null;
}

export interface ActivityResponse {
  scope: "member" | "campus";
  memberId?: string;
  year: number;
  streak: { current: number; best: number };
  days: ActivityDay[];
}

/**
 * Status → design-token class map. Single source so every view renders the
 * same pill / cell colors. Tones follow the repo's design system
 * (action-success / action-warning / action-danger / action-info).
 */
export const STATUS_TONE: Record<AttendanceStatus, { className: string; label: string }> = {
  present: { className: "border-action-success/25 bg-action-success/10 text-action-success", label: "Present" },
  late: { className: "border-action-warning/25 bg-action-warning/10 text-action-warning", label: "Late" },
  partial: { className: "border-action-warning/25 bg-action-warning/5 text-text-primary", label: "Partial" },
  absent: { className: "border-action-danger/25 bg-action-danger/10 text-action-danger", label: "Absent" },
  excused: { className: "border-action-info/25 bg-action-info/10 text-action-info", label: "Excused" },
  pending: { className: "border-border bg-bg-elevated text-text-muted", label: "Pending" },
  not_scheduled: { className: "border-border bg-bg-surface text-text-muted", label: "Off" },
};

export const STATUS_ORDER: AttendanceStatus[] = [
  "present",
  "late",
  "partial",
  "absent",
  "excused",
  "pending",
];
