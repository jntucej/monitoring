// src/lib/faculty/types.ts
// Shared types for the CEJOS Faculty AI Operations System.

export type FacultyMissionStatus =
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

export type FacultyOperationType =
  | 'attendance_daily'
  | 'attendance_confirm'
  | 'attendance_dispute'
  | 'attendance_amend'
  | 'marks_submit'
  | 'marks_propose'
  | 'class_request'
  | 'event_permission'
  | 'mentee_summary'
  | 'schedule_swap'
  | 'class_cancel'
  | 'class_review'
  | 'class_chat_draft'
  | 'profile_import';

export interface FacultyAssignmentContext {
  facultyId: string;
  facultyName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  classes: FacultyClassAssignment[];
  subjects: FacultySubjectAssignment[];
  scheduledSessions: FacultyScheduledSession[];
  pendingOperations: FacultyPendingOperation[];
  permissions: FacultyPermissionSet;
}

export interface FacultyClassAssignment {
  classId: string;
  classLabel: string;
  departmentId: string;
  year: number | null;
  section: string | null;
  role: 'class_teacher' | 'subject_faculty' | 'both';
  subjectCodes: string[];
  isActive: boolean;
}

export interface FacultySubjectAssignment {
  subjectCode: string;
  subjectName: string | null;
  departmentId: string;
  classIds: string[];
}

export interface FacultyScheduledSession {
  sessionId: string;
  classId: string;
  classLabel: string;
  subjectCode: string;
  subjectLabel: string;
  date: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  roomNumber: string | null;
  status: 'scheduled' | 'confirmed' | 'cancelled' | 'swapped';
  attendanceMarked: boolean;
}

export interface FacultyPendingOperation {
  id: string;
  type: string;
  title: string;
  deadline: string | null;
  classId: string | null;
  subjectCode: string | null;
  urgency: 'low' | 'medium' | 'high' | 'urgent';
}

export interface FacultyPermissionSet {
  canMarkAttendance: boolean;
  canSubmitMarks: boolean;
  canAmendLockedAttendance: boolean;
  canResolveDisputes: boolean;
  canRequestScheduleSwap: boolean;
  canRequestClassCancellation: boolean;
  canSignEventPermissions: boolean;
  canManageMentees: boolean;
}

export interface FacultyMission {
  id: string;
  facultyId: string;
  operationType: FacultyOperationType;
  originalRequest: string;
  status: FacultyMissionStatus;
  assignmentContext: FacultyAssignmentContext;
  extractedData: Record<string, unknown>;
  validationResults: Record<string, unknown>;
  proposedChanges: Record<string, unknown>;
  changeSetId: string | null;
  confirmationIdentity: string | null;
  confirmationAt: string | null;
  executionTxRef: string | null;
  verificationStatus: 'pending' | 'verified' | 'failed';
  notificationStatus: string;
  failureInfo: Record<string, unknown>;
  sourceEvidenceIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FacultyChangeSet {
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

export interface FacultyUploadedEvidence {
  id: string;
  missionId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath: string;
  ocrResult: Record<string, unknown>;
  pageRefs: Record<string, unknown>;
  uploadedAt: string;
}

export interface ConfirmationPayload {
  missionId: string;
  changeSetId: string;
  changeSetVersion: number;
  changeHash: string;
  facultyId: string;
  facultyName: string | null;
  confirmedAt: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AgentToolCallRecord {
  missionId: string | null;
  toolName: string;
  inputArgs: Record<string, unknown>;
  result: Record<string, unknown> | null;
  status: 'pending' | 'ok' | 'denied' | 'error';
  latencyMs: number | null;
}
