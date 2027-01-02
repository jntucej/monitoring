import { randomBytes } from "crypto";
import { getDbClient } from "@/lib/db";
import { query as pgQuery } from "@/lib/postgres";
import { getPrefs, inQuietHours as prefsQuietCheck } from "@/lib/personalization/prefs";
import { 
  Notification, 
  NotificationType, 
  NotificationChannel,
  NotificationPreferences,
  NotificationTemplate
} from './notification-types';

// Templates
const TEMPLATES: Record<NotificationType, NotificationTemplate> = {
  integrity_issue: {
    id: 'integrity_issue',
    type: 'integrity_issue',
    titleTemplate: '⚠️ Integrity issue: {{rule}}',
    messageTemplate: '{{entity}} ({{entity_id}}) is missing required relationship(s). Severity: {{severity}}. Assigned to {{owner_role}}. Open the Integrity Center to review and fix.',
    defaultChannels: ['in_app', 'push'],
    priority: 'high',
  },
  integrity_resolved: {
    id: 'integrity_resolved',
    type: 'integrity_resolved',
    titleTemplate: '✅ Integrity issue resolved: {{rule}}',
    messageTemplate: '{{entity}} ({{entity_id}}) now has its required relationship(s). The integrity scan verified the fix.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  visitor_arrival: {
    id: 'visitor_arrival',
    type: 'visitor_arrival',
    titleTemplate: '🚪 Visitor Arrived: {{visitorName}}',
    messageTemplate: '{{visitorName}} has arrived to visit {{hostName}} at {{time}}. Purpose: {{purpose}}',
    defaultChannels: ['push', 'sms'],
    priority: 'medium',
  },
  visitor_checkout: {
    id: 'visitor_checkout',
    type: 'visitor_checkout',
    titleTemplate: '👋 Visitor Departed: {{visitorName}}',
    messageTemplate: '{{visitorName}} has checked out at {{time}}. Total stay: {{duration}} hours.',
    defaultChannels: ['push'],
    priority: 'low',
  },
  visitor_overdue: {
    id: 'visitor_overdue',
    type: 'visitor_overdue',
    titleTemplate: '⚠️ Overdue Visitor: {{visitorName}}',
    messageTemplate: '{{visitorName}} has been on campus for {{duration}} hours. Expected check-out time exceeded.',
    defaultChannels: ['push', 'sms'],
    priority: 'high',
  },
  worker_shift_start: {
    id: 'worker_shift_start',
    type: 'worker_shift_start',
    titleTemplate: '⏰ Shift Starting: {{workerName}}',
    messageTemplate: 'Your shift starts at {{shiftTime}}. Please check in at the gate.',
    defaultChannels: ['push', 'sms'],
    priority: 'medium',
  },
  worker_shift_end: {
    id: 'worker_shift_end',
    type: 'worker_shift_end',
    titleTemplate: '⏰ Shift Ending: {{workerName}}',
    messageTemplate: 'Your shift ends at {{shiftTime}}. Please check out at the gate.',
    defaultChannels: ['push'],
    priority: 'low',
  },
  worker_schedule_change: {
    id: 'worker_schedule_change',
    type: 'worker_schedule_change',
    titleTemplate: '📅 Schedule Change: {{workerName}}',
    messageTemplate: 'Your shift has been changed to {{newShiftTime}}.',
    defaultChannels: ['push', 'sms'],
    priority: 'high',
  },
  class_schedule_changed: {
    id: 'class_schedule_changed',
    type: 'class_schedule_changed',
    titleTemplate: '📅 Class Schedule Changed',
    messageTemplate: 'Your class {{className}} is now scheduled for {{startTime}} to {{endTime}}.',
    defaultChannels: ['push', 'sms'],
    priority: 'medium',
  },
  class_cancelled: {
    id: 'class_cancelled',
    type: 'class_cancelled',
    titleTemplate: '❌ Class Cancelled',
    messageTemplate: 'Your class {{className}} scheduled for {{startTime}} has been cancelled.',
    defaultChannels: ['push', 'sms'],
    priority: 'high',
  },
  faculty_absent: {
    id: 'faculty_absent',
    type: 'faculty_absent',
    titleTemplate: '📋 Faculty Absent: {{facultyName}}',
    messageTemplate: '{{facultyName}} has not checked in today. Expected: {{expectedTime}}.',
    defaultChannels: ['push', 'email'],
    priority: 'medium',
  },
  faculty_late: {
    id: 'faculty_late',
    type: 'faculty_late',
    titleTemplate: '⏰ Faculty Late: {{facultyName}}',
    messageTemplate: '{{facultyName}} checked in late at {{actualTime}}. Expected: {{expectedTime}}.',
    defaultChannels: ['push'],
    priority: 'low',
  },
  student_absent: {
    id: 'student_absent',
    type: 'student_absent',
    titleTemplate: '📚 Student Absent: {{studentName}}',
    messageTemplate: '{{studentName}} ({{roll}}) was marked absent for {{className}} on {{date}}. Reason: {{reason}}.',
    defaultChannels: ['push', 'sms'],
    priority: 'medium',
  },
  student_late: {
    id: 'student_late',
    type: 'student_late',
    titleTemplate: '⏰ Student Late: {{studentName}}',
    messageTemplate: '{{studentName}} ({{roll}}) was marked late for {{className}} on {{date}}.',
    defaultChannels: ['push'],
    priority: 'low',
  },
  gate_offline: {
    id: 'gate_offline',
    type: 'gate_offline',
    titleTemplate: '🚨 Gate Offline: {{locationName}}',
    messageTemplate: '{{locationName}} has been offline for {{duration}} minutes. Please investigate.',
    defaultChannels: ['push', 'sms', 'email'],
    priority: 'critical',
  },
  gate_online: {
    id: 'gate_online',
    type: 'gate_online',
    titleTemplate: '✅ Gate Online: {{locationName}}',
    messageTemplate: '{{locationName}} is back online.',
    defaultChannels: ['push'],
    priority: 'medium',
  },
  emergency_broadcast: {
    id: 'emergency_broadcast',
    type: 'emergency_broadcast',
    titleTemplate: '🚨 EMERGENCY: {{title}}',
    messageTemplate: '{{message}}',
    defaultChannels: ['push', 'sms', 'email'],
    priority: 'critical',
  },
  pass_approved: {
    id: 'pass_approved',
    type: 'pass_approved',
    titleTemplate: '✅ Pass Approved: {{studentName}}',
    messageTemplate: 'Your gate pass request for {{reason}} has been approved.',
    defaultChannels: ['push'],
    priority: 'medium',
  },
  pass_rejected: {
    id: 'pass_rejected',
    type: 'pass_rejected',
    titleTemplate: '❌ Pass Rejected: {{studentName}}',
    messageTemplate: 'Your gate pass request for {{reason}} has been rejected. Reason: {{comment}}',
    defaultChannels: ['push'],
    priority: 'medium',
  },
  entry_recorded: {
    id: 'entry_recorded',
    type: 'entry_recorded',
    titleTemplate: '🚪 Entry Recorded: {{personName}}',
    messageTemplate: '{{personName}} entered campus at {{time}} via {{locationName}}.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  exit_recorded: {
    id: 'exit_recorded',
    type: 'exit_recorded',
    titleTemplate: '🚪 Exit Recorded: {{personName}}',
    messageTemplate: '{{personName}} exited campus at {{time}} via {{locationName}}.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  birthday: {
    id: 'birthday',
    type: 'birthday',
    titleTemplate: '🎂 Happy Birthday, {{name}}!',
    messageTemplate: 'Wishing you a wonderful birthday and a great year ahead. — JNTUH CEJ',
    defaultChannels: ['in_app', 'push'],
    priority: 'low',
  },
  'class.next': {
    id: 'class.next',
    type: 'class.next',
    titleTemplate: '⏰ Next class starting soon',
    messageTemplate: '{{periodLabel}} in {{hall}}. Get there on time.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'class.review.prompt': {
    id: 'class.review.prompt',
    type: 'class.review.prompt',
    titleTemplate: 'How was that class?',
    messageTemplate: 'Tap to share a quick review of the class you just attended.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'class.confirmation.requested': {
    id: 'class.confirmation.requested',
    type: 'class.confirmation.requested',
    titleTemplate: 'Confirm your class',
    messageTemplate: 'Confirm you will teach {{periodLabel}} in {{hall}} at {{startTime}}.',
    defaultChannels: ['in_app'],
    priority: 'medium',
  },
  'class.confirmation.confirmed': {
    id: 'class.confirmation.confirmed',
    type: 'class.confirmation.confirmed',
    titleTemplate: 'Class confirmed',
    messageTemplate: 'Your scheduled class for {{sessionDate}} is confirmed.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'class.confirmation.no_show': {
    id: 'class.confirmation.no_show',
    type: 'class.confirmation.no_show',
    titleTemplate: 'Class confirmation overdue',
    messageTemplate: 'A scheduled class for {{sessionDate}} (Period {{periodNo}}) was not confirmed in time.',
    defaultChannels: ['in_app'],
    priority: 'high',
  },
  'assignment.created': {
    id: 'assignment.created',
    type: 'assignment.created',
    titleTemplate: 'New assignment',
    messageTemplate: '{{title}} is due {{dueAt}}. Open to view and submit.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'assignment.due.soon': {
    id: 'assignment.due.soon',
    type: 'assignment.due.soon',
    titleTemplate: 'Assignment due soon',
    messageTemplate: '{{title}} is due in about an hour. Don’t forget to submit.',
    defaultChannels: ['in_app'],
    priority: 'medium',
  },
  'assignment.pending': {
    id: 'assignment.pending',
    type: 'assignment.pending',
    titleTemplate: 'Review outstanding assignments',
    messageTemplate: '{{title}} is past due — confirm who has and has not submitted.',
    defaultChannels: ['in_app'],
    priority: 'medium',
  },
  'assignment.reply': {
    id: 'assignment.reply',
    type: 'assignment.reply',
    titleTemplate: 'Assignment feedback',
    messageTemplate: 'Your submission of {{title}} was graded with feedback.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'marks.published': {
    id: 'marks.published',
    type: 'marks.published',
    titleTemplate: 'New marks published',
    messageTemplate: 'New {{examType}} marks for {{subjectCode}} are available in your academic performance view.',
    defaultChannels: ['in_app'],
    priority: 'low',
  },
  'marks.disputed': {
    id: 'marks.disputed',
    type: 'marks.disputed',
    titleTemplate: 'Marks dispute raised',
    messageTemplate: 'A dispute was raised on your {{examType}} marks for {{subjectCode}}. Review the student’s note and respond.',
    defaultChannels: ['in_app'],
    priority: 'high',
  },
  'assignment.disputed': {
    id: 'assignment.disputed',
    type: 'assignment.disputed',
    titleTemplate: 'Assignment grade disputed',
    messageTemplate: 'A student disputed a grade you entered. Review their note and re-grade or respond.',
    defaultChannels: ['in_app'],
    priority: 'high',
  },
};

export function isQuietHours(quietHours?: { start: string; end: string } | null, date = new Date()): boolean {
  if (!quietHours || !quietHours.start || !quietHours.end) return false;
  const currentMinutes = date.getHours() * 60 + date.getMinutes();

  const [startH, startM] = quietHours.start.split(':').map(Number);
  const [endH, endM] = quietHours.end.split(':').map(Number);
  const startMinutes = (startH || 0) * 60 + (startM || 0);
  const endMinutes = (endH || 0) * 60 + (endM || 0);

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  } else {
    // Overnight quiet hours, e.g. 22:00 to 07:00
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }
}

// Send a notification
export async function sendNotification(
  type: NotificationType,
  recipientId: string,
  recipientType: 'person' | 'role' | 'department' | 'all',
  data: Record<string, any>,
  channels?: NotificationChannel[]
): Promise<Notification | null> {
  try {
    const template = TEMPLATES[type];
    if (!template) {
      console.error(`No template found for notification type: ${type}`);
      return null;
    }

    // Check preferences (legacy notification_preferences + new personalization_prefs)
    const { data: prefs } = await getDbClient()
      .from('notification_preferences')
      .select('*')
      .eq('user_id', recipientId)
      .single();

    const userPrefs = prefs as NotificationPreferences | null;
    const enabledChannels = channels || template.defaultChannels;

    // Quiet-hours gate: use the personalization prefs (4 explicit settings)
    // if available, fall back to legacy notification_preferences.
    const newPrefs = await getPrefs(recipientId);
    const legacyQuiet = userPrefs?.quietHours
      ? isQuietHours(userPrefs.quietHours)
      : false;
    const inQuietHours = legacyQuiet || prefsQuietCheck(newPrefs);

    const finalChannels = enabledChannels.filter(channel => {
      if (!userPrefs) return true;
      if (userPrefs.channels?.[channel] === false) return false;
      // Intrusive channels (push, sms, telegram) silenced during quiet hours
      // unless critical priority. P0 (audit-chain broken, child curfew,
      // leave expiring, device down mid-shift) is 'critical' and never
      // silenced — the trust contract: if it rings, it expires.
      if (inQuietHours && template.priority !== 'critical' && (channel === 'push' || channel === 'sms')) {
        return false;
      }
      return true;
    });

    // Render template
    let title = template.titleTemplate;
    let message = template.messageTemplate;

    for (const [key, value] of Object.entries(data)) {
      title = title.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
      message = message.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
    }

    const notifId = `notif_${Date.now()}_${randomBytes(4).toString("hex")}`;
    const newNotifObj: Notification = {
      id: notifId,
      type,
      priority: template.priority,
      title,
      message,
      recipientId,
      recipientType,
      channels: finalChannels,
      data,
      readAt: undefined,
      createdAt: new Date().toISOString(),
    };

    // Create notification record in DB
    // DB CHECK (schema.sql:244) allows only 'user','role','department','all','parent'
    // (historical fix 20261030000004 retired 'person' in favor of 'user'). The
    // in-memory 'person' type means "a specific user" and must persist as 'user'
    // — persisting 'person' violated the CHECK and every insert failed, so all
    // scoped-publish call sites dropped rows while reporting success (INTG-01).
    const dbRecipientType =
      recipientType === "person" ? "user" : recipientType;
    const { data: notification, error } = await getDbClient()
      .from('notifications')
      .insert({
        id: notifId,
        type,
        priority: template.priority,
        title,
        message,
        recipient_id: recipientId,
        recipient_type: dbRecipientType,
        channels: finalChannels.length ? '{' + finalChannels.join(',') + '}' : '{}',
        data: data,
        read_at: null,
        created_at: newNotifObj.createdAt,
      })
      .select()
      .single();

    if (error) {
      // Keep the in-memory fallback, but make the failure observable: a CHECK
      // violation here means the row was NOT persisted and channel delivery
      // was skipped (silent-drop anti-pattern, INTG-01).
      console.error(
        `[notification-service] DB persist FAILED for ${type} (recipient_type=${dbRecipientType}); ` +
          `in-memory instance returned WITHOUT channel delivery:`,
        error
      );
      return newNotifObj;
    }

    const createdNotif: Notification = {
      id: notification.id,
      type: notification.type,
      priority: notification.priority,
      title: notification.title,
      message: notification.message,
      recipientId: notification.recipient_id,
      recipientType: notification.recipient_type,
      channels: notification.channels || finalChannels,
      data: notification.data,
      readAt: notification.read_at,
      createdAt: notification.created_at,
    };

    // Send via channels
    await deliverNotification(createdNotif, finalChannels);

    return createdNotif;
  } catch (error) {
    console.error('Error sending notification:', error);
    return null;
  }
}

// Deliver via channels
async function deliverNotification(notification: Notification, channels: NotificationChannel[]) {
  for (const channel of channels) {
    try {
      switch (channel) {
        case 'push':
          await sendPushNotification(notification);
          break;
        case 'sms':
          await sendSMSNotification(notification);
          break;
        case 'email':
          await sendEmailNotification(notification);
          break;
        case 'in_app':
          break;
      }
    } catch (error) {
      console.error(`Error delivering via ${channel}:`, error);
    }
  }

  await getDbClient()
    .from('notifications')
    .update({ delivered_at: new Date().toISOString() })
    .eq('id', notification.id);
}

async function sendPushNotification(notification: Notification) {
  console.log(`[PUSH] ${notification.title}: ${notification.message}`);
  await getDbClient()
    .from('notification_push_queue')
    .insert({
      notification_id: notification.id,
      user_id: notification.recipientId,
      title: notification.title,
      message: notification.message,
      data: notification.data,
      created_at: new Date().toISOString(),
    });
}

async function sendSMSNotification(notification: Notification) {
  console.log(`[SMS] ${notification.title}: ${notification.message}`);
  const { data: person } = await getDbClient()
    .from('users')
    .select('phone')
    .eq('unique_id', notification.recipientId)
    .single();

  if (person?.phone) {
    await getDbClient()
      .from('notification_sms_queue')
      .insert({
        notification_id: notification.id,
        phone_number: person.phone,
        message: `${notification.title}\n${notification.message}`,
        created_at: new Date().toISOString(),
      });
  }
}

async function sendEmailNotification(notification: Notification) {
  console.log(`[EMAIL] ${notification.title}: ${notification.message}`);

  // Phase 2 (M6 + Workstream C): use the secure producer boundary instead of
  // a direct queue INSERT. enqueue_email() is a SECURITY DEFINER function
  // that:
  //   - requires session_user = 'gate_app' (server-verified login identity)
  //   - requires app.auth_verified = '1' (a signed token was verified)
  //   - allowlists the producer_type against notification_producers
  //   - server-resolves the recipient email from users (no arbitrary email)
  //   - validates and bounds subject/body
  // The caller must have set app.current_user_id to an ACTIVE user UUID and
  // app.auth_verified to '1' on the transaction-local connection before
  // calling this. The recipient is identified by user UUID, not by email.
  const { data: recipient } = await getDbClient()
    .from('users')
    .select('id')
    .eq('unique_id', notification.recipientId)
    .single();

  if (recipient?.id) {
    await pgQuery(
      `SELECT enqueue_email($1, $2, $3, $4, NULL, false)`,
      [
        recipient.id,
        notification.title.slice(0, 255),
        notification.message.slice(0, 10000),
        'system',
      ],
      // The authenticated context (app.auth_verified, app.current_user_id)
      // is established by the caller's transaction before this point.
      // authVerified: true signals to postgres.ts that the signed token was
      // verified; it sets app.auth_verified='1' on the connection.
      { authVerified: true },
    );
  }
}

// Get user notifications
export async function getNotifications(
  userId: string,
  limit: number = 50,
  unreadOnly: boolean = false
): Promise<Notification[]> {
  let query = getDbClient()
    .from('notifications')
    .select('*')
    .or(`recipient_id.eq.${userId},recipient_id.eq.all`)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (unreadOnly) {
    query = query.is('read_at', null);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching notifications:', error);
    return [];
  }

  return (data || []).map((n: any) => ({
    id: n.id,
    type: n.type,
    priority: n.priority,
    title: n.title,
    message: n.message,
    recipientId: n.recipient_id,
    recipientType: n.recipient_type,
    channels: n.channels || [],
    data: n.data,
    readAt: n.read_at,
    deliveredAt: n.delivered_at,
    createdAt: n.created_at,
  }));
}

// Mark notification as read
export async function markNotificationRead(notificationId: string): Promise<boolean> {
  const { error } = await getDbClient()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);

  if (error) {
    console.error('Error marking notification as read:', error);
    return false;
  }
  return true;
}

// Mark all notifications as read
export async function markAllNotificationsRead(userId: string): Promise<boolean> {
  const { error } = await getDbClient()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .or(`recipient_id.eq.${userId},recipient_id.eq.all`)
    .is('read_at', null);

  if (error) {
    console.error('Error marking all notifications as read:', error);
    return false;
  }
  return true;
}

// Get unread count
export async function getUnreadCount(userId: string): Promise<number> {
  const { count, error } = await getDbClient()
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .or(`recipient_id.eq.${userId},recipient_id.eq.all`)
    .is('read_at', null);

  if (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
  return count || 0;
}

// Get notification preferences
export async function getNotificationPreferences(
  userId: string
): Promise<NotificationPreferences | null> {
  const { data, error } = await getDbClient()
    .from('notification_preferences')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error || !data) {
    return {
      userId,
      channels: { push: true, sms: true, email: true, in_app: true },
      types: {
        visitor_arrival: true,
        visitor_checkout: true,
        visitor_overdue: true,
        worker_shift_start: true,
        worker_shift_end: true,
        worker_schedule_change: true,
        class_schedule_changed: true,
        class_cancelled: true,
        faculty_absent: true,
        faculty_late: true,
        student_absent: true,
        student_late: true,
        gate_offline: true,
        gate_online: true,
        emergency_broadcast: true,
        pass_approved: true,
        pass_rejected: true,
        birthday: true,
      },
    };
  }

  return {
    userId: data.user_id,
    channels: data.channels || { push: true, sms: true, email: true, in_app: true },
    types: data.types || {},
    quietHours: data.quiet_hours,
  };
}

// Update notification preferences
export async function updateNotificationPreferences(
  userId: string,
  preferences: Partial<NotificationPreferences>
): Promise<boolean> {
  const { error } = await getDbClient()
    .from('notification_preferences')
    .upsert({
      user_id: userId,
      channels: preferences.channels,
      types: preferences.types,
      quiet_hours: preferences.quietHours,
      updated_at: new Date().toISOString(),
    });

  if (error) {
    console.error('Error updating notification preferences:', error);
    return false;
  }
  return true;
}

// Send visitor arrival notification
export async function notifyVisitorArrival(
  visitorName: string,
  hostName: string,
  hostId: string,
  purpose: string,
  visitorId: string
): Promise<Notification | null> {
  return sendNotification(
    'visitor_arrival',
    hostId,
    'person',
    {
      visitorName,
      hostName,
      time: new Date().toLocaleString(),
      purpose,
      visitorId,
    }
  );
}

// Send overdue visitor notification
export async function notifyOverdueVisitor(
  visitorName: string,
  visitorId: string,
  hostName: string,
  hostId: string,
  duration: number
): Promise<Notification | null> {
  return sendNotification(
    'visitor_overdue',
    hostId,
    'person',
    {
      visitorName,
      visitorId,
      hostName,
      duration: duration.toFixed(1),
      time: new Date().toLocaleString(),
    }
  );
}

// Send worker shift notification
export async function notifyWorkerShift(
  workerName: string,
  workerId: string,
  shiftTime: string,
  type: 'start' | 'end'
): Promise<Notification | null> {
  return sendNotification(
    type === 'start' ? 'worker_shift_start' : 'worker_shift_end',
    workerId,
    'person',
    {
      workerName,
      workerId,
      shiftTime,
    }
  );
}

// Send emergency broadcast
export async function sendEmergencyBroadcast(
  title: string,
  message: string,
  recipientType: 'all' | 'role' | 'department' = 'all',
  targetId?: string
): Promise<Notification | null> {
  return sendNotification(
    'emergency_broadcast',
    targetId || 'all',
    recipientType,
    {
      title,
      message,
      time: new Date().toLocaleString(),
    },
    ['push', 'sms', 'email']
  );
}

// Send faculty absence alert
export async function notifyFacultyAbsence(
  facultyName: string,
  facultyId: string,
  hodId: string,
  expectedTime: string
): Promise<Notification | null> {
  return sendNotification(
    'faculty_absent',
    hodId,
    'person',
    {
      facultyName,
      facultyId,
      expectedTime,
      date: new Date().toLocaleDateString(),
    }
  );
}

/**
 * Notify a student's mentor/HOD that a student was marked absent.
 * Also sends to the student themselves so they're aware.
 */
export async function notifyStudentAbsent(
  studentName: string,
  studentId: string,
  roll: string,
  className: string,
  recipientId: string,
  reason?: string
): Promise<Notification | null> {
  return sendNotification(
    'student_absent',
    recipientId,
    'person',
    {
      studentName,
      studentId,
      roll,
      className,
      date: new Date().toLocaleDateString(),
      reason: reason ?? 'Not specified',
    }
  );
}

/**
 * Notify a student that they were marked late for a class.
 */
export async function notifyStudentLate(
  studentName: string,
  studentId: string,
  roll: string,
  className: string,
  recipientId: string
): Promise<Notification | null> {
  return sendNotification(
    'student_late',
    recipientId,
    'person',
    {
      studentName,
      studentId,
      roll,
      className,
      date: new Date().toLocaleDateString(),
    }
  );
}
