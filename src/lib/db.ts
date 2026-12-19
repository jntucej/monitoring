/* eslint-disable */
import { errMsg, errCode } from "@/lib/err-msg";
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as browserClient, invalidateAllUserSessions, getSupabaseServiceClient } from './dbClient';
import { randomUUID, randomInt, randomBytes } from "crypto";
import bcrypt from 'bcryptjs';
import { db, query, withTransaction, getPostgresPool } from "./postgres";

export { db, query, withTransaction, getPostgresPool };

// Always export the browser client for general use, and helper for server context
export const supabase = browserClient;

export function getDbClient(): SupabaseClient {
    if (typeof window === 'undefined') {
        if (process.env.DATABASE_URL) {
            return db as unknown as SupabaseClient;
        }
        try {
            return getSupabaseServiceClient();
        } catch (e) {
            return db as unknown as SupabaseClient;
        }
    }
    return browserClient;
}

import type {
  Department, DepartmentCode, Gate, Person, Student, PersonType, StudentDetails, EmployeeDetails, VisitorLog,
  Scan, ScanDirection, ExitReason, GatePass, GatePassStatus, Alert, AlertSeverity, AuditEntry,
  User, DashboardData, Role, AccountStatus, PersonTypeStats, DailyGateStats,
  InferredDirection,
} from "./types";
import { RECONCILIATION_STALE_MS } from "./types";

export function sanitizePostgrestParam(val: string | null | undefined): string {
  if (!val || typeof val !== "string") return "";
  return val.replace(/[^a-zA-Z0-9_\-\.\@\s',]/g, "").trim();
}

export async function resolveAlert(alertId: string, userId: string): Promise<boolean> {
  const db = getDbClient();
  const { data: user } = await db.from('users').select('name').eq('id', userId).single();
  const { error } = await db
    .from('alerts')
    .update({
      resolved: true,
      resolved_at: new Date().toISOString(),
      resolved_by: userId,
    })
    .eq('id', alertId);

  if (error) {
    console.error('Error resolving alert:', error);
    return false;
  }

  await addAudit({
    action: 'ALERT_RESOLVED',
    userId,
    userName: user?.name ?? 'Unknown',
    role: 'admin',
    details: `Resolved alert ${alertId}`,
  });

  return true;
}

export const DEPARTMENTS: Department[] = [
  { code: "CSE", name: "Computer Science & Engineering", hod: "Dr. K. Sridhar" },
  { code: "IT",  name: "Information Technology",        hod: "Dr. P. Sreedhar" },
  { code: "ECE", name: "Electronics & Communication Engineering", hod: "Dr. M. Srinivas" },
  { code: "EEE", name: "Electrical & Electronics Engineering",    hod: "Dr. K. Ramesh" },
  { code: "MECH", name: "Mechanical Engineering",          hod: "Dr. R. Mahesh" },
];



type Reason = ExitReason;

/* ------------------------------------------------------------------ *
 *  MAPPERS
 * ------------------------------------------------------------------ */
export function mPerson(r: any): Person {
  if (!r) return r;
  const personType: PersonType = r.role || r.person_type || r.personType || "student";
  const uniqueId = r.unique_id || r.uniqueId || r.roll || "";
  const fullName = r.full_name || r.fullName || r.name || "";
  
  const studentDetails: StudentDetails | undefined = r.student_details ? {
    personId: r.student_details.person_id || r.id,
    roll: r.student_details.roll || uniqueId,
    year: r.student_details.year,
    section: r.student_details.section,
    batch: r.student_details.batch,
    parentId: r.student_details.guardian_id, guardianId: r.student_details.guardian_id,
    studentType: r.student_details.student_type,
    hostelBlock: r.student_details.hostelBlock || r.student_details.hostel_block,
    roomNumber: r.student_details.roomNumber || r.student_details.room_number,
    hostelCurfewTime: r.student_details.hostel_curfew_time,
    gender: r.student_details.gender,
    completed: r.student_details.completed,
    completedAt: r.student_details.completed_at || r.student_details.completedAt,
    wardenId: r.student_details.warden_id,
    course: r.student_details.course,
    fatherName: r.student_details.father_name,
    landlineNumber: r.student_details.landline_number,
    department: r.student_details.department,
    branch: r.student_details.branch,
    semester: r.student_details.semester,
    regulation: r.student_details.regulation,
    admissionDate: r.student_details.admission_date,
    admissionCategory: r.student_details.admission_category,
    eamcetHtNo: r.student_details.eamcet_htno,
    eamcetEcetRank: r.student_details.eamcet_ecet_rank,
    htNo: r.student_details.htno,
    studentName: r.student_details.student_name,
    identificationMarks1: r.student_details.identification_marks_1,
    identificationMarks2: r.student_details.identification_marks_2,
    currentEntryType: r.student_details.current_entry_type ?? null,
    mobile: r.student_details.mobile,
    email: r.student_details.email,
    bloodGroup: r.student_details.blood_group,
    nationality: r.student_details.nationality,
    religion: r.student_details.religion,
    caste: r.student_details.caste,
    subcaste: r.student_details.subcaste,
    phStatus: r.student_details.ph_status,
    dob: r.student_details.dob,
    fatherGuardianName: r.student_details.father_guardian_name,
    motherName: r.student_details.mother_name,
    parentMobile: r.student_details.parent_mobile,
    parentEmail: r.student_details.parent_email,
    fatherOccupation: r.student_details.father_occupation,
    incomePerAnnum: r.student_details.income_per_annum,
    address: r.student_details.address,
    city: r.student_details.city,
    district: r.student_details.district,
    state: r.student_details.state,
    pincode: r.student_details.pincode,
  } : undefined;

  const employeeDetails: EmployeeDetails | undefined = r.employee_details ? {
    personId: r.employee_details.person_id || r.id,
    employeeId: r.employee_details.employee_id || uniqueId,
    designation: r.employee_details.designation,
    joiningDate: r.employee_details.joining_date,
    isHod: r.employee_details.is_hod,
    departmentId: r.employee_details.department_id,
  } : undefined;

  return {
    id: r.id,
    uniqueId,
    fullName,
    personType,
    course: r.student_details?.course || r.course || undefined,
    department: (() => {
      const deptCodeMap: Record<string, string> = {
        "02": "EEE",
        "03": "MECH",
        "04": "ECE",
        "05": "CSE",
        "12": "IT"
      };
      const rawDept =
        (r.student_details?.branch && r.student_details.branch !== "B.Tech" && r.student_details.branch !== "M.Tech"
          ? r.student_details.branch
          : undefined) ||
        r.department ||
        r.department_id ||
        r.employee_details?.department_id ||
        undefined;
      if (!rawDept) return undefined;
      const deptCode = deptCodeMap[rawDept] || rawDept;
      const deptObj = DEPARTMENTS.find(d => d.code === deptCode || d.name === deptCode);
      return deptObj ? deptObj.name : deptCode;
    })(),
    designation: r.designation || r.employee_details?.designation || undefined,
    email: r.email || undefined,
    phone: r.phone || undefined,
    photoUrl: r.photo_url || r.photo || undefined,
    qrCode: r.qr_code || undefined,
    idValidUntil: r.id_valid_until || undefined,
    status: r.status || "active",
    visitorHost: r.visitor_host || undefined,
    visitorPurpose: r.visitor_purpose || undefined,
    checkedInAt: r.checked_in_at || undefined,
    checkedOutAt: r.checked_out_at || undefined,
    createdAt: r.created_at || undefined,
    updatedAt: r.updated_at || undefined,
    flagStatus: r.flag_status ?? null,
    thumbprintHash: r.thumbprint_hash || r.thumbprintHash || undefined,
    thumbprintVerifiedAt: r.thumbprint_verified_at || r.thumbprintVerifiedAt || undefined,
    studentDetails,
    employeeDetails,
    // Backwards-compatibility aliases
    roll: uniqueId,
    name: fullName,
    photo: r.photo_url || r.photo || undefined,
    year: studentDetails?.year || r.year,
    section: studentDetails?.section || r.section,
    batch: studentDetails?.batch || r.batch,
    parentName: r.parent_name,
    parentPhone: r.parent_phone,
    parentId: studentDetails?.guardianId || studentDetails?.parentId || r.guardian_id, guardianId: studentDetails?.guardianId || studentDetails?.parentId || r.guardian_id,
    studentType: studentDetails?.studentType || r.student_type,
    gender: studentDetails?.gender || r.gender,
    hostelBlock: (studentDetails as any)?.hostel_block || studentDetails?.hostelBlock || r.hostel_block,
    roomNumber: (studentDetails as any)?.room_number || studentDetails?.roomNumber || r.room_number,
    hostelCurfewTime: (studentDetails as any)?.hostel_curfew_time || studentDetails?.hostelCurfewTime || r.hostel_curfew_time,
    completed: studentDetails?.completed,
    completedAt: studentDetails?.completedAt,
    wardenId: (studentDetails as any)?.warden_id || studentDetails?.wardenId || r.warden_id,
    currentEntryType: studentDetails?.currentEntryType ?? r.current_entry_type ?? null,
  };
}

export function mStu(r: any): Student {
  return mPerson(r);
}

function mUser(r: any): User {
  const isHod = r.is_hod || r.employee_details?.is_hod || undefined;
  const departmentId = r.department_id || r.employee_details?.department_id || undefined;
  return {
    id: r.id,
    employeeId: r.employee_id || r.employee_details?.employee_id || undefined,
    name: r.name,
    email: r.email,
    phone: r.phone,
    role: r.role,
    gateId: r.location_id || undefined,
    parentId: r.guardian_id || undefined, guardianId: r.guardian_id || undefined,
    supervisedGates: r.supervised_locations || undefined,
    assignedHostel: r.assigned_hostel || undefined,
    isHod,
    departmentId,
    canViewGender: r.can_view_gender || undefined,
    status: r.status || "ACTIVE",
    personType: r.person_type || undefined,
    uniqueId: r.unique_id || undefined,
    // flag_status is not on the User type but we pass it through for API consumers
    ...( r.flag_status !== undefined ? { flagStatus: r.flag_status } : {} ),
    ...( r.is_kiosk_default !== undefined ? { isKioskDefault: Boolean(r.is_kiosk_default) } : {} ),
    ...( r.login_identifier !== undefined ? { loginIdentifier: r.login_identifier } : {} ),
  };
}

function mScan(r: any): Scan {
  const user = r.users; // joined user object
  const student = user?.student_details; // nested student details
  
  const uniqueId = user?.unique_id || r.unique_id || r.roll || "";
  const name = user?.name || r.name || r.person_name || "";
  const personType = user?.role || r.person_type || "student";
  const department = (() => {
    const deptCodeMap: Record<string, string> = {
      "02": "EEE",
      "03": "MECH",
      "04": "ECE",
      "05": "CSE",
      "12": "IT"
    };
    const rawDept = user?.department || user?.department_id || r.department || user?.student_details?.course || undefined;
    if (!rawDept) return undefined;
    const deptCode = deptCodeMap[rawDept] || rawDept;
    const deptObj = DEPARTMENTS.find(d => d.code === deptCode || d.name === deptCode);
    return deptObj ? deptObj.name : deptCode;
  })();
  const year = student?.year || r.year || undefined;
  const personId = r.user_id || r.person_id || undefined;

  return {
    id: r.id,
    roll: uniqueId,
    uniqueId,
    name,
    personType,
    department,
    year,
    direction: r.direction,
    reason: r.reason,
    gateId: r.location_id,
    locationName: r.location_name,
    operatorId: r.operator_id,
    operatorName: r.operator_name,
    timestamp: r.timestamp,
    isManual: !!r.is_manual,
    isCorrection: !!r.is_correction,
    originalScanId: r.original_scan_id || r.original_log_id || undefined,
    personId,
  };
}

function mPass(r: any): GatePass {
  return {
    id: r.id,
    roll: r.roll,
    studentName: r.requester_name,
    department: r.department,
    reason: r.reason,
    from: r.from_datetime,
    to: r.to_datetime,
    description: r.description,
    requestedById: r.requested_by_id,
    requestedByName: r.requested_by_name,
    requestedAt: r.requested_at,
    parentStatus: r.guardian_status || r.guardian_status || 'PENDING',
    adminStatus: r.admin_status,
    finalStatus: r.final_status,
    parentComment: r.guardian_comment || r.guardian_comment,
    adminComment: r.admin_comment,
    parentApproverId: r.guardian_approver_id || r.guardian_approver_id,
    adminApproverId: r.admin_approver_id,
    qrCode: r.qr_code,
  };
}

function mAlert(r: any): Alert {
  return {
    id: r.id,
    severity: r.severity,
    title: r.title,
    message: r.message,
    gateId: r.location_id,
    studentRoll: r.user_unique_id || r.student_roll || '',
    timestamp: r.timestamp,
    resolved: !!r.resolved,
  };
}

export async function findPass(passId: string): Promise<GatePass | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const client = getSupabaseServiceClient();

  const { data, error } = await client
    .from('location_passes')
    .select('*')
    .eq('id', passId)
    .single();

  if (error || !data) {
    console.error('Error finding pass:', error);
    return null;
  }

  return mPass(data);
}

export async function approvePass(passId: string, role: string, comment: string = "", approverId: string): Promise<boolean> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const client = getSupabaseServiceClient();

  const isParentRole = role === 'parent';
  const updateField = isParentRole ? 'guardian_status' : 'admin_status';
  const commentField = isParentRole ? 'guardian_comment' : 'admin_comment';
  const approverField = isParentRole ? 'guardian_approver_id' : 'admin_approver_id';
  const statusValue = 'APPROVED';

  const { data: pass, error: readErr } = await client
    .from('location_passes')
    .select('*')
    .eq('id', passId)
    .single();

  if (readErr || !pass) {
    console.error('Error reading pass for approval:', readErr);
    return false;
  }

  const newParentStatus = isParentRole ? statusValue : pass.guardian_status;
  const newAdminStatus = !isParentRole ? statusValue : pass.admin_status;
  const finalStatus =
    newParentStatus === 'REJECTED' || newAdminStatus === 'REJECTED'
      ? 'REJECTED'
      : (newParentStatus === 'APPROVED' && newAdminStatus === 'APPROVED') || (!isParentRole && newAdminStatus === 'APPROVED')
      ? 'APPROVED'
      : newParentStatus === 'APPROVED'
      ? 'APPROVED_PARENT'
      : 'APPROVED_ADMIN';

  let updatePayload: Record<string, any> = {
    [updateField]: statusValue,
    [commentField]: comment,
    [approverField]: approverId,
    final_status: finalStatus,
  };

  let { error } = await client
    .from('location_passes')
    .update(updatePayload)
    .eq('id', passId);

  if (error && isParentRole && error.code === 'PGRST204') {
    // Retry with guardian_status column names if guardian_status column is missing
    updatePayload = {
      guardian_status: statusValue,
      guardian_comment: comment,
      guardian_approver_id: approverId,
      final_status: finalStatus,
    };
    const retry = await client.from('location_passes').update(updatePayload).eq('id', passId);
    error = retry.error;
  }

  if (error) {
    console.error('Error approving pass:', error);
    return false;
  }

  // Sync the approval into `permissions` (ticket_number = location_passes.id)
  // so the gate scan service sees status/current_stage flips.
  try {
    const permStage = finalStatus === 'APPROVED' ? 'main_gate' : finalStatus === 'REJECTED' ? 'completed' : 'admin';
    const permStatus = finalStatus === 'APPROVED' ? 'APPROVED' : finalStatus === 'REJECTED' ? 'REJECTED' : 'PENDING';
    await query(
      `UPDATE public.permissions
          SET status = $1, current_stage = $2, updated_at = NOW()
        WHERE ticket_number = $3 AND used_at IS NULL`,
      [permStatus, permStage, passId],
    );
  } catch (e) {
    console.error('[approvePass] permissions sync failed (non-fatal):', e);
  }

  if (approverId) {
    const { data: user } = await getDbClient().from('users').select('name').eq('id', approverId).single();
    // Canonical action only — `GATE_PASS_APPROVED_<ROLE>` is not in the
    // audit_logs allowlist and the insert failed silently (approval stood,
    // audit vanished). Role is carried in details instead.
    await addAudit({
      action: 'GATE_PASS_APPROVED',
      userId: approverId,
      userName: user?.name ?? 'Unknown',
      role: role as any,
      details: { passId, approverRole: role, finalStatus, comment },
    });
  }

  // Mirror fully-approved passes into `permissions` so the gate scan can
  // consume them exactly once and the expiry cron can sweep them. Best-
  // effort: a mirror failure must not undo a recorded approval, but it is
  // logged loudly (the scan fallback still honors existing approvals).
  if (finalStatus === 'APPROVED') {
    try {
      const { mirrorApprovedGatePass } = await import('./gate-pass-mirror');
      await mirrorApprovedGatePass({
        passId,
        userId: pass.user_id,
        reason: pass.reason,
        fromDatetime: pass.from_datetime,
        toDatetime: pass.to_datetime,
        description: pass.description,
      });
    } catch (mirrorErr) {
      console.error('[approvePass] gate-pass mirror failed (approval stands):', mirrorErr);
    }
  }

  return true;
}

export async function rejectPass(passId: string, role: string, comment: string = "", approverId?: string): Promise<boolean> {
  const updateField = role === 'parent' ? 'guardian_status' : 'admin_status';
  const commentField = role === 'parent' ? 'guardian_comment' : 'admin_comment';
  const approverField = role === 'parent' ? 'guardian_approver_id' : 'admin_approver_id';

  const { error } = await supabase
    .from('location_passes')
    .update({
      [updateField]: 'REJECTED',
      [commentField]: comment,
      [approverField]: approverId,
      final_status: 'REJECTED',
    })
    .eq('id', passId);

  if (error) {
    console.error('Error rejecting pass:', error);
    return false;
  }

  try {
    await query(
      `UPDATE public.permissions
          SET status = 'REJECTED', current_stage = 'completed', updated_at = NOW()
        WHERE ticket_number = $1 AND used_at IS NULL`,
      [passId],
    );
  } catch (e) {
    console.error('[rejectPass] permissions sync failed (non-fatal):', e);
  }

  if (approverId) {
    const { data: user } = await getDbClient().from('users').select('name').eq('id', approverId).single();
    await addAudit({
      action: 'GATE_PASS_REJECTED',
      userId: approverId,
      userName: user?.name ?? 'Unknown',
      role: role as any,
      details: { passId, approverRole: role, comment },
    });
  }

  try {
    const { cancelGatePassMirror } = await import('./gate-pass-mirror');
    await cancelGatePassMirror(passId);
  } catch (mirrorErr) {
    console.error('[rejectPass] gate-pass mirror cancel failed:', mirrorErr);
  }

  return true;
}

/**
 * Escalate a pending gate pass to the next authority tier. Gate passes
 * previously had no escalation path — an unapproved pass sat forever.
 * Escalation keeps final_status pending-family (APPROVED stays untouched),
 * records the escalation in payload + audit (canonical GATE_PASS_CREATED
 * family action is wrong here, so use PASS_CREATED? No — see audit allowlist:
 * escalations on permissions use PERMISSION_REQUEST_ESCALATED; gate passes
 * reuse that canonical action with gatePassId in details.
 */
export async function escalatePass(passId: string, actorId: string, actorRole: string, comment = ""): Promise<boolean> {
  const { data: pass, error: readErr } = await supabase
    .from('location_passes')
    .select('*')
    .eq('id', passId)
    .single();
  if (readErr || !pass) {
    console.error('Error reading pass for escalation:', readErr);
    return false;
  }
  if (pass.final_status === 'APPROVED' || pass.final_status === 'REJECTED') {
    return false;
  }
  const payload = (pass.payload && typeof pass.payload === 'object' ? pass.payload : {}) as Record<string, any>;
  const escalations = Array.isArray(payload.escalations) ? payload.escalations : [];
  escalations.push({
    at: new Date().toISOString(),
    by: actorId,
    role: actorRole,
    comment,
    fromStatus: pass.final_status,
  });
  const { error } = await supabase
    .from('location_passes')
    .update({ payload: { ...payload, escalations, escalated: true } })
    .eq('id', passId);
  if (error) {
    console.error('Error escalating pass:', error);
    return false;
  }
  const { data: user } = await getDbClient().from('users').select('name').eq('id', actorId).single();
  await addAudit({
    action: 'PERMISSION_REQUEST_ESCALATED',
    userId: actorId,
    userName: user?.name ?? 'Unknown',
    role: actorRole as any,
    details: { gatePassId: passId, comment, level: escalations.length },
  });
  return true;
}

/** Mirror a location_passes lifecycle step into `permissions`
 *  (ticket_number = location_passes.id) so the gate scan service — which reads
 *  ONLY from `permissions` — sees every approval chain. Upsert: passes
 *  created outside createGatePass (hostel 5-step chain) have no row yet.
 *  Fail-soft: never throws into the calling workflow. */
export async function syncGatePassPermissions(input: {
  passId: string;
  requesterUserId: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  currentStage: string;
  reason: string | null;
  description: string | null;
  fromDate: string | null;
  toDate: string | null;
  branch: string | null;
  routedToRole: string;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO public.permissions (
         ticket_number, workflow_type, requester_user_id,
         current_stage, status, priority, stage_history, document_required,
         reason, description, from_date, to_date, branch, routed_to_role
       ) VALUES ($1, 'hostel', $2::uuid, $3, $4, 'medium', '[]'::jsonb, false,
         $5, $6, $7::timestamptz, $8::timestamptz, $9, $10)
       ON CONFLICT (ticket_number) DO UPDATE SET
         status = EXCLUDED.status,
         current_stage = EXCLUDED.current_stage,
         routed_to_role = EXCLUDED.routed_to_role,
         updated_at = NOW()
       WHERE public.permissions.used_at IS NULL`,
      [input.passId, input.requesterUserId, input.currentStage, input.status,
       input.reason, input.description, input.fromDate, input.toDate,
       input.branch, input.routedToRole],
    );
  } catch (e) {
    console.error('[syncGatePassPermissions] failed (non-fatal):', e);
  }
}

export async function createGatePass(passData: {
  roll: string;
  reason: string;
  from: string;
  to: string;
  description?: string;
  requestedById?: string;
  requestedByName?: string;
  isParentRequest?: boolean;
}): Promise<GatePass | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const serviceClient = getSupabaseServiceClient();

  let person = await findPersonByUniqueId(passData.roll.trim().toUpperCase());
  if (!person) {
    // Fallback for self-service flows: if the roll lookup failed but a
    // user exists with that exact unique_id, use their own user record.
    // This repairs students whose roll drifted away from users.unique_id
    // (bulk-import era) without weakening admin checks — the API layer
    // already enforces "students create only for their own roll" before
    // this is reached.
    const { data: selfUser } = await serviceClient
      .from('users')
      .select('*')
      .eq('unique_id', passData.roll.trim().toUpperCase())
      .maybeSingle();
    if (selfUser) {
      const [sDet, eDet] = await Promise.all([
        serviceClient.from('student_details').select('*').eq('user_id', selfUser.id).maybeSingle(),
        serviceClient.from('employee_details').select('*').eq('user_id', selfUser.id).maybeSingle(),
      ]);
      person = mPerson({
        ...selfUser,
        student_details: sDet.data || undefined,
        employee_details: eDet.data || undefined,
      });
    }
  }
  if (!person) {
    console.error('Person not found for pass creation:', passData.roll);
    return null;
  }

  const id = `pass-${Date.now()}`;
  const qrCode = `PASS-${id}-${person.uniqueId}-${Date.now()}`;
  const parentStatus = passData.isParentRequest ? 'APPROVED' : 'PENDING';

  const isValidUuid = (val?: string) => val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

  let verifiedUserId: string | null = null;
  const { data: dbUser } = await serviceClient.from('users').select('id').eq('unique_id', person.uniqueId).maybeSingle();
  if (dbUser) {
    verifiedUserId = dbUser.id;
  }

  let verifiedReqById: string | null = null;
  if (isValidUuid(passData.requestedById)) {
    const { data: dbReq } = await serviceClient.from('users').select('id').eq('id', passData.requestedById).maybeSingle();
    if (dbReq && passData.requestedById) verifiedReqById = passData.requestedById;
  }
  if (!verifiedReqById && verifiedUserId) verifiedReqById = verifiedUserId;

  const dbReasonMap: Record<string, string> = {
    "day_pass": "Day Out",
    "home_out": "Home Out",
  };
  const dbReason = dbReasonMap[passData.reason] || passData.reason;

  const personName = person.fullName || person.name || "Student";

  let passRow: Record<string, any> = {
    user_id: verifiedUserId || undefined,
    roll: person.uniqueId,
    requester_name: personName,
    department: person.department || '',
    reason: dbReason,
    from_datetime: passData.from,
    to_datetime: passData.to,
    description: passData.description || null,
    requested_by_id: verifiedReqById || undefined,
    requested_by_name: passData.requestedByName || personName,
    requested_at: new Date().toISOString(),
    guardian_status: parentStatus,
    admin_status: 'PENDING',
    final_status: passData.isParentRequest ? 'APPROVED_PARENT' : 'PENDING',
    qr_code: qrCode,
  };

  let { data, error } = await serviceClient.from('location_passes').insert(passRow).select().single();

  if (error && (error.code === '23503' || error.code === 'PGRST204')) {
    delete passRow.department;
    delete passRow.guardian_status;
    if (error.code === '23503') {
      delete passRow.user_id;
      delete passRow.requested_by_id;
    }
    const retry = await serviceClient.from('location_passes').insert(passRow).select().single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    console.error('Error creating gate pass:', error);
    return null;
  }

  // Mirror the new pass into `permissions` — the gate scan service
  // (src/server/services/scan/record.ts) reads from `permissions`, NOT
  // from `location_passes`, so without this dual-write an approved pass would
  // be invisible at the gate. `ticket_number` = location_passes.id gives
  // approvePass/rejectPass a stable join key to flip status/current_stage.
  const mirrorUserId: string | null = verifiedUserId ?? null;
  if (mirrorUserId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mirrorUserId)) {
    try {
      const mirrorStage = passData.isParentRequest ? 'main_gate' : 'admin';
      const mirrorStatus = passData.isParentRequest ? 'APPROVED' : 'PENDING';
      await query(
        `INSERT INTO public.permissions (
           ticket_number, workflow_type, requester_user_id,
           current_stage, status, priority, stage_history, document_required,
           reason, description, from_date, to_date, branch, routed_to_role
         ) VALUES ($1, 'hostel', $2::uuid, $3, $4, 'medium', '[]'::jsonb, false,
           $5, $6, $7::timestamptz, $8::timestamptz, $9, $3)
         ON CONFLICT (ticket_number) DO NOTHING`,
        [
          String(data.id),
          mirrorUserId,
          mirrorStage,
          mirrorStatus,
          passData.reason,
          passData.description ?? null,
          passData.from,
          passData.to,
          person.department || null,
        ],
      );
    } catch (e) {
      console.error('[createGatePass] permissions mirror failed (non-fatal):', e);
    }
  }

  return mPass(data);
}

export async function findGatePasses(filters: {
  status?: string;
  roll?: string;
  parentId?: string;
  guardianId?: string;
  limit?: number;
}): Promise<GatePass[]> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const serviceClient = getSupabaseServiceClient();
  let query = serviceClient.from('location_passes').select('*');

  if (filters.status) {
    const rawStatus = filters.status.trim().toUpperCase();
    if (rawStatus === 'APPROVED') {
      query = query.eq('final_status', 'APPROVED');
    } else if (rawStatus === 'PENDING') {
      query = query.in('final_status', ['PENDING', 'APPROVED_PARENT', 'APPROVED_ADMIN']);
    } else if (rawStatus === 'REJECTED') {
      query = query.eq('final_status', 'REJECTED');
    } else {
      query = query.eq('final_status', rawStatus);
    }
  }

  const pId = filters.parentId || filters.guardianId;
  if (pId) {
    const children = await getParentChildren(pId);
    const rolls = children.map(c => c.roll).filter(Boolean);
    if (rolls.length === 0) return [];
    if (filters.roll) {
      if (rolls.includes(filters.roll.trim().toUpperCase())) {
        query = query.eq('roll', filters.roll.trim().toUpperCase());
      } else {
        return [];
      }
    } else {
      query = query.in('roll', rolls);
    }
  } else if (filters.roll) {
    query = query.eq('roll', filters.roll.trim().toUpperCase());
  }

  query = query.order('requested_at', { ascending: false });
  if (filters.limit) query = query.limit(filters.limit);

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching passes:', error);
    return [];
  }
  return (data || []).map(mPass);
}

// Issue issue-392: correctionCandidates previously queried all scans from the
// last hour with a fixed limit of 20. On a busy campus that's still a
// potential full-scan query. Now accepts explicit filters and enforces a
// hard max so callers can scope to a gate, user, or date window.
export async function correctionCandidates(opts: {
  from?: string;
  to?: string;
  gateId?: string;
  userId?: string;
  limit?: number;
} = {}): Promise<Scan[]> {
  const HARD_MAX = 500;
  const limit = Math.min(opts.limit ?? 50, HARD_MAX);
  // Default window: last hour (corrections typically happen shortly after the scan)
  const to = opts.to ?? new Date().toISOString();
  const from = opts.from ?? new Date(Date.now() - 60 * 60 * 1000).toISOString();

  let q = supabase
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(name, role, unique_id, department_id, student_details:student_details!student_details_user_id_fkey(year))')
    .gte('timestamp', from)
    .lte('timestamp', to)
    .eq('is_correction', false)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (opts.gateId) q = (q as any).eq('location_id', opts.gateId);
  if (opts.userId) q = (q as any).eq('user_id', opts.userId);

  const { data, error } = await q;

  if (error) {
    console.error('Error fetching correction candidates:', error);
    return [];
  }

  return (data || []).map(mScan);
}

export async function correctScan(
  originalScanId: string,
  newDirection: ScanDirection,
  newReason: ExitReason | undefined,
  reason: string,
  userId: string,
  userName: string,
  role: string,
  gateId?: string
): Promise<Scan | null> {
  const { data: origScan, error: origErr } = await supabase
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(name, role, unique_id, department_id, student_details:student_details!student_details_user_id_fkey(year))')
    .eq('id', originalScanId)
    .single();

  if (origErr || !origScan) {
    console.error('Original scan not found for correction:', origErr);
    return null;
  }

  // Enforce operator gate scope (L2-05)
  const isAdmin = role === "admin" || role === "sysadmin";
  const isSameGateOperator = role === "operator" && gateId && origScan.location_id === gateId;
  if (!isAdmin && role === "operator" && !isSameGateOperator) {
    console.warn('Forbidden: Operator is not authorized to correct scans at another gate:', { userId, gateId, scanGateId: origScan.location_id });
    return null;
  }

  const originalTime = new Date(origScan.timestamp).getTime();
  if (Date.now() - originalTime > 60 * 60 * 1000) {
    console.warn('Scan is outside 1-hour correction window:', originalScanId);
    return null;
  }

  const newId = randomUUID();

  const correctionRow = {
    id: newId,
    user_id: origScan.user_id,
    direction: newDirection,
    reason: newReason || null,
    location_id: origScan.location_id,
    location_name: origScan.location_name,
    operator_id: userId,
    operator_name: userName,
    timestamp: new Date().toISOString(),
    is_manual: true,
    is_correction: true,
    original_log_id: originalScanId,
    correction_reason: reason
  };

  const { data: newScanData, error: insertErr } = await supabase
    .from('movement_logs')
    .insert(correctionRow)
    .select('*, users:users!movement_logs_user_id_fkey!inner(name, role, unique_id, department_id, student_details:student_details!student_details_user_id_fkey(year))')
    .single();

  if (insertErr || !newScanData) {
    console.error('Error creating correction scan:', insertErr);
    return null;
  }

  await addAudit({
    action: 'SCAN_CORRECTED',
    userId,
    userName,
    role: role as Role,
    details: `Corrected scan ${originalScanId}: ${origScan.direction} -> ${newDirection}. Reason: ${reason}`,
    gateId: origScan.location_id,
  });

  return mScan(newScanData);
}

/**
 * Derive which gate UUIDs currently have a live activity signal.
 *
 * A gate counts as "operational" when ANY of these is true:
 *   1. A session row exists for a gate-desk role (operator/supervisor)
 *      assigned to (or supervising) the gate. Sessions are written on
 *      refresh-token rotation, so this captures operators that are actively
 *      using their desk app. We do NOT count sysadmin/admin sessions —
 *      an admin browsing the dashboard should not mark every gate online.
 *   2. A movement_log row was written for the gate within 5 minutes.
 *      5 minutes matches the operator UI's own heartbeat (it polls
 *      /api/operator/stats every 5s desktop / 15s mobile), so a gate with
 *      an open desk app that is between student scans still counts as
 *      online while the operator is at the keyboard.
 *
 * We intentionally do NOT treat "has scanned today" as a live signal —
 * that's how the old implementation marked dormant gates "Online" for
 * hours after the last scan of the day.
 */
const GATE_OPERATOR_ROLES: string[] = ['operator', 'supervisor'];
const ACTIVE_SESSION_WINDOW_MIN = 15;

async function getGateOnlineIds(client: ReturnType<typeof getDbClient>): Promise<Set<string>> {
  // --- Signal 1: live operator sessions -----------------------------------
  // A valid, unrevoked, unexpired session row means the user has a browser /
  // desk app currently authenticated. Query the session table with plain
  // single-column filters (the fluent builder only supports single-column
  // comparisons), then filter user roles + gate mapping on the app side.
  const nowIso = new Date().toISOString();
  const { data: activeSessions, error: sessionErr } = await client
    .from('sessions')
    .select('user_id')
    .is('revoked_at', null)
    .gt('expires_at', nowIso);

  if (sessionErr) {
    // Sessions are a soft signal — never let a query failure take the whole
    // dashboard offline. Scan-activity signal alone still works.
    console.error('[getAllGatesLive] sessions query failed, using scan activity only:', sessionErr);
  }

  const activeUserIds = Array.from(new Set(
    (activeSessions || []).map((s: any) => s.user_id).filter(Boolean)
  ));

  const gateFromOperatorSession = new Set<string>();
  if (activeUserIds.length > 0) {
    // Chunk the IN clause to avoid oversized queries when many users are online.
    for (let i = 0; i < activeUserIds.length; i += 200) {
      const slice = activeUserIds.slice(i, i + 200);
      const { data: onlineOperators } = await client
        .from('users')
        .select('id, location_id, supervised_locations, role, status')
        .in('id', slice);

      for (const op of onlineOperators || []) {
        // Only gate-desk roles mark a gate online. status ACTIVE so a
        // LOCKED/SUSPENDED operator does not keep a gate "online".
        if (!GATE_OPERATOR_ROLES.includes(op.role)) continue;
        if (op.status && op.status !== 'ACTIVE') continue;
        if (op.location_id) gateFromOperatorSession.add(op.location_id);
        if (Array.isArray(op.supervised_locations)) {
          for (const sg of op.supervised_locations) gateFromOperatorSession.add(sg);
        }
      }
    }
  }

  // --- Signal 2: recent movement_logs on the gate -------------------------
  // 5-minute window: the SSE monitor (/api/gate/stream, 3 s poll) and the
  // operator desk UI both surface gate activity within this timeframe, so
  // a gate with a live desk and/or active scan traffic will be online.
  // Dormant desks (no session heartbeat, no scans) correctly go offline.
  const windowStartIso = new Date(Date.now() - ACTIVE_SESSION_WINDOW_MIN * 60 * 1000).toISOString();
  const { data: recentScans, error: scansErr } = await client
    .from('movement_logs')
    .select('location_id')
    .gte('timestamp', windowStartIso);

  if (scansErr) {
    console.error('[getAllGatesLive] recent-scans query failed, session signal only:', scansErr);
  }

  const gateFromRecentScan = new Set(
    (recentScans || []).map((s: any) => s.location_id).filter(Boolean)
  );

  // Union of both signals.
  return new Set<string>([...gateFromOperatorSession, ...gateFromRecentScan]);
}

export async function getAllGatesLive(): Promise<Gate[]> {
  const client = getDbClient();
  const { data: persistentGates } = await client.from('gates').select('*');
  if (!persistentGates || persistentGates.length === 0) return [];

  const onlineGateIds = await getGateOnlineIds(client);

  return persistentGates.map((g: any) => {
    const isConfiguredActive = g.is_active !== false;
    const hasLiveSignal = onlineGateIds.has(g.id);

    // Gate is ONLINE if it is configured active AND has a live operator
    // session OR a recent scan on the gate within the activity window.
    const isOnline = isConfiguredActive && hasLiveSignal;

    return {
      id: g.id,
      locationCode: g.location_code,
      name: g.name,
      location: g.location,
      type: g.type,
      isActive: isConfiguredActive,
      isOnline: isOnline,
    };
  });
}

export async function getAlerts(resolved?: boolean): Promise<Alert[]> {
  let query = getDbClient().from('alerts').select('*').order('timestamp', { ascending: false });
  if (typeof resolved === 'boolean') {
    query = query.eq('resolved', resolved);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching alerts:', error);
    return [];
  }

  return (data || []).map(mAlert);
}

export async function getNotifications(recipientType: string, recipientId: string): Promise<any[]> {
  const safeType = sanitizePostgrestParam(recipientType);
  const safeId = sanitizePostgrestParam(recipientId);

  let query = getDbClient()
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false });

  const orClauses: string[] = [];
  if (safeId) {
    orClauses.push(`recipient_id.eq.${safeId}`);
  }
  if (safeType && safeType !== 'all') {
    orClauses.push(`recipient_id.eq.${safeType}`);
    orClauses.push(`recipient_type.eq.${safeType}`);
  }
  orClauses.push('recipient_id.eq.all');
  orClauses.push('recipient_type.eq.all');

  const uniqueOrClauses = Array.from(new Set(orClauses));
  if (uniqueOrClauses.length > 0) {
    query = query.or(uniqueOrClauses.join(','));
  }

  const { data, error } = await query;
  if (error) {
    console.error('Error fetching notifications:', error);
    return [];
  }

  // Map DB column read_at → client field readAt so the bell's
  // !n.readAt check works. The notifications table has no boolean
  // "read" column — read_at IS the read state.
  return (data || []).map((n: Record<string, unknown>) => ({
    ...n,
    readAt: n.read_at as string | null,
  }));
}

// NOTE: Session lifecycle is fully owned by Supabase Auth (GoTrue).
// The legacy custom `sessions` table functions (`getUserForSession`,
// `createSession`, `invalidateSession`) were removed. To revoke a user's
// sessions, use `invalidateAllUserSessions` from '@/lib/dbClient'.

/* ------------------------------------------------------------------ *
 *  UNIFIED PERSONS FUNCTIONS
 * ------------------------------------------------------------------ */

export async function findPersonByUniqueId(uniqueId: string): Promise<Person | null> {
  const formattedId = sanitizePostgrestParam(uniqueId).trim().toUpperCase();
  if (!formattedId) return null;

  // Use service client to bypass RLS — access control is enforced at the API layer
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch (clientErr) {
    console.warn('[db] findPersonByUniqueId: Fallback to browser client', clientErr);
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(formattedId);

  // Tier 1: Query users table and merge details
  try {
    let userData: any = null;
    if (isUuid) {
      const { data } = await client.from('users').select('*').eq('id', formattedId).maybeSingle();
      userData = data;
    }
    if (!userData) {
      const { data } = await client.from('users').select('*').eq('unique_id', formattedId).maybeSingle();
      userData = data;
    }
    if (userData) {
      const [sDet, eDet] = await Promise.all([
        client.from('student_details').select('*').eq('user_id', userData.id).maybeSingle(),
        client.from('employee_details').select('*').eq('user_id', userData.id).maybeSingle(),
      ]);
      return mPerson({
        ...userData,
        student_details: sDet.data || undefined,
        employee_details: eDet.data || undefined,
      });
    }
  } catch (err) {
    console.warn('[db] findPersonByUniqueId Tier 1 error:', err);
  }

  // Tier 3: Query student_details by roll number directly
  try {
    const { data: sDetails } = await client
      .from('student_details')
      .select('*')
      .eq('roll', formattedId)
      .maybeSingle();

    if (sDetails && sDetails.user_id) {
      const { data: userRecord } = await client.from('users').select('*').eq('id', sDetails.user_id).maybeSingle();
      if (userRecord) {
        return mPerson({ ...userRecord, student_details: sDetails });
      }
    }
  } catch (err) {
    console.warn('[db] findPersonByUniqueId Tier 3 error:', err);
  }

  // Tier 4: Query employee_details by employee_id directly (faculty/staff tracking)
  try {
    const { data: eDetails } = await client
      .from('employee_details')
      .select('*')
      .eq('employee_id', formattedId)
      .maybeSingle();

    if (eDetails && eDetails.user_id) {
      const { data: userRecord } = await client.from('users').select('*').eq('id', eDetails.user_id).maybeSingle();
      if (userRecord) {
        return mPerson({ ...userRecord, employee_details: eDetails });
      }
    }
  } catch (err) {
    console.warn('[db] findPersonByUniqueId Tier 4 error:', err);
  }

  // Tier 5: Try hyphenated/stripped variants (e.g. FAC001 <-> FAC-001, EMP001 <-> EMP-001)
  try {
    const hasHyphen = formattedId.includes("-");
    const altId = hasHyphen ? formattedId.replace(/-/g, "") : formattedId.replace(/^([A-Z]+)(\d+)$/, "$1-$2");
    if (altId && altId !== formattedId) {
      const { data: altUser } = await client
        .from('users')
        .select('*')
        .eq('unique_id', altId)
        .maybeSingle();
      if (altUser) {
        const [sDet, eDet] = await Promise.all([
          client.from('student_details').select('*').eq('user_id', altUser.id).maybeSingle(),
          client.from('employee_details').select('*').eq('user_id', altUser.id).maybeSingle(),
        ]);
        return mPerson({
          ...altUser,
          student_details: sDet.data || undefined,
          employee_details: eDet.data || undefined,
        });
      }

      const { data: altEmp } = await client
        .from('employee_details')
        .select('*')
        .eq('employee_id', altId)
        .maybeSingle();
      if (altEmp && altEmp.user_id) {
        const { data: userRec } = await client.from('users').select('*').eq('id', altEmp.user_id).maybeSingle();
        if (userRec) {
          return mPerson({ ...userRec, employee_details: altEmp });
        }
      }
    }
  } catch { /* fallback */ }

  // Person not found in database
  return null;
}

// Backwards compatibility aliases
export const findStudentByRoll = findPersonByUniqueId;
export const getStudentByRoll = findPersonByUniqueId;
export async function findByQr(payload: string): Promise<Person | null> {
  return findPersonByUniqueId(payload.trim().toUpperCase().replace(/\s+/g, ""));
}

// Helper to chunk queries
async function fetchByIds<T>(db: any, table: string, ids: string[]): Promise<any[]> {
  const CHUNK = 200;
  const out: any[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const slice = ids.slice(i, i + CHUNK);
    const { data, error } = await db.from(table).select('*').in('user_id', slice);
    if (error) throw error;
    if (data) out.push(...data);
  }
  return out;
}

export async function findAllPersons(type?: PersonType, status?: string): Promise<Person[]> {
  const db = getDbClient();
  let query = db.from('users').select('*').eq('status', status ?? 'ACTIVE');
  if (type) {
    query = query.eq('role', type);
  }
  const { data, error } = await query;

  if (error) {
    console.error('[findAllPersons] users query failed:', error, { type });
    return [];
  }
  if (!data || data.length === 0) return [];

  const ids = data.map((u: any) => u.id);
  const [studentRows, employeeRows] = await Promise.all([
    fetchByIds(db, 'student_details', ids),
    fetchByIds(db, 'employee_details', ids),
  ]);

  const studentMap = new Map((studentRows || []).map((s: any) => [s.user_id, s]));
  const employeeMap = new Map((employeeRows || []).map((e: any) => [e.user_id, e]));

  return data.map((u: any) => {
    const studentData = studentMap.get(u.id);
    const employeeData = employeeMap.get(u.id);
    return mPerson({
      ...u,
      student_details: studentData || null,
      employee_details: employeeData || null,
    });
  });
}

export const findAllStudents = (status?: string) => findAllPersons('student', status);

export async function findPersonsByType(type: PersonType): Promise<Person[]> {
  return findAllPersons(type);
}

export async function searchPersons(q: string, type?: PersonType): Promise<Person[]> {
  const safeQ = sanitizePostgrestParam(q);
  const searchTerm = `%${safeQ.toLowerCase()}%`;
  const db = getDbClient();
  let query = db.from('users').select('*').not('status', 'in', '("DEPROVISIONED","SUSPENDED")');

  if (type) {
    query = query.eq('role', type);
  }

  // Direct id (UUID) lookup: route params on approver student pages are user
  // UUIDs, and the name/roll/email search alone would never match them. Include
  // an exact id equality term when the query is a UUID so `?search=<uuid>`
  // resolves the same person the overview/attendance endpoints key on.
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const orTerms = [
    `name.ilike.${searchTerm}`,
    `unique_id.ilike.${searchTerm}`,
    `email.ilike.${searchTerm}`,
  ];
  if (uuidPattern.test(q.trim())) {
    orTerms.push(`id.eq.${q.trim()}`);
  }
  query = query.or(orTerms.join(','));

  const { data, error } = await query;
  if (error || !data) {
    console.error('searchPersons query error:', error);
    return [];
  }
  if (data.length === 0) return [];

  const ids = data.map((u: any) => u.id);
  const [studentRows, employeeRows] = await Promise.all([
    db.from('student_details').select('*').in('user_id', ids),
    db.from('employee_details').select('*').in('user_id', ids),
  ]);

  const studentMap = new Map((studentRows.data || []).map((s: any) => [s.user_id, s]));
  const employeeMap = new Map((employeeRows.data || []).map((e: any) => [e.user_id, e]));

  return data.map((u: any) => {
    const studentData = studentMap.get(u.id);
    const employeeData = employeeMap.get(u.id);
    return mPerson({
      ...u,
      student_details: studentData || null,
      employee_details: employeeData || null,
    });
  });
}

export const searchStudents = (q: string) => searchPersons(q, 'student');

export async function createVisitor(data: {
  fullName: string;
  phone?: string;
  email?: string;
  visitorHost?: string;
  visitorPurpose?: string;
}): Promise<Person | null> {
  const id = randomUUID();
  const visitorId = `VIS-${new Date().getFullYear()}-${randomInt(1000, 10000)}`;

  const userRow = {
    id,
    unique_id: visitorId,
    handle: visitorId.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    name: data.fullName,
    role: 'visitor',
    phone: data.phone || null,
    email: data.email || `${visitorId.toLowerCase()}@visitor.gatekeeper.edu`,
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
  };

  const { data: newPerson, error } = await getDbClient().from('users').insert(userRow).select().single();
  if (error || !newPerson) {
    console.error('Error creating visitor:', error);
    return null;
  }

  // Create visitor log
  await getDbClient().from('visitor_logs').insert({
    id: randomUUID(),
    user_id: id,
    check_in_at: new Date().toISOString(),
    purpose: data.visitorPurpose || null,
    status: 'active',
  });

  return mPerson(newPerson);
}

export async function checkInVisitor(personId: string, hostPersonId?: string, purpose?: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { error: pErr } = await supabase
    .from('users')
    .update({ status: 'ACTIVE' })
    .eq('id', personId);

  if (pErr) return false;

  await getDbClient().from('visitor_logs').insert({
    id: randomUUID(),
    user_id: personId,
    check_in_at: now,
    host_user_id: hostPersonId || null,
    purpose: purpose || null,
    status: 'active',
  });

  return true;
}

export async function checkOutVisitor(personId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const { error: pErr } = await supabase
    .from('users')
    .update({ status: 'DISABLED' })
    .eq('id', personId);

  if (pErr) return false;

  await supabase
    .from('visitor_logs')
    .update({ check_out_at: now, status: 'completed' })
    .eq('user_id', personId)
    .eq('status', 'active');

  return true;
}

/* ------------------------------------------------------------------ *
 *  GATES & USERS
 * ------------------------------------------------------------------ */

export async function findGateById(id: string): Promise<Gate | null> {
  if (!id) return null;

  if (typeof window !== "undefined") {
    try {
      const authStore = (await import("@/stores/authStore")).useAuthStore.getState();
      const token = authStore.token;
      const sessionToken = authStore.user?.currentSessionToken;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (sessionToken) headers["X-Session-Token"] = sessionToken;

      const res = await fetch("/api/gates", { headers });
      if (res.ok) {
        const result = await res.json();
        if (result.success && Array.isArray(result.data) && result.data.length > 0) {
          const query = id.toLowerCase();
          const match = result.data.find((g: any) => {
            const gId = g.id?.toLowerCase();
            const code = g.location_code?.toLowerCase();
            const name = g.name?.toLowerCase();
            return gId === query ||
                   code === query ||
                   name === query ||
                   (query === "1" || query === "gate-1" ? (code === "gate-01" || code === "main" || code === "gate-1" || code === "1") : false) ||
                   (query === "2" || query === "gate-2" ? (code === "gate-02" || code === "hostel" || code === "gate-2" || code === "2") : false) ||
                   (query === "3" || query === "gate-3" ? (code === "gate-03" || code === "back" || code === "gate-3" || code === "3") : false);
          });
          if (match) {
            return { id: match.id, locationCode: match.location_code || match.locationCode, name: match.name, location: match.location, type: match.type, isActive: match.is_active !== undefined ? !!match.is_active : !!match.isActive };
          }
        }
      }
      return null;
    } catch (err) {
      console.warn("findGateById client fetch error:", err);
      return null;
    }
  }

  const client = getDbClient();

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (isUuid) {
    const { data, error } = await client.from('gates').select('*').eq('id', id).maybeSingle();
    if (!error && data) {
      return { id: data.id, locationCode: data.location_code, name: data.name, location: data.location, type: data.type, isActive: data.is_active !== false };
    }
  }

  const { data: allData } = await client.from('gates').select('*');
  if (allData && allData.length > 0) {
    const query = id.toLowerCase();
    const match = allData.find(g => {
      const gId = g.id?.toLowerCase();
      const code = g.location_code?.toLowerCase();
      const name = g.name?.toLowerCase();
      return gId === query ||
             code === query ||
             name === query ||
             (query === "1" || query === "gate-1" ? (code === "gate-01" || code === "main" || code === "gate-1" || code === "1") : false) ||
             (query === "2" || query === "gate-2" ? (code === "gate-02" || code === "hostel" || code === "gate-2" || code === "2") : false) ||
             (query === "3" || query === "gate-3" ? (code === "gate-03" || code === "back" || code === "gate-3" || code === "3") : false);
    });
    if (match) {
      return { id: match.id, locationCode: match.location_code, name: match.name, location: match.location, type: match.type, isActive: match.is_active !== false };
    }
  }

  return null;
}

export async function findAllGates(): Promise<Gate[]> {
  if (typeof window !== "undefined") {
    try {
      const authStore = (await import("@/stores/authStore")).useAuthStore.getState();
      const token = authStore.token;
      const sessionToken = authStore.user?.currentSessionToken;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (sessionToken) headers["X-Session-Token"] = sessionToken;

      const res = await fetch("/api/gates", { headers });
      if (res.ok) {
        const result = await res.json();
        if (result.success && Array.isArray(result.data)) {
          return result.data;
        }
      }
    } catch (err) {
      console.warn("findAllGates client fetch error:", err);
    }
  }

  return getAllGatesLive();
}

export async function findAllUsers(): Promise<User[]> {
  const client = getDbClient();
  const { data, error } = await client.from('users').select('*');
  if (error || !data) return [];
  return data.map(mUser);
}

/**
 * Role → auto-increment unique_id prefix for non-staff roles.
 * Pattern: `ucej-{prefix}-{NNNN}` where NNNN = (max existing NNNN for that
 * prefix) + 1, zero-padded to 4 digits. See docs/unique-id-pattern.md.
 */
const UCEJ_ROLE_PREFIXES: Record<string, string> = {
  student: "s",
  parent: "p",
  guardian: "g",
  visitor: "v",
  worker: "w",
  staff: "STF",
};

/**
 * Auto-generate a ucej-NNNN unique_id for non-staff roles when no explicit
 * uniqueId/employeeId was supplied. Scans the users table for the highest
 * existing numeric suffix matching the role's prefix and increments it.
 * Falls back to 0001 when no existing values exist.
 */
export async function generateUceJUniqueId(role: string): Promise<string> {
  const prefix = UCEJ_ROLE_PREFIXES[role];
  if (!prefix) throw new Error(`No ucej prefix for role "${role}"`);
  // staff uses a bare emp-id (STF-0001); other roles use ucej-NNNN
  const prefixStr = role === "staff" ? `${prefix}-` : `ucej-${prefix}-`;
  try {
    const client = getDbClient();
    const { data } = await client.from("users")
      .select("unique_id")
      .like("unique_id", `${prefixStr}%`);
    let max = 0;
    for (const row of data ?? []) {
      const num = parseInt(String(row.unique_id).slice(prefixStr.length), 10);
      if (!Number.isNaN(num) && num > max) max = num;
    }
    return `${prefixStr}${String(max + 1).padStart(4, "0")}`;
  } catch (e) {
    console.warn("[generateUceJUniqueId] fallback to 0001:", e);
    return `${prefixStr}0001`;
  }
}

/**
 * Insert a user profile into public.users.
 *
 * IMPORTANT: `id` MUST be the UUID of an ALREADY-PROVISIONED Supabase Auth
 * user — public.users.id is a foreign key to auth.users.id (see
 * consolidated_clean_schema.sql). Passwords live only in Supabase Auth;
 * secondary PINs are stored bcrypt-hashed in `initial_pin_hash`.
 */
export async function createUser(userData: {
  id: string;
  name: string;
  role: Role;
  employeeId?: string;
  email?: string;
  phone?: string;
  gateId?: string;
  parentId?: string;
    guardianId?: string;
  supervisedGates?: string[];
  assignedHostel?: string;
  isHod?: boolean;
  departmentId?: string;
  canViewGender?: string[];
  status?: AccountStatus;
  loginIdentifier?: string;
  initialPinHash?: string;
  hostelRoom?: string;
  isHosteller?: boolean;
  uniqueId?: string;
}): Promise<User | null> {
  const db = getDbClient();
  const uniqueId = userData.uniqueId || userData.employeeId || userData.loginIdentifier || userData.email || userData.id;
  const handle = (userData.loginIdentifier || uniqueId || userData.name || `user_${userData.id.replace(/-/g, '').slice(0, 8)}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');

  // Check for roll collision
  if (userData.role === 'student') {
    const { data: existing } = await db.from('student_details')
      .select('user_id').eq('roll', uniqueId).maybeSingle();
    if (existing && existing.user_id !== userData.id) {
      throw new Error(`Roll number/Unique ID ${uniqueId} already assigned to another user.`);
    }
  }

  // The trg_sync_primary_role trigger on users upserts into user_roles,
  // whose gate_app RLS policy requires app.current_role IN ('sysadmin','admin').
  // Run the upsert on a raw pool client that first does SET ROLE gate_app
  // + set_config so the trigger's INSERT passes RLS WITH CHECK.
  const upsertSql = `
    INSERT INTO users (
      id, unique_id, handle, name, role, email, phone, location_id,
      supervised_locations, assigned_hostel, department_id, can_view_gender,
      status, login_identifier, initial_pin_hash
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15
    )
    ON CONFLICT (id) DO UPDATE SET
      unique_id        = EXCLUDED.unique_id,
      handle           = COALESCE(users.handle, EXCLUDED.handle),
      name             = EXCLUDED.name,
      role             = EXCLUDED.role,
      email            = EXCLUDED.email,
      phone            = EXCLUDED.phone,
      location_id          = EXCLUDED.location_id,
      supervised_locations = EXCLUDED.supervised_locations,
      assigned_hostel  = EXCLUDED.assigned_hostel,
      department_id    = EXCLUDED.department_id,
      can_view_gender  = EXCLUDED.can_view_gender,
      status           = EXCLUDED.status,
      login_identifier = EXCLUDED.login_identifier,
      initial_pin_hash = COALESCE(users.initial_pin_hash, EXCLUDED.initial_pin_hash)
    RETURNING id, unique_id, handle, name, role, email, phone, status,
      login_identifier, created_at, updated_at, deleted_at
  `;
  const upsertParams = [
    userData.id,
    uniqueId,
    handle,
    userData.name,
    userData.role,
    userData.email || null,
    userData.phone || null,
    userData.gateId || null,
    userData.supervisedGates || null,
    userData.assignedHostel || userData.hostelRoom || null,
    userData.departmentId || null,
    userData.canViewGender || null,
    userData.status || 'ACTIVE',
    userData.loginIdentifier || uniqueId,
    userData.initialPinHash || null,
  ];
  let data: any = null;
  let error: any = null;
  try {
    data = await withTransaction(
      async (tx) => {
        const res = await tx.query(upsertSql, upsertParams);
        return res.rows[0] || null;
      },
      { currentRole: 'sysadmin' }
    );
  } catch (e) {
    error = { message: errMsg(e), code: errCode(e) };
  }

  if (error) {
    console.error('Error creating user:', error);
    return null;
  }

  // Insert/upsert auxiliary employee_details if applicable
  if (['faculty', 'staff', 'worker', 'operator', 'admin', 'sysadmin', 'caretaker', 'deputy_warden', 'hostel_manager', 'principal', 'vice_principal', 'oie', 'exam_branch'].includes(userData.role) || userData.employeeId || userData.isHod) {
    const finalEmployeeId =
      (userData.employeeId && userData.employeeId.trim()) ||
      (uniqueId && String(uniqueId).trim()) ||
      `EMP-${userData.id.slice(0, 8).toUpperCase()}`;

    try {
      const { error } = await db.from('employee_details').upsert({
        user_id: userData.id,
        employee_id: finalEmployeeId,
        is_hod: userData.isHod || false,
        department_id: userData.departmentId || null,
        staff_category: (userData as any).staffCategory || userData.role,
      }, { onConflict: 'user_id' });

      if (error) console.warn('[createUser] employee_details failed:', error.message);
    } catch (err) {
      console.warn('[createUser] employee_details threw:', errMsg(err) ?? err);
    }
  }

  // Insert/upsert auxiliary student_details if applicable
  if (userData.parentId || userData.role === 'student') {
    const studentRoll = (userData.uniqueId || userData.employeeId || (userData.loginIdentifier && !userData.loginIdentifier.includes('@') ? userData.loginIdentifier : null) || uniqueId).trim().toUpperCase();
    try {
      await db.from('student_details').upsert({
        user_id: userData.id,
        roll: studentRoll,
        guardian_id: userData.guardianId || userData.parentId || null,
        // Removed department_id mapping as column does not exist
        room_number: userData.hostelRoom || userData.assignedHostel || null,
      }, { onConflict: 'user_id' });
    } catch (sErr) {
      console.warn('Non-fatal student_details upsert error:', sErr);
    }
  }

  await addAudit({
    action: 'USER_CREATED',
    userId: 'system',
    userName: 'System',
    role: 'sysadmin',
    details: JSON.stringify({ message: `Created new user ${userData.id} with role student` }),
  });

  return data ? mUser(data) : null;
}

export async function findUserById(id: string): Promise<User | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback */ }

  if (isUuid) {
    const { data, error } = await client.from('users').select('*, employee_details(*), student_details(*)').eq('id', id).maybeSingle();
    if (!error && data) return mUser(data);
  }

  const { data: uData } = await client.from('users').select('*, employee_details(*), student_details(*)').eq('unique_id', id).maybeSingle();
  if (uData) return mUser(uData);

  return null;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const { data, error } = await supabase
    .from('users')
    .select('*, employee_details(*)')
    .eq('email', email.trim().toLowerCase())
    .maybeSingle();

  if (error || !data) return null;
  return mUser(data);
}

export async function findUserByLogin(login: string): Promise<User | null> {
  return findUserByEmail(login);
}

// NOTE: `verifyLogin` was REMOVED. Password verification belongs exclusively
// to Supabase Auth (`signInWithPassword`) — application code must never
// authenticate users by merely looking up a row.

export async function hashPin(pin: string): Promise<string> {
  return await bcrypt.hash(pin, 10);
}

/* ------------------------------------------------------------------ *
 *  THUMBPRINT / BIOMETRIC VERIFICATION
 * ------------------------------------------------------------------ */

/** Registration-time helper: bcrypt-hash a thumbprint signature (cost 10). */
export async function hashThumbprint(signature: string): Promise<string> {
  return bcrypt.hash(signature, 10);
}

/**
 * Store a new thumbprint hash for a user. Uses the service client so the
 * write bypasses RLS (only server routes should call this). Never persist
 * the raw biometric — hash it first with `hashThumbprint`.
 */
export async function registerThumbprint(userId: string, hash: string): Promise<boolean> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  const { error } = await client
    .from('users')
    .update({ thumbprint_hash: hash, thumbprint_verified_at: new Date().toISOString() })
    .eq('id', userId);
  return !error;
}

/** Remove a user's stored thumbprint. */
export async function clearThumbprint(userId: string): Promise<boolean> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  const { error } = await client
    .from('users')
    .update({ thumbprint_hash: null, thumbprint_verified_at: null })
    .eq('id', userId);
  return !error;
}

/**
 * Look up a user's stored thumbprint hash. Returns `null` when the user
 * doesn't exist or has no thumbprint registered — that's the operator
 * "thumbprint not in database" fallback case.
 */
export async function getThumbprint(userId: string): Promise<{
  hash: string;
  name: string;
  uniqueId: string;
} | null> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  const { data, error } = await client
    .from('users')
    .select('thumbprint_hash, name, unique_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data || !data.thumbprint_hash) return null;
  return {
    hash: data.thumbprint_hash,
    name: data.name ?? 'Unknown',
    uniqueId: data.unique_id ?? userId,
  };
}

/**
 * Verify a user's thumbprint against the stored bcrypt hash.
 */
export async function verifyThumbprint(userId: string, signature: string): Promise<boolean> {
  const tp = await getThumbprint(userId);
  if (!tp || !tp.hash) return false;
  return bcrypt.compare(signature, tp.hash);
}

export async function updateAccountStatus(userId: string, newStatus: AccountStatus): Promise<boolean> {
  const db = getDbClient();
  const { data: user } = await db.from('users').select('name, status').eq('id', userId).single();
  const { error } = await db.from('users').update({ status: newStatus }).eq('id', userId);
  if (error) return false;

  await addAudit({
    action: 'USER_STATUS_UPDATED',
    userId: 'system',
    userName: 'System',
    role: 'sysadmin' as Role,
    details: `Updated status for user ${user?.name ?? userId} from ${user?.status} to ${newStatus}`,
  });

  // Revoke all Supabase Auth sessions so the status change takes effect
  // immediately (e.g., locking an account kicks the user out).
  const revoked = await invalidateAllUserSessions(userId);
  if (!revoked) {
    console.error(`Failed to revoke sessions for user ${userId} after status change`);
  }

  return true;
}

export const SYSTEM_ACTOR = "system";

export async function updateUserRole(userId: string, newRole: Role, actorId: string): Promise<boolean> {
  const db = getDbClient();
  const { data: user } = await db.from('users').select('name, role').eq('id', userId).single();
  const { data: actor } = await db.from('users').select('name, role').eq('id', actorId).maybeSingle();

  // SECURITY GUARD: Only sysadmin (or system processes) can assign sysadmin role
  if (newRole === 'sysadmin' && actorId !== SYSTEM_ACTOR && actor?.role !== 'sysadmin') {
    console.error(`Forbidden role escalation attempt: actor ${actorId} (${actor?.role}) tried to grant sysadmin to ${userId}`);
    return false;
  }

  // Use withTransaction with actor role context so the GUCs are set when
  // trg_sync_primary_role fires on the UPDATE — the trigger's INSERT into
  // user_roles has a WITH CHECK (app.current_role IN sysadmin/admin) policy
  // that fails silently without the GUC.
  const res = await withTransaction(
    async (tx) => {
      const r = await tx.query(
        `UPDATE public.users SET role = $1, updated_at = NOW() WHERE id = $2::uuid RETURNING id`,
        [newRole, userId],
      );
      if (r.rowCount === 0) throw new Error('user not found or role update failed');
      return r.rowCount;
    },
    { currentRole: actor?.role ?? 'admin', currentUserId: actorId },
  ).catch((err) => {
    console.error('[updateUserRole] RLS update failed:', errMsg(err) ?? err);
    return 0;
  });
  if (!res) return false;

  await addAudit({
    action: 'USER_ROLE_UPDATED',
    userId: actorId,
    userName: actor?.name ?? 'Unknown',
    role: 'admin',
    details: `Updated role for user ${user?.name ?? userId} from ${user?.role} to ${newRole}`,
  });

  // Revoke all Supabase Auth sessions so stale tokens cannot keep exercising
  // the old role (role changes require re-authentication).
  const revoked = await invalidateAllUserSessions(userId);
  if (!revoked) {
    console.error(`Failed to revoke sessions for user ${userId} after role change`);
  }

  return true;
}

// NOTE: `revokeAllSessions` (legacy custom-sessions table) was REMOVED.
// Session revocation is handled by `invalidateAllUserSessions` in
// '@/lib/dbClient', which calls Supabase Auth's Admin signOut API.

/* ------------------------------------------------------------------ *
 *  SCAN & LOG LOGIC
 * ------------------------------------------------------------------ */

export async function lastScanFor(uniqueId: string): Promise<Scan | null> {
  const formattedId = sanitizePostgrestParam(uniqueId).toUpperCase();
  // Use service client to bypass RLS
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }
  const { data, error } = await client
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(*)')
    .eq('users.unique_id', formattedId)
    .order('timestamp', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return mScan(data);
}

export async function scansToday(): Promise<Scan[]> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey(*)')
    .gte('timestamp', todayStart.toISOString())
    .order('timestamp', { ascending: false });

  if (error || !data) return [];
  return data.map(mScan);
}

export async function personsInside(): Promise<Person[]> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback */ }

  const { data, error } = await client
    .from('campus_occupancy')
    .select('*, users(*)')
    .eq('current_status', 'IN');

  if (error || !data) return [];
  return data.map((d: any) => mPerson(d.users));
}

export const studentsInside = personsInside;

export async function campusCount(): Promise<number> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback */ }

  const { count, error } = await client
    .from('campus_occupancy')
    .select('*', { count: 'exact', head: true })
    .eq('current_status', 'IN');

  if (error || count === null) return 0;
  return count;
}

export async function isDuplicate(uniqueId: string, direction: ScanDirection, windowSeconds = 5): Promise<boolean> {
  const cutoff = new Date(Date.now() - windowSeconds * 1000).toISOString();
  const formattedId = uniqueId.trim().toUpperCase();

  // Use service client to bypass RLS
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  const { data, error } = await client
    .from('movement_logs')
    .select('id, users:users!movement_logs_user_id_fkey!inner(unique_id)')
    .eq('users.unique_id', formattedId)
    .eq('direction', direction)
    .gte('timestamp', cutoff)
    .limit(1);

  if (error || !data) return false;
  return data.length > 0;
}

export async function inferDirection(uniqueId: string): Promise<InferredDirection> {
  const l = await lastScanFor(uniqueId);
  if (!l) return "RECONCILIATION_REQUIRED"; // no scan history — can't guess
  const ageMs = Date.now() - new Date(l.timestamp).getTime();
  if (ageMs > RECONCILIATION_STALE_MS) return "RECONCILIATION_REQUIRED"; // stale state
  return l.direction === "IN" ? "OUT" : "IN";
}

export async function getAllLogs(f?: {
  gateId?: string;
  date?: string;
  from?: string;
  to?: string;
  direction?: string;
  reason?: string;
  search?: string;
  personType?: string;
  page?: number;
  limit?: number;
}) {
  let query = supabase
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(name, role, unique_id, department_id, student_details:student_details!student_details_user_id_fkey(year))', { count: 'exact' });

  if (f?.gateId) query = query.eq('location_id', f.gateId);
  if (f?.direction) query = query.eq('direction', f.direction);
  if (f?.reason) query = query.eq('reason', f.reason);
  if (f?.personType) {
    const roleValue = f.personType === 'parent' ? 'guardian' : f.personType;
    query = query.eq('users.role', roleValue);
  }

  if (f?.search) {
    const s = f.search.trim();
    query = query.or(`name.ilike.%${s}%,unique_id.ilike.%${s}%,department_id.ilike.%${s}%`, { foreignTable: 'users' });
  }

  if (f?.date) {
    const start = new Date(f.date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(f.date);
    end.setHours(23, 59, 59, 999);
    query = query.gte('timestamp', start.toISOString()).lte('timestamp', end.toISOString());
  } else {
    if (f?.from) query = query.gte('timestamp', f.from);
    if (f?.to) query = query.lte('timestamp', f.to);
  }

  query = query.order('timestamp', { ascending: false });

  const page = f?.page || 1;
  const limit = f?.limit || 50;
  const fromIdx = (page - 1) * limit;
  const toIdx = fromIdx + limit - 1;

  query = query.range(fromIdx, toIdx);

  const { data, error, count } = await query;
  if (error) {
    console.error('Error fetching gate logs:', error);
    return { logs: [], total: 0, pages: 0, page, limit };
  }

  const logs = (data || []).map(mScan);
  const total = count || 0;
  const pages = Math.ceil(total / limit);

  return { logs, total, pages, page, limit };
}

/* ------------------------------------------------------------------ *
 *  AUDIT LOGS & NOTIFICATIONS
 * ------------------------------------------------------------------ */

export async function addAudit(entry: {
  action: string;
  userId: string;
  userName?: string;
  role?: Role;
  details: string | Record<string, any>;
  gateId?: string;
  requestId?: string;
}) {
  const id = `audit-${Date.now()}-${randomBytes(4).toString("hex")}`;
  const timestamp = new Date().toISOString();
  // Ensure details is always an object for JSONB
  let detailObject: any = entry.details;
  if (typeof entry.details === 'string') {
    detailObject = { message: entry.details };
  } else if (typeof entry.details !== 'object' || entry.details === null) {
      detailObject = { value: entry.details };
  }
  if (entry.requestId && typeof detailObject === 'object' && detailObject !== null && !detailObject.request_id) {
    detailObject = { ...detailObject, request_id: entry.requestId };
  }

  const { getSupabaseServiceClient } = await import('./dbClient');
  const serviceClient = getSupabaseServiceClient();

  let targetUserId: string | null = null;
  if (typeof entry.userId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.userId)) {
    const { data: userExists } = await serviceClient.from('users').select('id').eq('id', entry.userId).maybeSingle();
    if (userExists) targetUserId = entry.userId;
  }

  const auditRow: any = {
    action: entry.action,
    user_id: targetUserId,
    user_name: entry.userName || "System User",
    user_role: entry.role || null,
    details: detailObject, // Pass as object directly to Supabase driver
    timestamp,
  };
  // CEJ fix: audit_logs gained a location_id column (20261222000001). Persist the
  // gate scope when provided so gate-scoped audit entries are queryable.
  if (entry.gateId) auditRow.location_id = entry.gateId;

  let { error } = await serviceClient.from('audit_logs').insert(auditRow);
  if (error && error.code === 'PGRST204') {
    delete (auditRow as any).user_role;
    const retry = await serviceClient.from('audit_logs').insert(auditRow);
    error = retry.error;
  }
  if (error && error.code === '23503') {
    auditRow.user_id = null;
    await serviceClient.from('audit_logs').insert(auditRow);
  } else if (error) {
    console.error('Error inserting audit log:', error);
  }
}

export async function addNotification(
  recipientType: string,
  recipientId: string,
  type: string,
  title: string,
  message: string,
  gateId?: string
) {
  const id = `notif-${Date.now()}-${randomBytes(4).toString("hex")}`;
  const timestamp = new Date().toISOString();

  const validRecipientType = (['user', 'role', 'department', 'parent', 'guardian', 'all'].includes(recipientType) ? recipientType : 'user') as any;

  const notifRow = {
    id,
    type: type || 'system',
    priority: 'medium',
    title,
    message,
    recipient_id: recipientId || 'all',
    recipient_type: validRecipientType,
    channels: '{in_app}',
    data: gateId ? { location_id: gateId } : {},
    read_at: null,
    created_at: timestamp,
  };

  const { error } = await getDbClient().from('notifications').insert(notifRow);
  if (error) {
    console.error('Error creating notification:', error);
  }
}

/* ------------------------------------------------------------------ *
 *  DASHBOARD & STATS
 * ------------------------------------------------------------------ */

// CEJ-88 fix: dashboard() now accepts an optional gateId so callers can
// scope the scan/trend queries and the per-gate locations list to a single
// gate. When gateId is omitted the behaviour stays campus-wide.
export async function dashboard(gateId?: string | null): Promise<DashboardData> {
  const db = getDbClient();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  // CEJ-88/89 fix: movement_logs has no person_type/department columns —
  // embed the joined user (mScan expects r.users) instead of selecting
  // non-existent columns, and scope every scan query to the requested gate.
  let todayScansBuilder: any = db.from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(unique_id, name, role, department_id, student_details:student_details!student_details_user_id_fkey(year))')
    .gte('timestamp', todayStart.toISOString());
  let todayInCountBuilder: any = db.from('movement_logs')
    .select('id', { count: 'exact', head: true })
    .gte('timestamp', todayStart.toISOString())
    .eq('direction', 'IN');
  let todayOutCountBuilder: any = db.from('movement_logs')
    .select('id', { count: 'exact', head: true })
    .gte('timestamp', todayStart.toISOString())
    .eq('direction', 'OUT');
  let yesterdayInBuilder: any = db.from('movement_logs')
    .select('id', { count: 'exact', head: true })
    .gte('timestamp', yesterdayStart.toISOString())
    .lt('timestamp', todayStart.toISOString())
    .eq('direction', 'IN');
  let yesterdayOutBuilder: any = db.from('movement_logs')
    .select('id', { count: 'exact', head: true })
    .gte('timestamp', yesterdayStart.toISOString())
    .lt('timestamp', todayStart.toISOString())
    .eq('direction', 'OUT');
  if (gateId) {
    todayScansBuilder = todayScansBuilder.eq('location_id', gateId);
    todayInCountBuilder = todayInCountBuilder.eq('location_id', gateId);
    todayOutCountBuilder = todayOutCountBuilder.eq('location_id', gateId);
    yesterdayInBuilder = yesterdayInBuilder.eq('location_id', gateId);
    yesterdayOutBuilder = yesterdayOutBuilder.eq('location_id', gateId);
  }

  const [
    onCampusCount,
    todayScansRes,
    todayInRes,
    todayOutRes,
    yesterdayInRes,
    yesterdayOutRes,
    activeAlertsRes,
    allGates,
    userRolesRes,
  ] = await Promise.all([
    campusCount(),
    todayScansBuilder
      .order('timestamp', { ascending: false })
      .limit(2000),
    todayInCountBuilder,
    todayOutCountBuilder,
    yesterdayInBuilder,
    yesterdayOutBuilder,
    db.from('alerts')
      .select('*')
      .eq('resolved', false)
      .order('timestamp', { ascending: false })
      .limit(50),
    getAllGatesLive(),
    db.from('users').select('role').limit(5000),
  ]);

  const todayScans = (todayScansRes.data || []).map(mScan);
  const SEVERITY_WEIGHT: Record<AlertSeverity, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  const activeAlerts = (activeAlertsRes.data || [])
    .map(mAlert)
    .sort((a, b) => {
      const sevDiff = SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity];
      if (sevDiff !== 0) return sevDiff;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    })
    .slice(0, 20);

  const todayIn = typeof todayInRes?.count === 'number' ? todayInRes.count : todayScans.filter((s: Scan) => s.direction === "IN").length;
  const todayOut = typeof todayOutRes?.count === 'number' ? todayOutRes.count : todayScans.filter((s: Scan) => s.direction === "OUT").length;
  const totalScans = todayIn + todayOut;

  const yesterdayIn = yesterdayInRes.count || 0;
  const yesterdayOut = yesterdayOutRes.count || 0;

  const calcTrend = (cur: number, prev: number) => {
    if (prev === 0) return cur > 0 ? "+100% vs yesterday" : "0% vs yesterday";
    const diff = ((cur - prev) / prev) * 100;
    const sign = diff >= 0 ? "+" : "";
    return `${sign}${diff.toFixed(1)}% vs yesterday`;
  };

  // CEJ-88 fix: when a gateId was requested, only list that gate (the page
  // looks up its own gate in this array).
  const gatesForDisplay = gateId
    ? allGates.filter((gate: Gate) => String(gate.id) === String(gateId))
    : allGates;

  const locations = gatesForDisplay.map((gate: Gate) => {
    const gateScans = todayScans.filter((s: Scan) => s.gateId === gate.id);
    const lastScan = gateScans.length > 0 ? gateScans[0] : null;
    return {
      ...gate,
      currentScanCount: gateScans.length,
      lastScan,
    };
  });

  const deptCounts: Record<string, { in: number; out: number; name?: string }> = {};
  DEPARTMENTS.forEach((d) => {
    deptCounts[d.code] = { in: 0, out: 0, name: d.name };
  });

  todayScans.forEach((s: any) => {
    // mScan() returns the department as a full name (or a raw code) — map it
    // back to the DEPARTMENTS code so it matches the deptCounts keys.
    const deptMatch = s.department
      ? DEPARTMENTS.find((d) => d.code === s.department || d.name === s.department)
      : undefined;
    const deptCode = deptMatch?.code || (s.department ? String(s.department).trim().toUpperCase() : undefined);
    const deptName = deptMatch?.name || s.department || "Other";
    if (deptCode) {
      if (!deptCounts[deptCode]) {
        deptCounts[deptCode] = { in: 0, out: 0, name: deptName };
      }
      if (s.direction === "IN") deptCounts[deptCode].in++;
      else deptCounts[deptCode].out++;
    }
  });

  const totalDeptScans = Object.values(deptCounts).reduce(
    (acc, curr) => acc + curr.in + curr.out,
    0
  );

  const deptBreakdown = Object.entries(deptCounts).map(([code, counts]) => {
    const total = counts.in + counts.out;
    const pct = totalDeptScans > 0 ? Math.round((total / totalDeptScans) * 100) : 0;

    return {
      dept: counts.name || code,
      deptCode: code,
      in: counts.in,
      out: counts.out,
      pct,
    };
  });

  // Calculate person type breakdown
  const personTypes: PersonType[] = [
    "student", "faculty", "staff", "worker", "visitor", "parent",
    "guardian", "hod", "principal", "operator", "admin", "sysadmin"
  ];
  const personTypeBreakdown: Record<PersonType, PersonTypeStats> = {
    student: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    faculty: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    staff: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    worker: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    visitor: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    parent: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    guardian: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    hod: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    principal: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    operator: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    admin: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
    sysadmin: { total: 0, onCampus: 0, inToday: 0, outToday: 0, attendanceRate: 0 },
  };

  const userRoles = userRolesRes.data || [];
  userRoles.forEach((u: any) => {
    const role = (u.role || 'student') as PersonType;
    if (personTypeBreakdown[role]) {
      personTypeBreakdown[role].total++;
    }
  });

  // Calculate current on-campus counts per type from campus_occupancy
  let occupants: any[] = [];
  try {
    const occRes = await db.from('campus_occupancy').select('user_id').eq('current_status', 'IN');
    occupants = occRes.data || [];
  } catch (occErr) {
    console.error('[dashboard] Error fetching campus occupants:', occErr);
    occupants = [];
  }

  if (occupants.length > 0) {
    const occupantIds = occupants.map((o: any) => o.user_id);
    const { data: occRoles } = await db.from('users').select('role').in('id', occupantIds);
    (occRoles || []).forEach((u: any) => {
      const role = (u.role || 'student') as PersonType;
      if (personTypeBreakdown[role]) {
        personTypeBreakdown[role].onCampus++;
      }
    });
  }

  todayScans.forEach((s: any) => {
    const type = (s.personType || "student") as PersonType;
    if (personTypeBreakdown[type]) {
      if (s.direction === "IN") personTypeBreakdown[type].inToday++;
      else personTypeBreakdown[type].outToday++;
    }
  });

  // Compute attendance rates per type
  Object.keys(personTypeBreakdown).forEach((k) => {
    const key = k as PersonType;
    const stats = personTypeBreakdown[key];
    stats.attendanceRate = stats.total > 0
      ? Math.round((Math.max(stats.onCampus, stats.inToday) / stats.total) * 100)
      : 0;
  });

  const facultyStats = personTypeBreakdown.faculty;
  const totalFaculty = facultyStats.total || 0;
  const onCampusFaculty = facultyStats.onCampus || 0;
  const facultyMetrics = {
    totalFaculty,
    onCampus: onCampusFaculty,
    inToday: facultyStats.inToday || 0,
    outToday: facultyStats.outToday || 0,
    attendancePercentage: totalFaculty > 0 
      ? Math.round((onCampusFaculty / totalFaculty) * 100) 
      : 0,
  };

  const passes = await findGatePasses({ limit: 10 });

  return {
    onCampus: onCampusCount,
    todayIn,
    todayOut,
    totalScans,
    activeAlerts: activeAlerts.length,
    trendOnCampus: calcTrend(onCampusCount, yesterdayIn - yesterdayOut),
    trendOut: calcTrend(todayOut, yesterdayOut),
    trendScans: calcTrend(totalScans, yesterdayIn + yesterdayOut),
    locations,
    activityFeed: todayScans.slice(0, 20),
    deptBreakdown,
    personTypeBreakdown,
    facultyMetrics,
    alerts: activeAlerts,
    gatePasses: passes,
  };
}

// --------------------------------------------------------------------------- *
// DAILY GATE STATS (per-day table that resets each new day at midnight)
// --------------------------------------------------------------------------- *

function getIstDateString(d: Date = new Date()): string {
  // en-CA format is YYYY-MM-DD
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Read per-day gate stats from the `daily_stats` table.
 *
 * The table holds one row per (date, gate). Because rows are keyed by date, a
 * scan after local midnight creates a fresh row — today's entries/exits start
 * at zero while all historical days remain recorded.
 *
 * @param date YYYY-MM-DD; defaults to today (Asia/Kolkata day, matching the table rows)
 * @param gateId optional gate UUID to scope; omitted = all gates summary
 */
export async function getDailyStats(date?: string, gateId?: string): Promise<DailyGateStats | DailyGateStats[] | null> {
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  const day = date || getIstDateString();

  let query = client
    .from('daily_stats')
    .select('date, location_id, location_code, entries, exits, peak_hour, peak_count, on_campus_last, updated_at')
    .eq('date', day);

  if (gateId) query = query.eq('location_id', gateId);

  const { data, error } = await query;
  if (error || !data) return null;

  const rows: DailyGateStats[] = data.map((r: any) => ({
    date: r.date,
    gateId: r.location_id,
    locationCode: r.location_code,
    entries: Number(r.entries || 0),
    exits: Number(r.exits || 0),
    peakHour: r.peak_hour ?? undefined,
    peakCount: r.peak_count ?? undefined,
    onCampusLast: r.on_campus_last ?? undefined,
    updatedAt: r.updated_at,
  }));

  return gateId ? (rows[0] ?? null) : rows;
}

export async function statsToday(gateId?: string): Promise<{
  entries: number;
  exits: number;
  onCampus: number;
  lastScan: Scan | null;
  recentScans: Scan[];
  personTypeBreakdown: Record<PersonType, PersonTypeStats>;
}> {
  // Use Asia/Kolkata day boundary matching schema triggers
  const day = getIstDateString();
  const dayStartUTC = `${day}T00:00:00+05:30`;

  // Read scan history from movement_logs (the active table writes go to).
  // The legacy "gate_logs" table is not written to anymore, so reading from
  // it always returned zero entries/exits.
  let todayScansQuery = supabase
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey(name, role, unique_id, department_id)')
    .gte('timestamp', dayStartUTC)
    .order('timestamp', { ascending: false });

  // Scope to the operator's gate when one is provided.
  if (gateId) {
    todayScansQuery = todayScansQuery.eq('location_id', gateId);
  }

  const [todayScansRes, onCampusCount, allPersons] = await Promise.all([
    todayScansQuery,
    campusCount(),
    findAllPersons(),
  ]);

  const todayScans = (todayScansRes.data || []).map(mScan);

  // Prefer the authoritative per-day `daily_stats` counter (auto-reset at
  // midnight) when a row exists; otherwise fall back to a live computation
  // from today's movement_logs so the page is never stuck on 0.
  let entries: number;
  let exits: number;
  let dailyRow: DailyGateStats | DailyGateStats[] | null = null;
  try {
    dailyRow = await getDailyStats(day, gateId);
  } catch { /* daily_stats may not be migrated on this DB yet; fall through */ }
  const row = Array.isArray(dailyRow) ? dailyRow[0] : dailyRow;
  if (row) {
    entries = row.entries;
    exits = row.exits;
  } else {
    entries = todayScans.filter((s: any) => s.direction === 'IN').length;
    exits = todayScans.filter((s: any) => s.direction === 'OUT').length;
  }
  const lastScan = todayScans.length > 0 ? todayScans[0] : null;

  const personTypeBreakdown: Record<PersonType, PersonTypeStats> = {
    student: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    faculty: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    staff: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    worker: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    visitor: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    parent: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    guardian: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    hod: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    principal: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    operator: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    admin: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
    sysadmin: { total: 0, onCampus: 0, inToday: 0, outToday: 0 },
  };

  allPersons.forEach((p: any) => {
    const pType = p.personType as PersonType;
    if (personTypeBreakdown[pType]) {
      personTypeBreakdown[pType].total++;
    }
  });

  todayScans.forEach((s: any) => {
    const type = (s.personType || "student") as PersonType;
    if (personTypeBreakdown[type]) {
      if (s.direction === "IN") personTypeBreakdown[type].inToday++;
      else personTypeBreakdown[type].outToday++;
    }
  });

  const personMap = new Map<string, any>();
  allPersons.forEach((p: any) => {
    if (p.uniqueId) personMap.set(p.uniqueId.toUpperCase(), p);
  });

  const filteredRecentScans = todayScans.filter((scan: any) => {
    const person = personMap.get(scan.roll?.toUpperCase() || scan.uniqueId?.toUpperCase());
    if (!person) return false;

    if (person.personType === "student") {
      const type = person.studentType || "";
      if (type === "DM" || type === "DF") {
        return true;
      }
      if (type === "HM" || type === "HF") {
        return scan.direction === "OUT";
      }
    }
    return false;
  });

  return {
    entries,
    exits,
    onCampus: onCampusCount,
    lastScan,
    recentScans: filteredRecentScans.slice(0, 10),
    personTypeBreakdown,
  };
}

export async function getPersonStatus(uniqueId: string): Promise<{ status: "IN" | "OUT"; lastScan: Scan | null; name?: string }> {
  const formattedId = uniqueId.trim().toUpperCase();

  // Use service client to bypass RLS — access control is enforced at the API layer
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }

  // Only include id (UUID) filter when the input looks like a valid UUID
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(formattedId);
  const orFilter = isUuid
    ? `unique_id.eq.${formattedId},id.eq.${formattedId}`
    : `unique_id.eq.${formattedId}`;

  // First get the person by ID using parameterized query
  let person: { id: string; name: string } | null = null;
  if (isUuid) {
    const { data: pById } = await client.from('users').select('id, name').eq('id', formattedId).maybeSingle();
    person = pById;
  }
  if (!person) {
    const { data: pByUniqueId, error: personErr } = await client.from('users').select('id, name').eq('unique_id', formattedId).maybeSingle();
    if (!personErr && pByUniqueId) person = pByUniqueId;
  }

  if (!person) {
    return { status: "OUT", lastScan: null };
  }

  // Query campus_occupancy by user_id (parameterized) — use service client to bypass RLS
  const { data: occupancy, error: occErr } = await client
    .from('campus_occupancy')
    .select('current_status, last_log_id')
    .eq('user_id', person.id)
    .maybeSingle();

  if (occErr) {
    console.error('Error fetching occupancy:', occErr);
  }

  const lastScan = await lastScanFor(formattedId);
  
  return {
    status: occupancy?.current_status === "IN" ? "IN" : "OUT",
    lastScan,
    name: person.name,
  };
}

// Backward compatibility alias
export const getStudentStatus = getPersonStatus;

export async function getPersonHistory(uniqueId: string, limit: number = 20): Promise<Scan[]> {
  const formattedId = sanitizePostgrestParam(uniqueId).toUpperCase();
  // Use service client to bypass RLS
  let client = supabase;
  try {
    const { getSupabaseServiceClient } = await import('./dbClient');
    client = getSupabaseServiceClient();
  } catch { /* fallback to anon client */ }
  const { data, error } = await client
    .from('movement_logs')
    .select('*, users:users!movement_logs_user_id_fkey!inner(*)')
    .eq('users.unique_id', formattedId)
    .order('timestamp', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data.map(mScan);
}

export const getStudentHistory = getPersonHistory;

export async function getLinkedPersons(
  userId: string,
  // Issue issue-388: support reverse lookup — find guardians of a student, not
  // just children of a guardian. Callers must pass a direction explicitly.
  direction: 'children_of' | 'guardians_of' = 'children_of',
): Promise<Person[]> {
  const db = getDbClient();

  if (direction === 'children_of') {
    // Original: return students whose guardian_id === userId
    const { data: sDetails, error: sErr } = await db
      .from('student_details')
      .select('*')
      .eq('guardian_id', userId);

    if (sErr || !sDetails || sDetails.length === 0) return [];
    const userIds = sDetails.map((d: any) => d.user_id).filter(Boolean);
    if (userIds.length === 0) return [];

    const { data: users, error: uErr } = await db
      .from('users')
      .select('*')
      .in('id', userIds);

    if (uErr || !users) return [];
    const sMap = new Map((sDetails || []).map((s: any) => [s.user_id, s]));
    // child_id is the stable contract used by API callers
    // (permissions route filters on c.child_id). Map it explicitly from
    // student_details.user_id; the `id` field is also exposed for clarity.
    return users.map((u: any) => ({
      ...mPerson({ ...u, student_details: sMap.get(u.id) }),
      child_id: u.id,
    }));
  }

  // direction === 'guardians_of': return users whose id is the guardian of userId's student record
  const { data: sDetail, error: sdErr } = await db
    .from('student_details')
    .select('guardian_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (sdErr || !sDetail?.guardian_id) return [];

  const { data: guardian, error: gErr } = await db
    .from('users')
    .select('*')
    .eq('id', sDetail.guardian_id)
    .maybeSingle();

  if (gErr || !guardian) return [];
  return [mPerson(guardian)];
}

export const getParentChildren = getLinkedPersons;

/* ------------------------------------------------------------------ *
 *  PARENT (GUARDIAN) MANAGEMENT
 * ------------------------------------------------------------------ */

export interface ParentListing {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  uniqueId: string | null;
  status: string;
  children: Array<{ id: string; roll: string; name: string; status: string }>;
}

export interface ParentListingFilters {
  q?: string;
  role?: string;
  includeUnlinked?: boolean;
}

/**
 * List parent/guardian users with their linked students
 * (student_details.guardian_id = parent user id).
 */
export async function listParents(filters: ParentListingFilters = {}): Promise<ParentListing[]> {
  const svc = getSupabaseServiceClient();
  const role = filters.role || "guardian";

  const { data: parentRows, error: pErr } = await svc
    .from("users")
    .select("id, name, email, phone, unique_id, status, role")
    .eq("role", role);

  if (pErr || !parentRows || parentRows.length === 0) return [];

  // Bulk-load every student_details row that points at these parents.
  const { data: guardLinks, error: gErr } = await svc
    .from("student_details")
    .select("user_id, roll, guardian_id")
    .in("guardian_id", parentRows.map((r: any) => r.id));

  if (gErr) return [];

  const linkedStudentIds = (guardLinks || []).map((g: any) => g.user_id).filter(Boolean);
  let studentMap: Map<string, any> = new Map();
  if (linkedStudentIds.length > 0) {
    const { data: students } = await svc
      .from("users")
      .select("id, name, status, unique_id")
      .in("id", linkedStudentIds);

    studentMap = new Map<string, any>((students || []).map((s: any) => [s.id, s]));
  }

  const byParent = new Map<string, Array<{ id: string; roll: string; name: string; status: string }>>();
  for (const link of guardLinks || []) {
    const s = studentMap.get(link.user_id);
    if (!s) continue;
    const arr = byParent.get(link.user_id) || [];
    arr.push({ id: s.id, roll: link.roll || s.unique_id || s.id, name: s.name, status: s.status });
    byParent.set(link.user_id, arr);
  }

  const needle = (filters.q || "").trim().toLowerCase();
  return parentRows
    .map((r: any): ParentListing => ({
      id: r.id,
      name: r.name || "—",
      email: r.email || "—",
      phone: r.phone || null,
      uniqueId: r.unique_id || null,
      status: r.status || "ACTIVE",
      children: byParent.get(r.id) || [],
    }))
    .filter((p) => {
      if (needle) {
        const hay = `${p.name} ${p.email} ${p.uniqueId || ""} ${p.phone || ""} ${p.children.map((c) => c.name).join(" ")}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (!filters.includeUnlinked && p.children.length === 0) return false;
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Link a parent/guardian user to a student: sets
 * student_details.guardian_id = parentUserId on the student's row.
 * Pass parentUserId = null/'' to unlink.
 */
export async function linkParentToStudent(
  studentUserId: string,
  parentUserId: string | null,
  actorId?: string,
): Promise<{ ok: boolean; guardianId: string | null }> {
  const svc = getSupabaseServiceClient();
  // Ensure a student_details row exists for the student (roll = their unique_id).
  const { data: stu } = await svc
    .from("users")
    .select("id, unique_id")
    .eq("id", studentUserId)
    .maybeSingle();
  if (!stu) throw new Error("Student user not found");

  const { data: existing } = await svc
    .from("student_details")
    .select("user_id")
    .eq("user_id", studentUserId)
    .maybeSingle();

  if (existing) {
    await svc
      .from("student_details")
      .update({ guardian_id: parentUserId })
      .eq("user_id", studentUserId);
  } else {
    await svc
      .from("student_details")
      .insert({
        user_id: studentUserId,
        roll: stu.unique_id || null,
        guardian_id: parentUserId,
      });
  }

  await addAudit({
    action: "GUARDIAN_LINK_UPDATED",
    userId: actorId || "system",
    userName: "SysAdmin",
    role: "sysadmin",
    details: parentUserId
      ? `Linked guardian ${parentUserId} to student ${studentUserId}`
      : `Unlinked guardian for student ${studentUserId}`,
  });

  return { ok: true, guardianId: parentUserId };
}

/**
 * Fetch the student_details.guardian_id for one student user id.
 */
export async function getStudentGuardianLink(studentUserId: string): Promise<string | null> {
  const svc = getSupabaseServiceClient();
  const { data } = await svc
    .from("student_details")
    .select("guardian_id")
    .eq("user_id", studentUserId)
    .maybeSingle();
  return data?.guardian_id ?? null;
}

export async function linkGuardianToStudentRow(
  studentUserId: string,
  fields: { parentEmail?: string | null; parentMobile?: string | null; guardianName?: string | null },
): Promise<{ guardianId: string | null }> {
  const email = (fields.parentEmail ?? "").trim().toLowerCase() || null;
  const mobile = (fields.parentMobile ?? "").trim() || null;
  const name = (fields.guardianName ?? "").trim() || null;
  if (!email && !mobile) return { guardianId: null };

  const svc = getSupabaseServiceClient();
  // 1. Find an existing guardian/parent user by email (exact) or mobile (exact).
  const filter = email ? "email" : "phone";
  const value = email ?? mobile!;
  const { data: existing } = await svc
    .from("users")
    .select("id, role, name, phone")
    .eq(filter, value)
    .in("role", ["guardian", "parent"])
    .maybeSingle();

  let guardianId: string;
  if (existing) {
    guardianId = existing.id;
    // Keep the guardian's phone/name fresh from the sheet.
    const patch: Record<string, string> = {};
    if (mobile && existing.phone !== mobile) patch.phone = mobile;
    if (name && existing.name !== name) patch.name = name;
    if (Object.keys(patch).length > 0) {
      await svc.from("users").update(patch).eq("id", guardianId);
    }
  } else {
    // 2. Create the guardian user. unique_id is generated (ucej-g-NNNN).
    const uniqueId = await generateUceJUniqueId("guardian");
    const { data: created, error: insErr } = await svc
      .from("users")
      .insert({
        name: name || (email ? email.split("@")[0] : "Guardian"),
        email: email || `${mobile}@nolink.local`,
        phone: mobile,
        role: "guardian",
        unique_id: uniqueId,
        login_identifier: uniqueId,
        status: "ACTIVE",
        // Initial password is random + must-change; the guardian can reset via
        // the /bootstrap enrollment code path or admin issuance later.
        password_hash: "$2b$10$GENERATED_AT_IMPORT_PLACEHOLDER",
        pin_must_change: true,
        password_must_change: true,
        auth_provider: "email",
      })
      .select("id")
      .single();
    if (insErr || !created?.id) {
      console.warn("[linkGuardianToStudentRow] guardian insert failed:", insErr?.message ?? insErr);
      return { guardianId: null };
    }
    guardianId = created.id;
  }

  // 3. Write the link.
  await svc.from("student_details").update({ guardian_id: guardianId }).eq("user_id", studentUserId);
  await addAudit({
    action: "GUARDIAN_AUTO_LINKED",
    userId: "system",
    userName: "Bulk Import",
    role: "sysadmin",
    details: `Auto-linked guardian ${guardianId} to student ${studentUserId} via ${email ? "email" : "mobile"}`,
  });
  return { guardianId };
}

/**
 * Bulk parent listing used by the Parents page — pairs each parent with
 * their linked children so the UI can render the table in one round trip.
 */
export async function getParentsWithChildren(
  role: string = "guardian",
): Promise<Array<ParentListing & { linkedStudents: Array<{ id: string; roll: string; name: string; status: string }> }>> {
  const parents = await listParents({ role });
  return parents.map((p) => ({ ...p, linkedStudents: p.children }));
}

/* ------------------------------------------------------------------ *
 *  STUDENT FLAGS
 * ------------------------------------------------------------------ */

export type FlagStatus = 'OVERDUE' | 'UNAUTHORIZED_EXIT' | 'NO_GATE_PASS' | 'SUSPENDED' | 'CURFEW_VIOLATION' | 'MANUAL_LOCKDOWN';

/**
 * Set or clear an admin advisory flag on a user.
 * Does NOT affect users.status — purely a gate-alert signal.
 */
export async function setUserFlag(userId: string, flag: FlagStatus | null, actorId: string): Promise<boolean> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  const { data: user } = await service.from('users').select('name').eq('id', userId).single();
  const { error } = await service.from('users').update({ flag_status: flag ?? null }).eq('id', userId);
  if (error) { console.error('setUserFlag error:', error); return false; }
  await addAudit({
    action: flag ? 'USER_FLAG_SET' : 'USER_FLAG_CLEARED',
    userId: actorId,
    userName: 'Admin',
    role: 'admin',
    details: `Flag ${flag ?? 'cleared'} for user ${user?.name ?? userId}`,
  });
  return true;
}

/* ------------------------------------------------------------------ *
 *  LOCKDOWN BROADCASTS
 * ------------------------------------------------------------------ */

export interface Lockdown {
  id: string;
  scopes: string[];
  message: string | null;
  issuedBy: string | null;
  issuedAt: string;
  liftedAt: string | null;
  /**
   * P0: when true, the lockdown permits OUT (egress) movement while blocking
   * IN (ingress). This is the evacuation case: everyone leaves, no one enters.
   * When false (default), the lockdown blocks both directions.
   */
  evacuation: boolean;
}

function mLockdown(r: any): Lockdown {
  // CEJ-96 fix: lockdown_broadcasts is a generic stub table
  // (id, data JSONB, created_at, updated_at) — every payload column lives
  // inside `data`, not as a real column. Read the JSONB payload instead of
  // non-existent columns (scopes/message/issued_by/issued_at/lifted_at).
  const d = r.data ?? {};
  return {
    id: r.id,
    scopes: d.scopes ?? [],
    message: d.message ?? null,
    issuedBy: d.issued_by ?? null,
    issuedAt: d.issued_at ?? r.created_at,
    liftedAt: d.lifted_at ?? null,
    evacuation: d.evacuation === true, // default false (block both directions)
  };
}

/** Returns the currently active lockdown, or null if none. */
export async function getActiveLockdown(): Promise<Lockdown | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: filter/order on real columns (created_at) and pick the most
  // recent non-lifted row from the data JSONB payload.
  const { data, error } = await service
    .from('lockdown_broadcasts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) { console.error('getActiveLockdown error:', error); return null; }
  const active = (data || []).find((r: any) => !r.data?.lifted_at);
  return active ? mLockdown(active) : null;
}

/** Broadcasts a new lockdown. */
export async function createLockdown(scopes: string[], message: string | null, issuedBy: string, evacuation: boolean = false): Promise<Lockdown | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: write the lockdown payload into the `data` JSONB column that
  // actually exists on lockdown_broadcasts.
  const issuedAt = new Date().toISOString();
  const { data, error } = await service
    .from('lockdown_broadcasts')
    .insert({
      data: {
        scopes,
        message: message ?? null,
        issued_by: issuedBy,
        issued_at: issuedAt,
        lifted_at: null,
        lifted_by: null,
        evacuation,
      },
    })
    .select()
    .single();
  if (error || !data) { console.error('createLockdown error:', error); return null; }
  await addAudit({
    action: 'LOCKDOWN_BROADCAST',
    userId: issuedBy,
    userName: 'Admin',
    role: 'admin',
    details: `Lockdown issued for scopes: ${scopes.join(', ')}${evacuation ? ' (evacuation: OUT allowed, IN blocked)' : ''}`,
  });
  return mLockdown(data);
}

/** Lifts (ends) an active lockdown. */
export async function liftLockdown(lockdownId: string, liftedBy: string): Promise<boolean> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: merge lifted_at/lifted_by into the existing data JSONB
  // payload (there are no lifted_* columns on the stub table).
  const { data: row, error: fetchErr } = await service
    .from('lockdown_broadcasts')
    .select('*')
    .eq('id', lockdownId)
    .maybeSingle();
  if (fetchErr || !row) { console.error('liftLockdown fetch error:', fetchErr); return false; }
  if (row.data?.lifted_at) { return true; } // already lifted
  const { error } = await service
    .from('lockdown_broadcasts')
    .update({
      data: { ...(row.data || {}), lifted_at: new Date().toISOString(), lifted_by: liftedBy },
      updated_at: new Date().toISOString(),
    })
    .eq('id', lockdownId);
  if (error) { console.error('liftLockdown error:', error); return false; }
  await addAudit({
    action: 'LOCKDOWN_LIFTED',
    userId: liftedBy,
    userName: 'Admin',
    role: 'admin',
    details: `Lockdown ${lockdownId} lifted`,
  });
  return true;
}

/**
 * P0: movement check against the active lockdown.
 *
 * Returns:
 *   - "ALLOW"   → no active lockdown, or evacuation mode allows this direction
 *   - "DENY"    → lockdown blocks this direction
 *
 * Evacuation mode (lockdown.evacuation === true):
 *   - OUT (egress) → ALLOW
 *   - IN  (ingress) → DENY
 *
 * Normal lockdown (lockdown.evacuation === false):
 *   - both IN and OUT → DENY
 */
export async function checkLockdownForMovement(direction: "IN" | "OUT"): Promise<"ALLOW" | "DENY"> {
  const lockdown = await getActiveLockdown();
  if (!lockdown) return "ALLOW";
  if (lockdown.evacuation) {
    // Evacuation: egress allowed, ingress blocked.
    return direction === "OUT" ? "ALLOW" : "DENY";
  }
  // Normal lockdown: both directions blocked.
  return "DENY";
}

export const provisionProfile = createUser;

export async function ensureGuardianLink(opts: {
  studentUserId: string;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
  actorId?: string;
}): Promise<string | null> {
  const { studentUserId, guardianEmail, guardianPhone, actorId } = opts;
  const svc = getSupabaseServiceClient();

  const email = (guardianEmail ?? "").trim().toLowerCase();
  const phone = (guardianPhone ?? "").trim();
  if (!email && !phone) return null;

  try {
    // 1. Look up an existing guardian/parent by email, then by phone.
    let guardianId: string | null = null;

    if (email) {
      const { data } = await svc
        .from("users")
        .select("id, role")
        .eq("email", email)
        .in("role", ["guardian", "parent"])
        .maybeSingle();
      if (data?.id) guardianId = data.id;
    }

    if (!guardianId && phone) {
      const { data } = await svc
        .from("users")
        .select("id, role")
        .eq("phone", phone)
        .in("role", ["guardian", "parent"])
        .maybeSingle();
      if (data?.id) guardianId = data.id;
    }

    if (!guardianId) {
      // No existing guardian — create one.
      const name =
        (email ? email.split("@")[0].replace(/[._-]+/g, " ").trim() : "") ||
        (phone ? `guardian-${phone.slice(-6)}` : "") ||
        `guardian-${studentUserId.slice(0, 8)}`;

      const { data: newUser, error: insErr } = await svc
        .from("users")
        .insert({
          id: randomUUID(),
          name,
          email: email || null,
          phone: phone || null,
          role: "guardian",
          status: "ACTIVE",
        })
        .select("id")
        .single();

      if (insErr || !newUser?.id) {
        console.warn("[ensureGuardianLink] guardian insert failed:", insErr?.message);
        return null;
      }
      guardianId = newUser.id;
    }

    await linkParentToStudent(studentUserId, guardianId, actorId);
    return guardianId;
  } catch (e) {
    console.warn("[ensureGuardianLink] link failed:", errMsg(e) ?? e);
    return null;
  }
}

/**
 * Bulk parent listing used by the Parents page — pairs each parent with
 * their linked children so the UI can render the table in one round trip.
 */
export async function getParentsWithChildren(
  role: string = "guardian",
): Promise<Array<ParentListing & { linkedStudents: Array<{ id: string; roll: string; name: string; status: string }> }>> {
  const parents = await listParents({ role });
  return parents.map((p) => ({ ...p, linkedStudents: p.children }));
}

/* ------------------------------------------------------------------ *
 *  STUDENT FLAGS
 * ------------------------------------------------------------------ */

export type FlagStatus = 'OVERDUE' | 'UNAUTHORIZED_EXIT' | 'NO_GATE_PASS' | 'SUSPENDED' | 'CURFEW_VIOLATION' | 'MANUAL_LOCKDOWN';

/**
 * Set or clear an admin advisory flag on a user.
 * Does NOT affect users.status — purely a gate-alert signal.
 */
export async function setUserFlag(userId: string, flag: FlagStatus | null, actorId: string): Promise<boolean> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  const { data: user } = await service.from('users').select('name').eq('id', userId).single();
  const { error } = await service.from('users').update({ flag_status: flag ?? null }).eq('id', userId);
  if (error) { console.error('setUserFlag error:', error); return false; }
  await addAudit({
    action: flag ? 'USER_FLAG_SET' : 'USER_FLAG_CLEARED',
    userId: actorId,
    userName: 'Admin',
    role: 'admin',
    details: `Flag ${flag ?? 'cleared'} for user ${user?.name ?? userId}`,
  });
  return true;
}

/* ------------------------------------------------------------------ *
 *  LOCKDOWN BROADCASTS
 * ------------------------------------------------------------------ */

export interface Lockdown {
  id: string;
  scopes: string[];
  message: string | null;
  issuedBy: string | null;
  issuedAt: string;
  liftedAt: string | null;
  /**
   * P0: when true, the lockdown permits OUT (egress) movement while blocking
   * IN (ingress). This is the evacuation case: everyone leaves, no one enters.
   * When false (default), the lockdown blocks both directions.
   */
  evacuation: boolean;
}

function mLockdown(r: any): Lockdown {
  // CEJ-96 fix: lockdown_broadcasts is a generic stub table
  // (id, data JSONB, created_at, updated_at) — every payload column lives
  // inside `data`, not as a real column. Read the JSONB payload instead of
  // non-existent columns (scopes/message/issued_by/issued_at/lifted_at).
  const d = r.data ?? {};
  return {
    id: r.id,
    scopes: d.scopes ?? [],
    message: d.message ?? null,
    issuedBy: d.issued_by ?? null,
    issuedAt: d.issued_at ?? r.created_at,
    liftedAt: d.lifted_at ?? null,
    evacuation: d.evacuation === true, // default false (block both directions)
  };
}

/** Returns the currently active lockdown, or null if none. */
export async function getActiveLockdown(): Promise<Lockdown | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: filter/order on real columns (created_at) and pick the most
  // recent non-lifted row from the data JSONB payload.
  const { data, error } = await service
    .from('lockdown_broadcasts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(25);
  if (error) { console.error('getActiveLockdown error:', error); return null; }
  const active = (data || []).find((r: any) => !r.data?.lifted_at);
  return active ? mLockdown(active) : null;
}

/** Broadcasts a new lockdown. */
export async function createLockdown(scopes: string[], message: string | null, issuedBy: string, evacuation: boolean = false): Promise<Lockdown | null> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: write the lockdown payload into the `data` JSONB column that
  // actually exists on lockdown_broadcasts.
  const issuedAt = new Date().toISOString();
  const { data, error } = await service
    .from('lockdown_broadcasts')
    .insert({
      data: {
        scopes,
        message: message ?? null,
        issued_by: issuedBy,
        issued_at: issuedAt,
        lifted_at: null,
        lifted_by: null,
        evacuation,
      },
    })
    .select()
    .single();
  if (error || !data) { console.error('createLockdown error:', error); return null; }
  await addAudit({
    action: 'LOCKDOWN_BROADCAST',
    userId: issuedBy,
    userName: 'Admin',
    role: 'admin',
    details: `Lockdown issued for scopes: ${scopes.join(', ')}${evacuation ? ' (evacuation: OUT allowed, IN blocked)' : ''}`,
  });
  return mLockdown(data);
}

/** Lifts (ends) an active lockdown. */
export async function liftLockdown(lockdownId: string, liftedBy: string): Promise<boolean> {
  const { getSupabaseServiceClient } = await import('./dbClient');
  const service = getSupabaseServiceClient();
  // CEJ-96 fix: merge lifted_at/lifted_by into the existing data JSONB
  // payload (there are no lifted_* columns on the stub table).
  const { data: row, error: fetchErr } = await service
    .from('lockdown_broadcasts')
    .select('*')
    .eq('id', lockdownId)
    .maybeSingle();
  if (fetchErr || !row) { console.error('liftLockdown fetch error:', fetchErr); return false; }
  if (row.data?.lifted_at) { return true; } // already lifted
  const { error } = await service
    .from('lockdown_broadcasts')
    .update({
      data: { ...(row.data || {}), lifted_at: new Date().toISOString(), lifted_by: liftedBy },
      updated_at: new Date().toISOString(),
    })
    .eq('id', lockdownId);
  if (error) { console.error('liftLockdown error:', error); return false; }
  await addAudit({
    action: 'LOCKDOWN_LIFTED',
    userId: liftedBy,
    userName: 'Admin',
    role: 'admin',
    details: `Lockdown ${lockdownId} lifted`,
  });
  return true;
}

/**
 * P0: movement check against the active lockdown.
 *
 * Returns:
 *   - "ALLOW"   → no active lockdown, or evacuation mode allows this direction
 *   - "DENY"    → lockdown blocks this direction
 *
 * Evacuation mode (lockdown.evacuation === true):
 *   - OUT (egress) → ALLOW
 *   - IN  (ingress) → DENY
 *
 * Normal lockdown (lockdown.evacuation === false):
 *   - both IN and OUT → DENY
 */
export async function checkLockdownForMovement(direction: "IN" | "OUT"): Promise<"ALLOW" | "DENY"> {
  const lockdown = await getActiveLockdown();
  if (!lockdown) return "ALLOW";
  if (lockdown.evacuation) {
    // Evacuation: egress allowed, ingress blocked.
    return direction === "OUT" ? "ALLOW" : "DENY";
  }
  // Normal lockdown: both directions blocked.
  return "DENY";
}

export const provisionProfile = createUser;
