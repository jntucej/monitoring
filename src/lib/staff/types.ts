// src/lib/staff/types.ts
// Shared types for the CEJOS Staff AI Operations System.

export type StaffMissionStatus =
  | 'REQUESTED'
  | 'PREPARING'
  | 'VALIDATING'
  | 'NEEDS_CORRECTION'
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'EXECUTING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'SAVED_FOR_LATER';

export type StaffOperationType =
  | 'attendance_check_in'
  | 'attendance_check_out'
  | 'attendance_missed_scan'
  | 'duty_acknowledge'
  | 'duty_start'
  | 'duty_pause'
  | 'duty_resume'
  | 'duty_block'
  | 'duty_unblock'
  | 'duty_submit_for_review'
  | 'duty_cancel'
  | 'staff_request_create'
  | 'staff_request_action'
  | 'circular_acknowledge'
  | 'circular_noted'
  | 'profile_update'
  | 'notification_read'
  | 'mess_meal_review'
  | 'mess_interest_poll_vote'
  | 'mess_menu_item_interest'
  | 'support_ticket_create'
  | 'support_ticket_comment'
  | 'announcement_dismiss'
  | 'campus_assistant_query'
  | 'role_request_create'
  | 'responsibility_summary';

export interface StaffAssignmentContext {
  staffId: string;
  staffName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  workplaceId: string | null;
  workplaceName: string | null;
  reportingSupervisorId: string | null;
  reportingSupervisorName: string | null;
  shiftOrWorkingHours: string | null;
  allowedCampusZones: string[];
  permissions: StaffPermissionSet;
  assignedDuties: StaffDutySummary[];
  attendanceState: StaffAttendanceState;
  pendingRequests: StaffRequestSummary[];
  unacknowledgedCirculars: StaffCircularSummary[];
  unreadNotifications: number;
}

export interface StaffPermissionSet {
  canCheckIn: boolean;
  canCheckOut: boolean;
  canSubmitMissedScan: boolean;
  canAcknowledgeDuty: boolean;
  canStartDuty: boolean;
  canPauseDuty: boolean;
  canResumeDuty: boolean;
  canBlockDuty: boolean;
  canUnblockDuty: boolean;
  canSubmitDutyForReview: boolean;
  canCancelDuty: boolean;
  canCreateRequest: boolean;
  canProcessRequest: boolean;
  canAcknowledgeCircular: boolean;
  canNoteCircular: boolean;
  canUpdateOwnProfile: boolean;
  canMarkNotificationRead: boolean;
  canReviewMeal: boolean;
  canVoteInterestPoll: boolean;
  canVoteMenuItemInterest: boolean;
  canCreateSupportTicket: boolean;
  canCommentSupportTicket: boolean;
  canDismissAnnouncement: boolean;
  canUseCampusAssistant: boolean;
  canSubmitRoleRequest: boolean;
}

export interface StaffDutySummary {
  id: string;
  taskId: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  deadline: string | null;
  requiredEvidence: boolean;
  verificationRequired: boolean;
  completionDescription: string | null;
  evidenceUrls: string[];
  assignedBy: string | null;
  workplaceName: string | null;
}

export interface StaffAttendanceState {
  hasActiveInToday: boolean;
  activeInEventId: string | null;
  activeInTimestamp: string | null;
  lastOutTimestamp: string | null;
  workingDurationMinutes: number | null;
  missedScanDisputes: string[];
}

export interface StaffRequestSummary {
  id: string;
  ticketNumber: string | null;
  requestType: string;
  status: string;
  createdAt: string;
  reason: string;
  reportingSupervisorId: string | null;
  approverId: string | null;
}

export interface StaffCircularSummary {
  id: string;
  title: string;
  message: string | null;
  priority: string;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  acknowledgementNote: string | null;
  createdAt: string;
}

export interface StaffPendingOperation {
  operationType: StaffOperationType;
  targetRecordId: string;
  title: string;
  status: string;
  deadline: string | null;
  urgency: 'low' | 'medium' | 'high' | 'urgent';
}

export interface StaffChangeSet {
  id: string;
  missionId: string;
  version: number;
  changeHash: string;
  changes: Record<string, unknown>;
  priorVersionId: string | null;
  confirmed: boolean;
  confirmedBy: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface ConfirmationPayload {
  missionId: string;
  changeSetId: string;
  changeSetVersion: number;
  changeHash: string;
  staffId: string;
  staffName: string | null;
  operationType?: StaffOperationType;
  confirmedAt: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AgentToolCallRecord {
  toolName: string;
  calledAt: string;
  arguments: Record<string, unknown>;
  result: unknown;
}

export interface StaffMission {
  id: string;
  staffId: string;
  operationType: StaffOperationType;
  originalRequest: string;
  status: StaffMissionStatus;
  assignmentContext: StaffAssignmentContext | null;
  extractedData: Record<string, unknown> | null;
  validationResults: Record<string, unknown> | null;
  proposedChanges: Record<string, unknown> | null;
  changeSetId: string | null;
  confirmationIdentity: string | null;
  confirmationAt: string | null;
  executionTxRef: string | null;
  verificationStatus: string;
  notificationStatus: string;
  failureInfo: Record<string, unknown> | null;
  sourceEvidenceIds: string[];
  createdAt: string;
  updatedAt: string;
}