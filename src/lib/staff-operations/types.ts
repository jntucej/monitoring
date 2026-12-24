/**
 * src/lib/staff-operations/types.ts
 * Shared type contracts for the Staff Operations Management System.
 *
 * These types describe the logical entities that power all six staff modules:
 *   1. Attendance & Campus Presence
 *   2. My Day
 *   3. My Tasks
 *   4. Workplace & Duty Management
 *   5. Requests & Communication
 *   6. Staff Profile & Performance
 *
 * They map onto existing physical tables where one exists (movement_logs,
 * work_orders, permissions, notifications, staff_profiles, shifts,
 * duty_instances, daily_face_time_ledger, physical_presence) and declare
 * the logical contract consumed by the frontend. No new tables are assumed
 * here — the contract is satisfied by existing schema + new API endpoints
 * that read/write existing tables through RLS.
 */

import type { Role } from "@/lib/roles";
import type { StaffCategory } from "@/lib/types";

// ── Attendance & Campus Presence ──────────────────────────────────────────

export type AttendanceStatus =
  | "present"
  | "absent"
  | "late"
  | "partial"
  | "off_campus_authorized"
  | "unknown";

export type MovementDirection = "IN" | "OUT";
export type MovementEventType =
  | "campus_entry"
  | "campus_exit"
  | "off_campus_authorized"
  | "return_from_off_campus"
  | "workplace_transfer"
  | "shift_start"
  | "shift_end"
  | "missed_scan_correction";

export interface MovementEvent {
  id: string;
  user_id: string;
  direction: MovementDirection;
  event_type: MovementEventType;
  location_id: string | null;
  location_name: string | null;
  timestamp: string; // ISO, original device/server event time
  server_received_at: string;
  verification_status: "verified" | "unverified" | "pending";
  verification_method: string | null;
  device_id: string | null;
  shift_id: string | null;
  is_correction: boolean;
  original_log_id: string | null;
  correction_reason: string | null;
  photo_url: string | null;
  geo: { latitude?: number; longitude?: number; accuracy?: number } | null;
  created_at: string;
}

export interface AttendanceSession {
  id: string;
  staff_id: string;
  date: string; // YYYY-MM-DD (Asia/Kolkata)
  shift_id: string | null;
  workplace_id: string | null;
  first_verified_entry: string | null; // ISO
  last_verified_exit: string | null;   // ISO
  expected_in: string | null;          // ISO shift start
  expected_out: string | null;         // ISO shift end
  total_elapsed_minutes: number;       // first in → last out
  authorized_break_minutes: number;
  approved_off_campus_minutes: number;
  net_working_minutes: number;
  status: AttendanceStatus;
  late_minutes: number;
  early_departure_minutes: number;
  missing_punches: MovementEvent[];    // events flagged as missing
  updated_at: string;
}

export interface MissedScanCorrectionRequest {
  id: string;
  staff_id: string;
  date: string;
  event_type: MovementEventType;
  claimed_time: string;        // ISO
  workplace: string | null;
  reason: string;
  supporting_document_url: string | null;
  additional_explanation: string | null;
  status: "submitted" | "under_review" | "approved" | "rejected" | "more_info_required";
  requested_by: string;
  requested_at: string;
  reviewer_id: string | null;
  reviewed_at: string | null;
  decision_reason: string | null;
  audit_history: CorrectionAuditEntry[];
}

export interface CorrectionAuditEntry {
  id: string;
  action: "submitted" | "reviewed" | "approved" | "rejected" | "more_info_requested";
  actor_id: string;
  actor_role: Role;
  timestamp: string;
  reason: string | null;
}

// ── Tasks ─────────────────────────────────────────────────────────────────

export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskStatus =
  | "assigned"
  | "acknowledged"
  | "in_progress"
  | "submitted_for_review"
  | "approved"
  | "rejected"
  | "completed"
  | "blocked"
  | "on_hold"
  | "cancelled"
  | "overdue";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  task_id: string;             // human-readable reference (e.g. TSK-2024-001)
  priority: TaskPriority;
  status: TaskStatus;
  assigned_to: string;         // staff user id
  assigned_by: string | null;  // admin/supervisor user id
  workplace_id: string | null;
  workplace_name: string | null;
  shift_id: string | null;
  deadline: string | null;     // ISO
  estimated_duration_minutes: number | null;
  actual_started_at: string | null;
  actual_completed_at: string | null;
  required_evidence: boolean;
  verification_required: boolean;
  completion_description: string | null;
  evidence_urls: string[];
  checklist_items: TaskChecklistItem[];
  activity_log: TaskActivityEntry[];
  created_at: string;
  updated_at: string;
}

export interface TaskChecklistItem {
  id: string;
  text: string;
  required: boolean;
  checked: boolean;
  checked_at: string | null;
}

export interface TaskActivityEntry {
  id: string;
  action: "created" | "assigned" | "reassigned" | "acknowledged" |
          "started" | "paused" | "resumed" | "blocked" | "evidence_uploaded" |
          "submitted" | "reviewed" | "approved" | "rejected" | "completed" |
          "cancelled";
  actor_id: string;
  actor_role: Role | null;
  timestamp: string;
  reason: string | null;
  metadata: Record<string, unknown> | null;
}

export interface TaskPerformanceMetrics {
  assigned_count: number;
  completed_count: number;
  pending_count: number;
  overdue_count: number;
  average_completion_minutes: number | null;
  rework_count: number;
  review_turnaround_minutes: number | null;
  completion_rate: number; // 0-100
}

// ── Workplace & Duty Management ───────────────────────────────────────────

export interface Workplace {
  id: string;
  name: string;
  code: string;
  building: string | null;
  block: string | null;
  floor: string | null;
  room_or_area: string | null;
  department: string | null;
  description: string | null;
  responsible_supervisor_id: string | null;
  responsible_supervisor_name: string | null;
  associated_staff_ids: string[];
  active: boolean;
  attendance_scanning_enabled: boolean;
  applicable_shift_schedules: string[]; // shift ids
  effective_from: string | null;
  effective_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkplaceAssignment {
  id: string;
  staff_id: string;
  workplace_id: string;
  workplace_name: string | null;
  assignment_type: "primary" | "secondary" | "temporary";
  reporting_supervisor_id: string | null;
  duty_category: string | null;
  effective_from: string;
  effective_to: string | null;
  assigned_shift: string | null;
  assigned_at: string;
  assigned_by: string | null;
  active: boolean;
}

export interface Shift {
  id: string;
  user_id: string;
  gate_id: string | null;
  role_label: string | null;
  weekday: number; // 0=Sun..6=Sat
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  notes: string | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ShiftInstance {
  id: string;
  shift_id: string | null;
  user_id: string;
  gate_id: string | null;
  shift_date: string;
  starts_at: string;   // ISO
  ends_at: string;     // ISO
  status: "scheduled" | "in_progress" | "completed" | "missed" | "cancelled";
  checked_in_at: string | null;
  checked_out_at: string | null;
}

// ── Requests & Communication ──────────────────────────────────────────────

export type RequestType =
  | "exit_pass"
  | "leave"
  | "attendance_correction"
  | "workplace_change"
  | "duty_clarification"
  | "document_submission"
  | "permission"
  | "assistance";

export type RequestStatus =
  | "pending_approval"
  | "approved"
  | "rejected"
  | "active"
  | "returned"
  | "expired"
  | "overdue"
  | "cancelled"
  | "more_info_required";

export interface StaffRequest {
  id: string;
  ticket_number: string | null;
  request_type: RequestType;
  staff_id: string;
  reason: string;
  expected_departure: string | null; // ISO
  expected_return: string | null;    // ISO
  destination: string | null;
  supporting_document_url: string | null;
  additional_remarks: string | null;
  reporting_supervisor_id: string | null;
  approver_id: string | null;
  status: RequestStatus;
  current_stage: string | null;
  qr_code_url: string | null;        // for exit pass verification
  created_at: string;
  updated_at: string;
  stage_history: RequestStageEntry[];
}

export interface RequestStageEntry {
  id: string;
  stage: string;
  actor_id: string | null;
  actor_role: Role | null;
  action: "submitted" | "approved" | "rejected" | "clarification_requested" |
          "verified" | "closed";
  timestamp: string;
  reason: string | null;
}

// ── Notifications ─────────────────────────────────────────────────────────

export type NotificationCategory =
  | "all" | "unread" | "attendance" | "tasks" | "requests" |
    "workplace" | "circulars" | "system";

export interface StaffNotification {
  id: string;
  title: string;
  body: string | null;
  type: string | null;
  category: NotificationCategory;
  priority: "low" | "medium" | "high" | "critical";
  read: boolean;
  read_at: string | null;
  created_at: string;
  source: string | null;
  action_url: string | null;
  action_label: string | null;
  metadata: Record<string, unknown> | null;
}

// ── Circulars ─────────────────────────────────────────────────────────────

export interface Circular {
  id: string;
  circular_no: string | null;
  title: string;
  summary: string | null;
  issued_by: string | null;
  department: string | null;
  publish_date: string | null;
  effective_date: string | null;
  expiry_date: string | null;
  priority: "low" | "medium" | "high";
  action_required: boolean;
  acknowledgement_required: boolean;
  attached_documents: string[]; // URLs
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  status: "published" | "archived";
}

// ── Documents ─────────────────────────────────────────────────────────────

export type DocumentCategory =
  | "id_card" | "appointment_letter" | "salary_slip" | "certificate" |
    "medical" | "other";

export interface StaffDocument {
  id: string;
  staff_id: string;
  category: DocumentCategory;
  title: string;
  file_name: string;
  file_url: string;           // signed/private URL, never public
  file_size_bytes: number;
  mime_type: string;
  verification_status: "pending" | "verified" | "rejected";
  uploaded_at: string;
  updated_at: string;
  replacement_allowed: boolean;
}

// ── Profile & Performance ─────────────────────────────────────────────────

export interface StaffProfile {
  staff_id: string;
  employee_code: string;
  full_name: string;
  staff_category: StaffCategory;
  designation: string;
  system_role_key: string;
  employment_type: string;
  primary_department: string | null;
  desk_unit: string | null;
  block_or_zone: string | null;
  reporting_to_role: string | null;
  reporting_to_name: string | null;
  reporting_to_staff_id: string | null;
  primary_workplace: Workplace | null;
  current_shift: Shift | null;
  shift_instances: ShiftInstance[];
  workplace_assignments: WorkplaceAssignment[];
  verified_phone: string | null;
  verified_email: string | null;
  emergency_contact: string | null;
  notification_channel: string | null;
  allowed_campus_zones: string[];
}

export interface StaffPerformance {
  attendance_history: AttendanceSession[];
  on_time_arrival_trend: { date: string; on_time: boolean }[];
  verified_working_hours: { date: string; hours: number }[];
  task_completion: TaskPerformanceMetrics;
  pending_tasks: Task[];
  overdue_tasks: Task[];
  attendance_exceptions: MissedScanCorrectionRequest[];
  supervisor_feedback: string | null;
  recognized_achievements: string[];
}

// ── Dashboard / My Day aggregates ─────────────────────────────────────────

export interface TodayStatus {
  date: string;
  current_time: string;
  assigned_shift: Shift | null;
  shift_start: string | null;
  shift_end: string | null;
  assigned_workplace: Workplace | null;
  reporting_supervisor: string | null;
  attendance_status: AttendanceStatus;
  first_check_in: string | null;
  last_movement: string | null;
  expected_departure: string | null;
  total_recorded_duration_minutes: number;
  tasks_assigned: number;
  tasks_completed: number;
  tasks_pending: number;
  tasks_overdue: number;
}

export interface DailyActivityEntry {
  time: string;
  event: string;
  source: "system" | "staff" | "supervisor";
  status: "verified" | "pending" | "disputed";
  traceable_to: string | null; // record id
}

export interface MyDayWorkspace {
  today_status: TodayStatus;
  activity_timeline: DailyActivityEntry[];
  assigned_tasks: Task[];
  completed_tasks: Task[];
  in_progress_tasks: Task[];
  pending_tasks: Task[];
  overdue_tasks: Task[];
  attendance_exceptions: MissedScanCorrectionRequest[];
  pending_requests: StaffRequest[];
  important_announcements: Circular[];
}
