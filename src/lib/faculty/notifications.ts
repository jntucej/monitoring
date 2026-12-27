// src/lib/faculty/notifications.ts
// Faculty notification integration with existing CEJOS notification bus.
// Reuses publishNotification from src/lib/notifications/bus.ts — no parallel
// notification subsystem. Student/parent notifications only fire after
// successful committed execution.

import { publishNotification } from "@/lib/notifications/bus";
import { addNotification } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

export type FacultyNotificationEvent =
  | 'task_prepared'
  | 'review_required'
  | 'confirmation_required'
  | 'deadline_approaching'
  | 'deadline_missed'
  | 'faculty_requested_correction'
  | 'operation_confirmed'
  | 'operation_executed'
  | 'verification_failed'
  | 'student_notification_dispatched';

interface NotifyInput {
  auth: AuthContext;
  event: FacultyNotificationEvent;
  missionId: string;
  title: string;
  message: string;
  payload?: Record<string, unknown>;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  channels?: ('in_app' | 'push' | 'email')[];
  /** When true, this is a student/parent notification (only after execution). */
  isStudentNotification?: boolean;
}

/** Send a faculty-facing notification. Never a student/parent notification
 * unless isStudentNotification is true AND the operation has been verified. */
export async function notifyFaculty({
  auth,
  event,
  missionId,
  title,
  message,
  payload = {},
  priority = 'normal',
  channels = ['in_app'],
  isStudentNotification = false,
}: NotifyInput): Promise<void> {
  const scope = `user:${auth.userId}`;

  await publishNotification({
    eventType: `faculty_${event}`,
    scope,
    payload: {
      missionId,
      event,
      facultyId: auth.userId,
      ...payload,
    },
    title,
    message,
    channels,
    priority,
    actorRole: 'faculty',
    actorId: auth.userId,
  }).catch(() => {});

  // Also persist via addNotification for in-app dashboard counts
  await addNotification(
    'user',
    auth.userId,
    `faculty_${event}`,
    title,
    message,
  ).catch(() => {});
}

/** Notify that a task has been prepared by AI and awaits faculty review. */
export async function notifyTaskPrepared({
  auth,
  missionId,
  operationType,
  deadline,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
  deadline?: string;
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'task_prepared',
    missionId,
    title: 'AI-prepared task ready for review',
    message: `Your ${operationType} operation has been prepared and awaits your review.`,
    payload: { operationType, deadline },
    priority: 'normal',
  });
}

/** Notify that faculty confirmation is required. */
export async function notifyConfirmationRequired({
  auth,
  missionId,
  operationType,
  deadline,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
  deadline?: string;
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'confirmation_required',
    missionId,
    title: 'Confirmation required',
    message: `Please confirm your ${operationType} operation before the deadline.`,
    payload: { operationType, deadline },
    priority: 'high',
  });
}

/** Notify that a deadline is approaching. */
export async function notifyDeadlineApproaching({
  auth,
  missionId,
  operationType,
  deadline,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
  deadline: string;
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'deadline_approaching',
    missionId,
    title: 'Deadline approaching',
    message: `The confirmation deadline for ${operationType} is approaching.`,
    payload: { operationType, deadline },
    priority: 'urgent',
  });
}

/** Notify that a deadline has been missed. */
export async function notifyDeadlineMissed({
  auth,
  missionId,
  operationType,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'deadline_missed',
    missionId,
    title: 'Deadline missed',
    message: `The confirmation deadline for ${operationType} has passed. Attendance was not confirmed.`,
    payload: { operationType },
    priority: 'urgent',
  });
}

/** Notify that an operation was executed successfully. */
export async function notifyOperationExecuted({
  auth,
  missionId,
  operationType,
  verificationStatus,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
  verificationStatus: 'verified' | 'failed';
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'operation_executed',
    missionId,
    title: verificationStatus === 'verified' ? 'Operation completed' : 'Operation verification failed',
    message: verificationStatus === 'verified'
      ? `Your ${operationType} operation has been executed and verified.`
      : `Your ${operationType} operation executed but verification failed. Please review.`,
    payload: { operationType, verificationStatus },
    priority: verificationStatus === 'verified' ? 'normal' : 'high',
  });
}

/** Notify that student notifications were dispatched after execution. */
export async function notifyStudentNotificationsDispatched({
  auth,
  missionId,
  operationType,
  recipientCount,
}: {
  auth: AuthContext;
  missionId: string;
  operationType: string;
  recipientCount: number;
}): Promise<void> {
  await notifyFaculty({
    auth,
    event: 'student_notification_dispatched',
    missionId,
    title: 'Student notifications sent',
    message: `Notifications dispatched to ${recipientCount} recipient(s) for ${operationType}.`,
    payload: { operationType, recipientCount },
    priority: 'low',
    isStudentNotification: true,
  });
}
