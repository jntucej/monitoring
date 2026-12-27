// src/lib/staff/context-resolver.ts
// Staff Assignment Context Resolver.
// Resolves the authenticated staff member's complete context:
// identity, department, workplace, reporting supervisor, assigned duties,
// attendance state, pending requests, unacknowledged circulars, unread
// notifications count, and permission boundaries. Backend authorization and
// RLS remain authoritative.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  StaffAssignmentContext,
  StaffPermissionSet,
  StaffDutySummary,
  StaffAttendanceState,
  StaffRequestSummary,
  StaffCircularSummary,
} from "./types";

interface ProfileDbRow {
  staff_id: string;
  employee_code: string | null;
  full_name: string | null;
  staff_category: string | null;
  designation: string | null;
  system_role_key: string | null;
  employment_type: string | null;
  primary_department: string | null;
  desk_unit: string | null;
  block_or_zone: string | null;
  reporting_to_role: string | null;
  reporting_to_staff_id: string | null;
  escalation_sla_hours: number | null;
  shift_or_working_hours: string | null;
  allowed_campus_zones: string[] | null;
  verified_phone: string | null;
  verified_email: string | null;
  emergency_contact: string | null;
  notification_channel: string | null;
}

/** Resolve the full staff context for an authenticated user. */
export async function resolveStaffContext(auth: AuthContext): Promise<StaffAssignmentContext> {
  // ── 1. Staff identity & profile ─────────────────────────────────────────
  const profileRes = await query<ProfileDbRow>(
    `SELECT staff_id, employee_code, full_name, staff_category, designation,
            system_role_key, employment_type, primary_department, desk_unit,
            block_or_zone, reporting_to_role, reporting_to_staff_id,
            escalation_sla_hours, shift_or_working_hours, allowed_campus_zones,
            verified_phone, verified_email, emergency_contact, notification_channel
       FROM public.staff_profiles
      WHERE staff_id = $1::uuid
      LIMIT 1`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  const profile = profileRes.rows[0] ?? null;

  const staffName = profile?.full_name ?? null;
  const departmentId = null; // staff_profiles uses primary_department (text), not FK
  const departmentName = profile?.primary_department ?? null;
  const workplaceId = null;
  const workplaceName = profile?.desk_unit ?? null;
  const reportingSupervisorId = profile?.reporting_to_staff_id ?? null;

  // Resolve supervisor name
  let reportingSupervisorName: string | null = null;
  if (reportingSupervisorId) {
    const supRes = await query<{ full_name: string | null }>(
      `SELECT full_name FROM public.staff_profiles WHERE staff_id = $1::uuid LIMIT 1`,
      [reportingSupervisorId],
    ).catch(() => ({ rows: [] }));
    reportingSupervisorName = supRes.rows[0]?.full_name ?? null;
  }

  // ── 2. Assigned duties ───────────────────────────────────────────────────
  const dutiesRes = await query<{
    id: string;
    task_id: string;
    title: string;
    description: string | null;
    priority: string;
    status: string;
    deadline: string | null;
    required_evidence: boolean;
    verification_required: boolean;
    completion_description: string | null;
    evidence_urls: string[] | null;
    assigned_by: string | null;
    workplace_name: string | null;
  }>(
    `SELECT id, task_id, title, description, priority, status, deadline,
            required_evidence, verification_required, completion_description,
            evidence_urls, assigned_by, workplace_name
       FROM public.staff_tasks
      WHERE assigned_to = $1::uuid
        AND status NOT IN ('completed','cancelled')
      ORDER BY
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
        deadline ASC NULLS LAST
      LIMIT 100`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  const assignedDuties: StaffDutySummary[] = dutiesRes.rows.map((r) => ({
    id: r.id,
    taskId: r.task_id,
    title: r.title,
    description: r.description,
    priority: r.priority,
    status: r.status,
    deadline: r.deadline,
    requiredEvidence: r.required_evidence,
    verificationRequired: r.verification_required,
    completionDescription: r.completion_description,
    evidenceUrls: r.evidence_urls ?? [],
    assignedBy: r.assigned_by,
    workplaceName: r.workplace_name,
  }));

  // ── 3. Attendance state ──────────────────────────────────────────────────
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayIso = todayStart.toISOString();

  const inRes = await query<{ id: string; timestamp: string }>(
    `SELECT id, timestamp
       FROM public.movement_logs
      WHERE user_id = $1::uuid
        AND direction = 'IN'
        AND timestamp >= $2::timestamptz
      ORDER BY timestamp DESC
      LIMIT 1`,
    [auth.userId, todayIso],
  ).catch(() => ({ rows: [] }));

  const outRes = await query<{ timestamp: string }>(
    `SELECT timestamp
       FROM public.movement_logs
      WHERE user_id = $1::uuid
        AND direction = 'OUT'
        AND timestamp >= $2::timestamptz
      ORDER BY timestamp DESC
      LIMIT 1`,
    [auth.userId, todayIso],
  ).catch(() => ({ rows: [] }));

  const activeIn = inRes.rows[0];
  const lastOut = outRes.rows[0];

  // Check if there's an OUT after the last IN
  const hasActiveInToday = !!activeIn && (!lastOut || new Date(lastOut.timestamp) < new Date(activeIn.timestamp));

  let workingDurationMinutes: number | null = null;
  if (activeIn && lastOut && new Date(lastOut.timestamp) > new Date(activeIn.timestamp)) {
    workingDurationMinutes = Math.round(
      (new Date(lastOut.timestamp).getTime() - new Date(activeIn.timestamp).getTime()) / 60000,
    );
  }

  const disputesRes = await query<{ id: string }>(
    `SELECT id FROM public.attendance_disputes WHERE staff_id = $1::uuid AND status IN ('pending','submitted')`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  const attendanceState: StaffAttendanceState = {
    hasActiveInToday,
    activeInEventId: hasActiveInToday ? activeIn.id : null,
    activeInTimestamp: hasActiveInToday ? activeIn.timestamp : null,
    lastOutTimestamp: lastOut?.timestamp ?? null,
    workingDurationMinutes,
    missedScanDisputes: disputesRes.rows.map((r) => r.id),
  };

  // ── 4. Pending requests ──────────────────────────────────────────────────
  const reqRes = await query<{
    id: string;
    ticket_number: string | null;
    request_type: string;
    status: string;
    created_at: string;
    reason: string;
    reporting_supervisor_id: string | null;
    approver_id: string | null;
  }>(
    `SELECT id, ticket_number, request_type, status, created_at::text, reason,
            reporting_supervisor_id, approver_id
       FROM public.staff_requests
      WHERE staff_id = $1::uuid
        AND status NOT IN ('completed','rejected','expired','cancelled')
      ORDER BY created_at DESC
      LIMIT 50`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  const pendingRequests: StaffRequestSummary[] = reqRes.rows.map((r) => ({
    id: r.id,
    ticketNumber: r.ticket_number,
    requestType: r.request_type,
    status: r.status,
    createdAt: r.created_at,
    reason: r.reason,
    reportingSupervisorId: r.reporting_supervisor_id,
    approverId: r.approver_id,
  }));

  // ── 5. Unacknowledged circulars ──────────────────────────────────────────
  const circRes = await query<{
    id: string;
    title: string;
    message: string | null;
    priority: string;
    created_at: string;
    acknowledged_at: string | null;
    acknowledgement_note: string | null;
  }>(
    `SELECT a.id, a.title, a.message, a.priority, a.created_at::text,
            ack.acknowledged_at::text, ack.acknowledgement_note
       FROM public.announcements a
       LEFT JOIN public.announcement_acknowledgements ack
         ON ack.announcement_id = a.id AND ack.staff_id = $1::uuid
      WHERE a.is_published = TRUE
        AND (a.expires_at IS NULL OR a.expires_at >= NOW())
        AND (a.scheduled_at IS NULL OR a.scheduled_at <= NOW())
      ORDER BY a.created_at DESC
      LIMIT 50`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  const unacknowledgedCirculars: StaffCircularSummary[] = circRes.rows
    .filter((r) => !r.acknowledged_at)
    .map((r) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      priority: r.priority,
      acknowledged: false,
      acknowledgedAt: null,
      acknowledgementNote: null,
      createdAt: r.created_at,
    }));

  // ── 6. Unread notifications count ────────────────────────────────────────
  const notifRes = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM public.notifications
      WHERE (recipient_id = $1::uuid OR recipient_type = 'all')
        AND read_at IS NULL`,
    [auth.userId],
  ).catch(() => ({ rows: [{ count: '0' }] }));

  const unreadNotifications = parseInt(notifRes.rows[0]?.count ?? '0', 10) || 0;

  // ── 7. Permissions ───────────────────────────────────────────────────────
  const permissions: StaffPermissionSet = {
    canCheckIn: true,
    canCheckOut: true,
    canSubmitMissedScan: true,
    canAcknowledgeDuty: true,
    canStartDuty: true,
    canPauseDuty: true,
    canResumeDuty: true,
    canBlockDuty: true,
    canUnblockDuty: true,
    canSubmitDutyForReview: true,
    canCancelDuty: true,
    canCreateRequest: true,
    canProcessRequest: false, // resolved per-request at execution time
    canAcknowledgeCircular: true,
    canNoteCircular: true,
    canUpdateOwnProfile: true,
    canMarkNotificationRead: true,
    canReviewMeal: true,
    canVoteInterestPoll: true,
    canVoteMenuItemInterest: true,
    canCreateSupportTicket: true,
    canCommentSupportTicket: true,
    canDismissAnnouncement: true,
    canUseCampusAssistant: true,
    canSubmitRoleRequest: true,
  };

  return {
    staffId: auth.userId,
    staffName,
    departmentId,
    departmentName,
    workplaceId,
    workplaceName,
    reportingSupervisorId,
    reportingSupervisorName,
    shiftOrWorkingHours: profile?.shift_or_working_hours ?? null,
    allowedCampusZones: profile?.allowed_campus_zones ?? [],
    permissions,
    assignedDuties,
    attendanceState,
    pendingRequests,
    unacknowledgedCirculars,
    unreadNotifications,
  };
}