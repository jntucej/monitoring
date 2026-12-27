// src/lib/faculty/mission.ts
// Faculty Mission Lifecycle.
// Persistent mission tracking with explicit state transitions:
//   REQUESTED → PREPARING → VALIDATING → NEEDS_CORRECTION / AWAITING_CONFIRMATION
//   → CONFIRMED / REJECTED → EXECUTING → VERIFYING → COMPLETED / FAILED
//
// Every meaningful faculty operation is represented by a mission. The mission
// is the single source of truth for preparation, authorization, execution,
// and verification. AI prepares; faculty confirms; CEJOS executes and verifies.

import { query, withTransaction } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { computeChangeSetHash } from "./changeset";
import type { AuthContext } from "@/lib/authContext";
import type {
  StaffMission,
  StaffMissionStatus,
  StaffOperationType,
  StaffAssignmentContext,
  ConfirmationPayload,
  AgentToolCallRecord,
} from "./types";

/** Raw snake_case row shape returned by the staff_missions SELECT/RETURNING
 * columns. Distinct from the camelCase StaffMission domain type. */
interface MissionRow {
  id: string;
  staff_id: string;
  operation_type: string;
  original_request: string;
  status: string;
  assignment_context: unknown;
  extracted_data: unknown;
  validation_results: unknown;
  proposed_changes: unknown;
  change_set_id: string | null;
  confirmation_identity: string | null;
  confirmation_at: string | null;
  execution_tx_ref: string | null;
  verification_status: string;
  notification_status: string;
  failure_info: unknown;
  source_evidence_ids: string[];
  created_at: string;
  updated_at: string;
}

export type MissionTransition =
  | { from: 'REQUESTED'; to: 'PREPARING' }
  | { from: 'PREPARING'; to: 'VALIDATING' }
  | { from: 'VALIDATING'; to: 'NEEDS_CORRECTION' }
  | { from: 'VALIDATING'; to: 'AWAITING_CONFIRMATION' }
  | { from: 'NEEDS_CORRECTION'; to: 'PREPARING' }
  | { from: 'NEEDS_CORRECTION'; to: 'VALIDATING' }
  | { from: 'AWAITING_CONFIRMATION'; to: 'CONFIRMED' }
  | { from: 'AWAITING_CONFIRMATION'; to: 'REJECTED' }
  | { from: 'CONFIRMED'; to: 'EXECUTING' }
  | { from: 'EXECUTING'; to: 'VERIFYING' }
  | { from: 'VERIFYING'; to: 'COMPLETED' }
  | { from: 'VERIFYING'; to: 'FAILED' }
  | { from: 'REQUESTED'; to: 'SAVED_FOR_LATER' }
  | { from: 'SAVED_FOR_LATER'; to: 'REQUESTED' };

// Valid transitions per current status.
const VALID_TRANSITIONS: Record<StaffMissionStatus, StaffMissionStatus[]> = {
  REQUESTED: ['PREPARING', 'SAVED_FOR_LATER'],
  PREPARING: ['VALIDATING'],
  VALIDATING: ['NEEDS_CORRECTION', 'AWAITING_CONFIRMATION'],
  NEEDS_CORRECTION: ['PREPARING', 'VALIDATING'],
  AWAITING_CONFIRMATION: ['CONFIRMED', 'REJECTED'],
  CONFIRMED: ['EXECUTING'],
  REJECTED: [],
  EXECUTING: ['VERIFYING'],
  VERIFYING: ['COMPLETED', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  SAVED_FOR_LATER: ['REQUESTED'],
};

export function isValidTransition(
  from: StaffMissionStatus,
  to: StaffMissionStatus,
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Create a new faculty mission in REQUESTED state. */
export async function createStaffMission({
  auth,
  operationType,
  originalRequest,
  assignmentContext,
}: {
  auth: AuthContext;
  operationType: StaffOperationType;
  originalRequest: string;
  assignmentContext: StaffAssignmentContext;
}): Promise<StaffMission> {
  const { rows } = await query<MissionRow>(
    `INSERT INTO public.staff_missions
       (staff_id, operation_type, original_request, status, assignment_context,
        extracted_data, validation_results, proposed_changes, change_set_id,
        confirmation_identity, confirmation_at, execution_tx_ref, verification_status,
        notification_status, failure_info, source_evidence_ids)
     VALUES ($1::uuid, $2, $3, 'REQUESTED', $4::jsonb, '{}'::jsonb, '{}'::jsonb,
             '{}'::jsonb, NULL::uuid, NULL::uuid, NULL, NULL, 'pending', 'pending',
             '{}'::jsonb, '{}'::uuid[])
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [
      auth.userId,
      operationType,
      originalRequest,
      JSON.stringify(assignmentContext),
    ],
  );

  const m = rows[0];
  await addAudit({
    action: 'faculty_mission_created',
    userId: auth.userId,
    role: auth.role,
    details: {
      missionId: m.id,
      operationType: m.operation_type,
      originalRequest: m.original_request,
    },
    requestId: m.id,
  });

  return mapMissionRow(m);
}

/** Transition a mission to a new status. Enforces valid state machine. */
export async function transitionMissionStatus({
  missionId,
  from,
  to,
  auth,
  reason,
}: {
  missionId: string;
  from: StaffMissionStatus;
  to: StaffMissionStatus;
  auth: AuthContext;
  reason?: string;
}): Promise<StaffMission> {
  if (!isValidTransition(from, to)) {
    throw new Error(
      `INVALID_MISSION_TRANSITION: ${from} → ${to} is not allowed`,
    );
  }

  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET status = $1, updated_at = NOW()
     WHERE id = $2::uuid AND status = $3
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [to, missionId, from],
  );

  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_FOUND_OR_WRONG_STATUS: ${missionId} is not in ${from}`);
  }

  const m = rows[0];
  await addAudit({
    action: 'faculty_mission_transitioned',
    userId: auth.userId,
    role: auth.role,
    details: {
      missionId: m.id,
      from,
      to,
      reason,
    },
    requestId: missionId,
  });

  return mapMissionRow(m);
}

/** Update mission data (extracted, validation, proposed changes). */
export async function updateMissionData({
  missionId,
  extractedData,
  validationResults,
  proposedChanges,
  auth,
}: {
  missionId: string;
  extractedData?: Record<string, unknown>;
  validationResults?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
  auth: AuthContext;
}): Promise<StaffMission> {
  const sets: string[] = [];
  const params: unknown[] = [];
  let paramIdx = 1;

  if (extractedData !== undefined) {
    sets.push(`extracted_data = $${paramIdx++}::jsonb`);
    params.push(JSON.stringify(extractedData));
  }
  if (validationResults !== undefined) {
    sets.push(`validation_results = $${paramIdx++}::jsonb`);
    params.push(JSON.stringify(validationResults));
  }
  if (proposedChanges !== undefined) {
    sets.push(`proposed_changes = $${paramIdx++}::jsonb`);
    params.push(JSON.stringify(proposedChanges));
  }
  sets.push(`updated_at = NOW()`);

  params.push(missionId);

  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET ${sets.join(', ')}
     WHERE id = $${paramIdx}::uuid
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    params,
  );

  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_FOUND: ${missionId}`);
  }

  await addAudit({
    action: 'faculty_mission_data_updated',
    userId: auth.userId,
    role: auth.role,
    details: { missionId, updatedFields: sets.filter(s => !s.startsWith('updated_at')) },
    requestId: missionId,
  });

  return mapMissionRow(rows[0]);
}

/** Finalize a prepared mission by atomically creating its immutable
 * change-set, advancing REQUESTED → PREPARING → VALIDATING, and linking the
 * change-set. Returns the stored change-set so callers can bind confirmation
 * to its exact version and hash. */
export async function finalizePreparedMission({
  missionId,
  changes,
  auth,
}: {
  missionId: string;
  changes: Record<string, unknown>;
  auth: AuthContext;
}): Promise<{ changeSetId: string; version: number; changeHash: string }> {
  const changeHash = computeChangeSetHash(changes);

  return withTransaction(async (client) => {
    const missionRes = await client.query<{ id: string; status: string }>(
      `SELECT id::text, status
         FROM public.staff_missions
        WHERE id = $1::uuid AND staff_id = $2::uuid
        FOR UPDATE`,
      [missionId, auth.userId],
    );
    const mission = missionRes.rows[0];
    if (!mission) throw new Error("MISSION_NOT_FOUND");

    let currentStatus = mission.status;
    const advance = async (to: "PREPARING" | "VALIDATING") => {
      await client.query(
        `UPDATE public.staff_missions
            SET status = $2, updated_at = NOW()
          WHERE id = $1::uuid AND status = $3`,
        [missionId, to, currentStatus],
      );
      currentStatus = to;
    };

    if (currentStatus === "REQUESTED") await advance("PREPARING");
    if (currentStatus === "PREPARING") await advance("VALIDATING");
    if (currentStatus !== "VALIDATING") {
      throw new Error(`MISSION_NOT_PREPARABLE: cannot finalize from ${currentStatus}`);
    }

    const versionRes = await client.query<{ max_version: number }>(
      `SELECT COALESCE(MAX(version), 0)::int AS max_version
         FROM public.staff_change_sets
        WHERE mission_id = $1::uuid`,
      [missionId],
    );
    const version = (versionRes.rows[0]?.max_version ?? 0) + 1;

    const changeSetRes = await client.query<{ id: string }>(
      `INSERT INTO public.staff_change_sets
         (mission_id, version, change_hash, changes, prior_version_id, confirmed)
       VALUES ($1::uuid, $2, $3, $4::jsonb, NULL, FALSE)
       ON CONFLICT (mission_id, version) DO NOTHING
       RETURNING id::text`,
      [missionId, version, changeHash, JSON.stringify(changes)],
    );
    const changeSetId = changeSetRes.rows[0]?.id;
    if (!changeSetId) {
      throw new Error(`CHANGE_SET_VERSION_CONFLICT: mission ${missionId} version ${version}`);
    }

    await client.query(
      `UPDATE public.staff_missions
          SET change_set_id = $2::uuid,
              extracted_data = $3::jsonb,
              proposed_changes = $3::jsonb,
              status = 'AWAITING_CONFIRMATION',
              updated_at = NOW()
        WHERE id = $1::uuid AND status = 'VALIDATING'`,
      [missionId, changeSetId, JSON.stringify(changes)],
    );

    await addAudit({
      action: "faculty_mission_finalized",
      userId: auth.userId,
      role: auth.role,
      details: { missionId, changeSetId, version, changeHash },
      requestId: missionId,
    });

    return { changeSetId, version, changeHash };
  }, { currentUserId: auth.userId, currentRole: auth.role });
}

/** Link a change-set to a mission and move to AWAITING_CONFIRMATION. */
export async function linkChangeSetToMission({
  missionId,
  changeSetId,
  auth,
}: {
  missionId: string;
  changeSetId: string;
  auth: AuthContext;
}): Promise<StaffMission> {
  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET change_set_id = $2::uuid,
           status = 'AWAITING_CONFIRMATION',
           updated_at = NOW()
     WHERE id = $1::uuid AND status = 'VALIDATING'
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [missionId, changeSetId],
  );

  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_VALIDATING: ${missionId} is not in VALIDATING`);
  }

  await addAudit({
    action: 'faculty_mission_changeset_linked',
    userId: auth.userId,
    role: auth.role,
    details: { missionId, changeSetId },
    requestId: missionId,
  });

  return mapMissionRow(rows[0]);
}

/** Record faculty confirmation on a mission. */
export async function confirmMission({
  missionId,
  changeSetId,
  staffId,
  staffName,
  ipAddress,
  userAgent,
}: {
  missionId: string;
  changeSetId: string;
  staffId: string;
  staffName: string | null;
  ipAddress?: string;
  userAgent?: string;
}): Promise<StaffMission> {
  const confirmationAt = new Date().toISOString();

  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET confirmation_identity = $2::uuid,
           confirmation_at = $3,
           status = 'CONFIRMED',
           updated_at = NOW()
     WHERE id = $1::uuid AND status = 'AWAITING_CONFIRMATION'
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [missionId, staffId, confirmationAt],
  );

  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_AWAITING_CONFIRMATION: ${missionId}`);
  }

  await addAudit({
    action: 'faculty_mission_confirmed',
    userId: staffId,
    role: 'staff',
    details: {
      missionId,
      changeSetId,
      confirmedAt: rows[0].confirmation_at ?? confirmationAt,
      ipAddress,
      userAgent,
    },
    requestId: missionId,
  });

  return mapMissionRow(rows[0]);
}

/** Mark mission as executing with a transaction reference. */
export async function startExecution({
  missionId,
  txRef,
  auth,
}: {
  missionId: string;
  txRef: string;
  auth: AuthContext;
}): Promise<StaffMission> {
  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET status = 'EXECUTING',
           execution_tx_ref = $2,
           updated_at = NOW()
     WHERE id = $1::uuid AND status = 'CONFIRMED'
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [missionId, txRef],
  );

  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_CONFIRMED: ${missionId}`);
  }

  return mapMissionRow(rows[0]);
}

/** Mark mission as verified or failed after execution. */
export async function completeExecution({
  missionId,
  verified,
  failureInfo,
  auth,
}: {
  missionId: string;
  verified: boolean;
  failureInfo?: Record<string, unknown>;
  auth: AuthContext;
}): Promise<StaffMission> {
  const to = verified ? 'COMPLETED' : 'FAILED';
  const verificationStatus = verified ? 'verified' : 'failed';

  const { rows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET status = 'VERIFYING',
           updated_at = NOW()
     WHERE id = $1::uuid AND status = 'EXECUTING'`,
    [missionId],
  );
  if (rows.length === 0) {
    throw new Error(`MISSION_NOT_EXECUTING: ${missionId}`);
  }

  const { rows: verifiedRows } = await query<MissionRow>(
    `UPDATE public.staff_missions
       SET status = $1,
           verification_status = $2,
           failure_info = COALESCE($3::jsonb, '{}'::jsonb),
           updated_at = NOW()
     WHERE id = $4::uuid AND status = 'VERIFYING'
     RETURNING id, staff_id, operation_type, original_request, status,
               assignment_context, extracted_data, validation_results,
               proposed_changes, change_set_id::text, confirmation_identity::text,
               confirmation_at, execution_tx_ref, verification_status,
               notification_status, failure_info, source_evidence_ids::text[],
               created_at, updated_at`,
    [to, verificationStatus, failureInfo ? JSON.stringify(failureInfo) : null, missionId],
  );

  if (verifiedRows.length === 0) {
    throw new Error(`MISSION_NOT_VERIFYING: ${missionId}`);
  }

  return mapMissionRow(verifiedRows[0]);
}

/** List missions for a faculty member, optionally filtered by status. */
export async function listStaffMissions({
  auth,
  status,
  limit = 50,
  offset = 0,
}: {
  auth: AuthContext;
  status?: StaffMissionStatus;
  limit?: number;
  offset?: number;
}): Promise<StaffMission[]> {
  let sql = `
    SELECT id, staff_id, operation_type, original_request, status,
           assignment_context, extracted_data, validation_results,
           proposed_changes, change_set_id::text, confirmation_identity::text,
           confirmation_at, execution_tx_ref, verification_status,
           notification_status, failure_info, source_evidence_ids::text[],
           created_at, updated_at
      FROM public.staff_missions
     WHERE staff_id = $1::uuid
  `;
  const params: unknown[] = [auth.userId];

  if (status) {
    params.push(status);
    sql += ` AND status = $${params.length}`;
  }

  sql += ` ORDER BY updated_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
  params.push(limit, offset);

  const { rows } = await query<MissionRow>(sql, params);
  return rows.map(mapMissionRow);
}

/** Get a single mission by ID (faculty-scoped). */
export async function getStaffMission({
  missionId,
  auth,
}: {
  missionId: string;
  auth: AuthContext;
}): Promise<StaffMission | null> {
  const { rows } = await query<MissionRow>(
    `SELECT id, staff_id, operation_type, original_request, status,
            assignment_context, extracted_data, validation_results,
            proposed_changes, change_set_id::text, confirmation_identity::text,
            confirmation_at, execution_tx_ref, verification_status,
            notification_status, failure_info, source_evidence_ids::text[],
            created_at, updated_at
       FROM public.staff_missions
      WHERE id = $1::uuid AND staff_id = $2::uuid`,
    [missionId, auth.userId],
  );
  if (rows.length === 0) return null;
  return mapMissionRow(rows[0]);
}

/** Record an AI tool call for audit. */
export async function recordAiToolCall({
  missionId,
  toolName,
  inputArgs,
  result,
  status,
  latencyMs,
}: {
  missionId?: string | null;
  toolName: string;
  inputArgs?: Record<string, unknown>;
  result?: unknown;
  status?: string;
  latencyMs?: number | null;
}): Promise<void> {
  await query(
    `INSERT INTO public.staff_ai_tool_calls
       (mission_id, tool_name, input_args, result, status, latency_ms)
     VALUES ($1::uuid, $2, $3::jsonb, $4::jsonb, $5, $6)`,
    [
      missionId ?? null,
      toolName,
      JSON.stringify(inputArgs),
      result ? JSON.stringify(result) : null,
      status,
      latencyMs ?? null,
    ],
  ).catch(() => {}); // tool call audit must never block the operation
}

/** Mark a mission as completed or failed with execution results. */
export async function markMissionCompleted({
  missionId,
  status,
  metadata,
  auth,
}: {
  missionId: string;
  status: "COMPLETED" | "FAILED";
  metadata?: Record<string, unknown>;
  auth?: AuthContext;
}): Promise<void> {
  await query(
    `UPDATE public.staff_missions
       SET status = $2::text,
           verification_status = $3::text,
           updated_at = NOW(),
           proposed_changes = COALESCE(proposed_changes, '{}'::jsonb) || $4::jsonb
     WHERE id = $1::uuid`,
    [missionId, status, status === "COMPLETED" ? "VERIFIED" : "FAILED", JSON.stringify(metadata ?? {})],
  ).catch(() => {});

  await addAudit({
    action: "faculty_mission_completed",
    userId: auth?.userId ?? "system",
    role: auth?.role,
    details: { missionId, status, metadata },
    requestId: missionId,
  }).catch(() => {});
}

function mapMissionRow(
  row: MissionRow,
): StaffMission {
  return {
    id: row.id,
    staffId: row.staff_id,
    operationType: row.operation_type as StaffOperationType,
    originalRequest: row.original_request,
    status: row.status as StaffMissionStatus,
    assignmentContext: row.assignment_context as StaffAssignmentContext,
    extractedData: row.extracted_data as Record<string, unknown>,
    validationResults: row.validation_results as Record<string, unknown>,
    proposedChanges: row.proposed_changes as Record<string, unknown>,
    changeSetId: row.change_set_id ?? null,
    confirmationIdentity: row.confirmation_identity ?? null,
    confirmationAt: row.confirmation_at ?? null,
    executionTxRef: row.execution_tx_ref ?? null,
    verificationStatus: row.verification_status as 'pending' | 'verified' | 'failed',
    notificationStatus: row.notification_status,
    failureInfo: row.failure_info as Record<string, unknown>,
    sourceEvidenceIds: row.source_evidence_ids,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
