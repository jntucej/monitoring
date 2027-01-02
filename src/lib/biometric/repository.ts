/**
 * PostgreSQL repository for the biometric module.
 *
 * All queries are parameterized and use explicit column lists. No raw
 * biometric material is selected or returned; credential ciphertext and the
 * scrypt verifier are only read by the device-authentication path.
 */

import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/postgres";
import {
  encryptDeviceSecret,
  generateDeviceSecret,
  generateSalt,
  hashDeviceSecret,
  hashOpaqueReference,
} from "./crypto";
import type {
  BiometricControllerCommand,
  BiometricCredentialType,
  BiometricDevice,
  BiometricDeviceAuthRow,
  BiometricDeviceHealth,
  BiometricDeviceStatus,
  BiometricEnrollment,
  BiometricEvent,
  BiometricGate,
  BiometricStreamEvent,
} from "./contracts/types";
import type {
  CreateDeviceInput,
  CreateEnrollmentInput,
  CreateGateInput,
  HeartbeatInput,
  IngestEventInput,
  UpdateDeviceInput,
  UpdateGateInput,
} from "./contracts/schemas";
type Row = Record<string, any>;

export function mapGate(row: Row): BiometricGate {
  return {
    id: row.id,
    gate_code: row.gate_code,
    name: row.name,
    canonical_gate_id: row.canonical_gate_id ?? null,
    controller_type: row.controller_type,
    required_confidence: Number(row.required_confidence),
    allow_directions: row.allow_directions ?? [],
    review_required: Boolean(row.review_required),
    is_active: Boolean(row.is_active),
    policy: row.policy ?? {},
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}

export function mapDevice(row: Row): BiometricDevice {
  const metadata = (row.metadata ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    device_code: row.device_code,
    name: row.name,
    vendor: row.vendor ?? null,
    model: row.model ?? null,
    serial_number: row.serial_number ?? null,
    firmware_version: row.firmware_version ?? null,
    gate_id: row.gate_id ?? null,
    ...(row.gate_code !== undefined ? { gate_code: row.gate_code } : {}),
    ...(row.gate_name !== undefined ? { gate_name: row.gate_name } : {}),
    status: row.status,
    protocol:
      row.protocol ??
      (metadata.protocol !== undefined
        ? (metadata.protocol as BiometricDevice["protocol"])
        : null),
    adapter_id: metadata.adapter_id !== undefined ? (metadata.adapter_id as string | null) : null,
    modalities:
      metadata.modalities !== undefined
        ? (metadata.modalities as BiometricDevice["modalities"])
        : null,
    capabilities:
      metadata.capabilities !== undefined ? (metadata.capabilities as string[] | null) : null,
    endpoint_ref:
      metadata.endpoint_ref !== undefined ? (metadata.endpoint_ref as string | null) : null,
    simulated: metadata.simulated === true,
    last_seen_at: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : null,
    created_at: new Date(row.created_at).toISOString(),
    updated_at: new Date(row.updated_at).toISOString(),
  };
}

function mapEnrollment(row: Row): BiometricEnrollment {
  return {
    id: row.id,
    user_id: row.user_id,
    user_name: row.user_name ?? null,
    user_unique_id: row.user_unique_id ?? null,
    gate_id: row.gate_id ?? null,
    gate_code: row.gate_code ?? null,
    credential_type: row.credential_type,
    credential_fingerprint: row.credential_reference_hash,
    status: row.status,
    enrolled_by: row.enrolled_by ?? null,
    enrolled_at: new Date(row.enrolled_at).toISOString(),
    expires_at: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    revoked_at: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    revoke_reason: row.revoke_reason ?? null,
  };
}

function mapEvent(row: Row): BiometricEvent {
  return {
    id: row.id,
    event_id: row.event_id,
    device_id: row.device_id,
    device_code: row.device_code ?? undefined,
    device_name: row.device_name ?? undefined,
    gate_id: row.gate_id,
    gate_code: row.gate_code ?? undefined,
    gate_name: row.gate_name ?? undefined,
    vendor_event_reference: row.vendor_event_reference,
    event_type: row.event_type,
    verification_result: row.verification_result ?? null,
    credential_type: row.credential_type ?? null,
    confidence: row.confidence === null || row.confidence === undefined ? null : Number(row.confidence),
    direction: row.direction ?? null,
    sequence_number: row.sequence_number === null || row.sequence_number === undefined
      ? null
      : Number(row.sequence_number),
    payload_hash: row.payload_hash,
    captured_at: new Date(row.captured_at).toISOString(),
    received_at: new Date(row.received_at).toISOString(),
    metadata: row.metadata ?? {},
  };
}

function mapHealth(row: Row): BiometricDeviceHealth {
  return {
    id: row.id,
    device_id: row.device_id,
    device_code: row.device_code ?? undefined,
    device_name: row.device_name ?? undefined,
    reported_at: new Date(row.reported_at).toISOString(),
    received_at: new Date(row.received_at).toISOString(),
    status: row.status,
    latency_ms: row.latency_ms ?? null,
    uptime_seconds: row.uptime_seconds === null || row.uptime_seconds === undefined
      ? null
      : Number(row.uptime_seconds),
    queue_depth: row.queue_depth ?? null,
    firmware_version: row.firmware_version ?? null,
    metrics: row.metrics ?? {},
    message: row.message ?? null,
  };
}

function mapCommand(row: Row): BiometricControllerCommand {
  return {
    id: row.id,
    decision_id: row.decision_id,
    gate_id: row.gate_id,
    device_id: row.device_id ?? null,
    command_type: row.command_type,
    status: row.status,
    idempotency_key: row.idempotency_key,
    attempt_count: Number(row.attempt_count),
    payload: row.payload ?? {},
    physical_proof: Boolean(row.physical_proof),
    requested_at: new Date(row.requested_at).toISOString(),
    sent_at: row.sent_at ? new Date(row.sent_at).toISOString() : null,
    acknowledged_at: row.acknowledged_at ? new Date(row.acknowledged_at).toISOString() : null,
    failed_at: row.failed_at ? new Date(row.failed_at).toISOString() : null,
    error_code: row.error_code ?? null,
    error_message: row.error_message ?? null,
  };
}

// ── Gates ───────────────────────────────────────────────────────────────────
export async function listGates(): Promise<BiometricGate[]> {
  try {
    const res = await query<Row>(
      `SELECT id, gate_code, name, canonical_gate_id, controller_type,
              required_confidence::float8 AS required_confidence, allow_directions,
              review_required, is_active, policy, created_at, updated_at
         FROM biometric.gates
        ORDER BY created_at DESC
        LIMIT 200`,
    );
    return res.rows.map(mapGate);
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function createGate(
  input: CreateGateInput,
  actorId: string,
): Promise<BiometricGate> {
  return withTransaction(async (client) => {
    const res = await client.query<Row>(
      `INSERT INTO biometric.gates
         (gate_code, name, canonical_gate_id, controller_type, required_confidence,
          allow_directions, review_required, is_active, policy, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
       RETURNING id, gate_code, name, canonical_gate_id, controller_type,
                 required_confidence::float8 AS required_confidence, allow_directions,
                 review_required, is_active, policy, created_at, updated_at`,
      [
        input.gate_code,
        input.name,
        input.canonical_gate_id ?? null,
        input.controller_type ?? "manual",
        input.required_confidence ?? 0.85,
        input.allow_directions ?? ["IN", "OUT"],
        input.review_required ?? false,
        input.is_active ?? true,
        JSON.stringify(input.policy ?? {}),
        actorId,
      ],
    );
    const gate = mapGate(res.rows[0]);
    await recordAudit(client, {
      actor_type: "USER",
      actor_id: actorId,
      action: "GATE_CREATED",
      entity_type: "GATE",
      entity_id: gate.id,
      details: { gate_code: gate.gate_code },
    });
    return gate;
  }, { currentUserId: actorId });
}

export async function updateGate(
  input: UpdateGateInput,
  actorId: string,
): Promise<BiometricGate> {
  return withTransaction(async (client) => {
    const current = await client.query<Row>(
      `SELECT id, gate_code, name, canonical_gate_id, controller_type,
              required_confidence::float8 AS required_confidence, allow_directions,
              review_required, is_active, policy
         FROM biometric.gates
        WHERE id = $1
        FOR UPDATE`,
      [input.gate_id],
    );
    if (current.rows.length === 0) {
      throw Object.assign(new Error("Gate not found"), { status: 404, code: "NOT_FOUND" });
    }
    const row = current.rows[0];
    const res = await client.query<Row>(
      `UPDATE biometric.gates
          SET name = $2,
              canonical_gate_id = $3,
              controller_type = $4,
              required_confidence = $5,
              allow_directions = $6,
              review_required = $7,
              is_active = $8,
              policy = $9::jsonb,
              updated_at = NOW()
        WHERE id = $1
        RETURNING id, gate_code, name, canonical_gate_id, controller_type,
                  required_confidence::float8 AS required_confidence, allow_directions,
                  review_required, is_active, policy, created_at, updated_at`,
      [
        input.gate_id,
        input.name ?? row.name,
        input.canonical_gate_id === undefined ? row.canonical_gate_id : input.canonical_gate_id,
        input.controller_type ?? row.controller_type,
        input.required_confidence ?? row.required_confidence,
        input.allow_directions ?? row.allow_directions,
        input.review_required === undefined ? row.review_required : input.review_required,
        input.is_active === undefined ? row.is_active : input.is_active,
        JSON.stringify(input.policy ?? row.policy ?? {}),
      ],
    );
    const gate = mapGate(res.rows[0]);
    await recordAudit(client, {
      actor_type: "USER",
      actor_id: actorId,
      action: "GATE_UPDATED",
      entity_type: "GATE",
      entity_id: gate.id,
      details: { gate_code: gate.gate_code, is_active: gate.is_active },
    });
    return gate;
  }, { currentUserId: actorId });
}

// ── Devices ─────────────────────────────────────────────────────────────────
const PUBLIC_DEVICE_COLUMNS = `
  d.id, d.device_code, d.name, d.vendor, d.model, d.serial_number,
  d.firmware_version, d.gate_id, d.status, d.last_seen_at, d.created_at, d.updated_at,
  d.metadata, g.gate_code, g.name AS gate_name
`;

export async function listDevices(filters: {
  status?: BiometricDeviceStatus;
  gate_id?: string;
} = {}): Promise<BiometricDevice[]> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.status) {
    params.push(filters.status);
    where.push(`d.status = $${params.length}`);
  }
  if (filters.gate_id) {
    params.push(filters.gate_id);
    where.push(`d.gate_id = $${params.length}`);
  }
  try {
    const res = await query<Row>(
      `SELECT ${PUBLIC_DEVICE_COLUMNS}
         FROM biometric.devices d
         LEFT JOIN biometric.gates g ON g.id = d.gate_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY d.created_at DESC
        LIMIT 200`,
      params,
    );
    return res.rows.map(mapDevice);
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function createDevice(
  input: CreateDeviceInput,
  actorId: string,
): Promise<{ device: BiometricDevice; device_secret: string }> {
  const deviceCode = input.device_code ?? `BIO-${randomUUID().slice(0, 8).toUpperCase()}`;
  const secret = generateDeviceSecret();
  const salt = generateSalt();
  const secretHash = hashDeviceSecret(secret, salt);
  const ciphertext = encryptDeviceSecret(secret);
  const ubdaMetadata: Record<string, unknown> = { ...(input.metadata ?? {}) };
  if (input.protocol !== undefined && input.protocol !== null) ubdaMetadata.protocol = input.protocol;
  if (input.adapter_id !== undefined && input.adapter_id !== null) ubdaMetadata.adapter_id = input.adapter_id;
  if (input.modalities !== undefined && input.modalities !== null) ubdaMetadata.modalities = input.modalities;
  if (input.capabilities !== undefined && input.capabilities !== null) ubdaMetadata.capabilities = input.capabilities;
  if (input.endpoint_ref !== undefined && input.endpoint_ref !== null) ubdaMetadata.endpoint_ref = input.endpoint_ref;
  if (input.simulated !== undefined) ubdaMetadata.simulated = input.simulated;

  return withTransaction(async (client) => {
    const res = await client.query<Row>(
      `INSERT INTO biometric.devices
         (device_code, name, vendor, model, serial_number, firmware_version,
          gate_id, status, credential_salt, credential_hash,
          credential_secret_ciphertext, metadata, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
       RETURNING id, device_code, name, vendor, model, serial_number, firmware_version,
                 gate_id, status, last_seen_at, created_at, updated_at, metadata`,
      [
        deviceCode,
        input.name,
        input.vendor ?? null,
        input.model ?? null,
        input.serial_number ?? null,
        input.firmware_version ?? null,
        input.gate_id ?? null,
        input.status ?? "PENDING",
        salt,
        secretHash,
        ciphertext,
        JSON.stringify(ubdaMetadata),
        actorId,
      ],
    );
    const device = mapDevice(res.rows[0]);
    await recordAudit(client, {
      actor_type: "USER",
      actor_id: actorId,
      action: "DEVICE_PROVISIONED",
      entity_type: "DEVICE",
      entity_id: device.id,
      details: { device_code: device.device_code, status: device.status },
    });
    return { device, device_secret: secret };
  }, { currentUserId: actorId });
}

export async function updateDevice(
  input: UpdateDeviceInput,
  actorId: string,
): Promise<{ device: BiometricDevice; device_secret?: string }> {
  const secret = input.rotate_credential ? generateDeviceSecret() : null;
  const salt = secret ? generateSalt() : null;
  const secretHash = secret && salt ? hashDeviceSecret(secret, salt) : null;
  const ciphertext = secret ? encryptDeviceSecret(secret) : null;

  return withTransaction(async (client) => {
    const current = await client.query<Row>(
      `SELECT id, name, gate_id, status, firmware_version, credential_salt, credential_hash,
              credential_secret_ciphertext, metadata
         FROM biometric.devices
        WHERE id = $1
        FOR UPDATE`,
      [input.device_id],
    );
    if (current.rows.length === 0) {
      throw Object.assign(new Error("Device not found"), { status: 404, code: "NOT_FOUND" });
    }
    const row = current.rows[0];
    const ubdaMetadata: Record<string, unknown> = { ...((row.metadata as Record<string, unknown>) ?? {}) };
    if (input.protocol !== undefined) ubdaMetadata.protocol = input.protocol;
    if (input.adapter_id !== undefined) ubdaMetadata.adapter_id = input.adapter_id;
    if (input.modalities !== undefined) ubdaMetadata.modalities = input.modalities;
    if (input.capabilities !== undefined) ubdaMetadata.capabilities = input.capabilities;
    if (input.endpoint_ref !== undefined) ubdaMetadata.endpoint_ref = input.endpoint_ref;
    if (input.simulated !== undefined) ubdaMetadata.simulated = input.simulated;
    const res = await client.query<Row>(
      `UPDATE biometric.devices
          SET name = $2,
              gate_id = $3,
              status = $4,
              firmware_version = $5,
              credential_salt = $6,
              credential_hash = $7,
              credential_secret_ciphertext = $8,
              credential_rotated_at = CASE WHEN $9 THEN NOW() ELSE credential_rotated_at END,
              metadata = $10::jsonb,
              updated_at = NOW()
        WHERE id = $1
        RETURNING id, device_code, name, vendor, model, serial_number, firmware_version,
                  gate_id, status, last_seen_at, created_at, updated_at, metadata`,
      [
        input.device_id,
        input.name ?? row.name,
        input.gate_id === undefined ? row.gate_id : input.gate_id,
        input.status ?? row.status,
        input.firmware_version === undefined ? row.firmware_version : input.firmware_version,
        salt ?? row.credential_salt,
        secretHash ?? row.credential_hash,
        ciphertext ?? row.credential_secret_ciphertext,
        Boolean(secret),
        JSON.stringify(ubdaMetadata),
      ],
    );
    const device = mapDevice(res.rows[0]);
    await recordAudit(client, {
      actor_type: "USER",
      actor_id: actorId,
      action: secret ? "DEVICE_CREDENTIAL_ROTATED" : "DEVICE_UPDATED",
      entity_type: "DEVICE",
      entity_id: device.id,
      details: { device_code: device.device_code, status: device.status },
    });
    return secret ? { device, device_secret: secret } : { device };
  }, { currentUserId: actorId });
}

export async function getDeviceForAuth(deviceCode: string): Promise<BiometricDeviceAuthRow | null> {
  const res = await query<Row>(
    `SELECT d.id, d.device_code, d.name, d.vendor, d.model, d.serial_number,
            d.firmware_version, d.gate_id, d.status, d.last_seen_at, d.created_at, d.updated_at,
            d.credential_salt, d.credential_hash, d.credential_secret_ciphertext,
            g.id AS g_id, g.gate_code AS g_gate_code, g.name AS g_name,
            g.canonical_gate_id AS g_canonical_gate_id, g.controller_type AS g_controller_type,
            g.required_confidence::float8 AS g_required_confidence,
            g.allow_directions AS g_allow_directions, g.review_required AS g_review_required,
            g.is_active AS g_is_active, g.policy AS g_policy,
            g.created_at AS g_created_at, g.updated_at AS g_updated_at
       FROM biometric.devices d
       LEFT JOIN biometric.gates g ON g.id = d.gate_id
      WHERE d.device_code = $1
      LIMIT 1`,
    [deviceCode],
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  const device = mapDevice(row) as BiometricDeviceAuthRow;
  device.credential_salt = row.credential_salt;
  device.credential_hash = row.credential_hash;
  device.credential_secret_ciphertext = row.credential_secret_ciphertext;
  device.gate = row.g_id
    ? mapGate({
        id: row.g_id,
        gate_code: row.g_gate_code,
        name: row.g_name,
        canonical_gate_id: row.g_canonical_gate_id,
        controller_type: row.g_controller_type,
        required_confidence: row.g_required_confidence,
        allow_directions: row.g_allow_directions,
        review_required: row.g_review_required,
        is_active: row.g_is_active,
        policy: row.g_policy,
        created_at: row.g_created_at,
        updated_at: row.g_updated_at,
      })
    : null;
  return device;
}

// ── Enrollments ─────────────────────────────────────────────────────────────
export async function listEnrollments(filters: {
  user_id?: string;
  gate_id?: string;
  status?: string;
  limit?: number;
} = {}): Promise<BiometricEnrollment[]> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.user_id) {
    params.push(filters.user_id);
    where.push(`e.user_id = $${params.length}`);
  }
  if (filters.gate_id) {
    params.push(filters.gate_id);
    where.push(`e.gate_id = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    where.push(`e.status = $${params.length}`);
  }
  params.push(Math.min(filters.limit ?? 100, 200));
  try {
    const res = await query<Row>(
      `SELECT e.id, e.user_id, u.name AS user_name, u.unique_id AS user_unique_id,
              e.gate_id, g.gate_code, e.credential_type,
              e.credential_reference_hash, e.status, e.enrolled_by,
              e.enrolled_at, e.expires_at, e.revoked_at, e.revoke_reason
         FROM biometric.enrollments e
         JOIN public.users u ON u.id = e.user_id
         LEFT JOIN biometric.gates g ON g.id = e.gate_id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY e.enrolled_at DESC
        LIMIT $${params.length}`,
      params,
    );
    return res.rows.map(mapEnrollment);
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function createEnrollment(
  input: CreateEnrollmentInput,
  actorId: string,
): Promise<BiometricEnrollment> {
  const referenceHash = hashOpaqueReference(input.credential_reference);
  try {
    return await withTransaction(async (client) => {
      const userRes = await client.query<Row>(
        `SELECT id, name, unique_id, status FROM public.users WHERE id = $1 LIMIT 1`,
        [input.user_id],
      );
      if (userRes.rows.length === 0) {
        throw Object.assign(new Error("Canonical user not found"), { status: 404, code: "NOT_FOUND" });
      }
      if (userRes.rows[0].status !== "ACTIVE") {
        throw Object.assign(new Error("Canonical user is not active"), {
          status: 422,
          code: "USER_NOT_ACTIVE",
        });
      }
      const res = await client.query<Row>(
        `INSERT INTO biometric.enrollments
           (user_id, gate_id, credential_type, credential_reference_hash,
            status, enrolled_by, expires_at, metadata)
         VALUES ($1, $2, $3, $4, 'ACTIVE', $5, $6, $7::jsonb)
         RETURNING id, user_id, gate_id, credential_type, credential_reference_hash,
                   status, enrolled_by, enrolled_at, expires_at, revoked_at, revoke_reason`,
        [
          input.user_id,
          input.gate_id ?? null,
          input.credential_type,
          referenceHash,
          actorId,
          input.expires_at ?? null,
          JSON.stringify(input.metadata ?? {}),
        ],
      );
      const row = { ...res.rows[0], user_name: userRes.rows[0].name, user_unique_id: userRes.rows[0].unique_id };
      const enrollment = mapEnrollment(row);
      await recordAudit(client, {
        actor_type: "USER",
        actor_id: actorId,
        action: "ENROLLMENT_CREATED",
        entity_type: "ENROLLMENT",
        entity_id: enrollment.id,
        details: {
          user_id: enrollment.user_id,
          credential_type: enrollment.credential_type,
          gate_id: enrollment.gate_id,
        },
      });
      return enrollment;
    }, { currentUserId: actorId });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      throw Object.assign(new Error("Credential reference is already enrolled"), {
        status: 409,
        code: "CONFLICT",
      });
    }
    throw err;
  }
}

export async function revokeEnrollment(
  enrollmentId: string,
  actorId: string,
  reason?: string,
): Promise<BiometricEnrollment> {
  return withTransaction(async (client) => {
    const res = await client.query<Row>(
      `UPDATE biometric.enrollments
          SET status = 'REVOKED', revoked_at = NOW(), revoked_by = $2,
              revoke_reason = $3, updated_at = NOW()
        WHERE id = $1 AND status <> 'REVOKED'
        RETURNING id, user_id, gate_id, credential_type, credential_reference_hash,
                  status, enrolled_by, enrolled_at, expires_at, revoked_at, revoke_reason`,
      [enrollmentId, actorId, reason ?? null],
    );
    if (res.rows.length === 0) {
      throw Object.assign(new Error("Enrollment not found or already revoked"), {
        status: 404,
        code: "NOT_FOUND",
      });
    }
    // Return the same joined shape as listEnrollments/createEnrollment.
    const joined = await client.query<Row>(
      `SELECT u.name AS user_name, u.unique_id AS user_unique_id, g.gate_code
         FROM biometric.enrollments e
         JOIN public.users u ON u.id = e.user_id
         LEFT JOIN biometric.gates g ON g.id = e.gate_id
        WHERE e.id = $1
        LIMIT 1`,
      [enrollmentId],
    );
    const enrollment = mapEnrollment({ ...res.rows[0], ...(joined.rows[0] ?? {}) });
    await recordAudit(client, {
      actor_type: "USER",
      actor_id: actorId,
      action: "ENROLLMENT_REVOKED",
      entity_type: "ENROLLMENT",
      entity_id: enrollment.id,
      details: { user_id: enrollment.user_id, reason: reason ?? null },
    });
    return enrollment;
  }, { currentUserId: actorId });
}

// ── Events / decisions / commands / health reads ────────────────────────────
export async function listEvents(filters: {
  limit?: number;
  device_id?: string;
  gate_id?: string;
  outcome?: string;
  since?: string;
} = {}): Promise<Array<BiometricEvent & { decision?: Record<string, unknown> | null }>> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.device_id) {
    params.push(filters.device_id);
    where.push(`e.device_id = $${params.length}`);
  }
  if (filters.gate_id) {
    params.push(filters.gate_id);
    where.push(`e.gate_id = $${params.length}`);
  }
  if (filters.outcome) {
    params.push(filters.outcome);
    where.push(`d.outcome = $${params.length}`);
  }
  if (filters.since) {
    params.push(filters.since);
    where.push(`e.received_at >= $${params.length}`);
  }
  params.push(Math.min(filters.limit ?? 100, 200));
  try {
    const res = await query<Row>(
      `SELECT e.id, e.event_id, e.device_id, dv.device_code, dv.name AS device_name,
              e.gate_id, g.gate_code, g.name AS gate_name, e.vendor_event_reference,
              e.event_type, e.verification_result, e.credential_type, e.confidence::float8 AS confidence,
              e.direction, e.sequence_number, e.payload_hash, e.captured_at, e.received_at,
              e.metadata,
              d.id AS d_id, d.outcome AS d_outcome, d.reason_code AS d_reason_code,
              d.reason_detail AS d_reason_detail, d.authority AS d_authority,
              d.policy_snapshot AS d_policy_snapshot, d.decided_at AS d_decided_at,
              d.latency_ms AS d_latency_ms
         FROM biometric.events e
         JOIN biometric.devices dv ON dv.id = e.device_id
         JOIN biometric.gates g ON g.id = e.gate_id
         LEFT JOIN biometric.decisions d ON d.event_id = e.id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY e.received_at DESC
        LIMIT $${params.length}`,
      params,
    );
    return res.rows.map((row) => ({
      ...mapEvent(row),
      decision: row.d_id
        ? {
            id: row.d_id,
            outcome: row.d_outcome,
            reason_code: row.d_reason_code,
            reason_detail: row.d_reason_detail,
            authority: row.d_authority,
            policy_snapshot: row.d_policy_snapshot ?? {},
            decided_at: row.d_decided_at ? new Date(row.d_decided_at).toISOString() : null,
            latency_ms: row.d_latency_ms ?? null,
          }
        : null,
    }));
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function listCommands(filters: {
  status?: string;
  gate_id?: string;
  limit?: number;
} = {}): Promise<BiometricControllerCommand[]> {
  const params: unknown[] = [];
  const where: string[] = [];
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  if (filters.gate_id) {
    params.push(filters.gate_id);
    where.push(`gate_id = $${params.length}`);
  }
  params.push(Math.min(filters.limit ?? 100, 200));
  try {
    const res = await query<Row>(
      `SELECT id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
              attempt_count, payload, physical_proof, requested_at, sent_at,
              acknowledged_at, failed_at, error_code, error_message
         FROM biometric.controller_commands
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY requested_at DESC
        LIMIT $${params.length}`,
      params,
    );
    return res.rows.map(mapCommand);
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function listDeviceHealth(limit = 100): Promise<BiometricDeviceHealth[]> {
  try {
    const res = await query<Row>(
      `SELECT DISTINCT ON (h.device_id)
              h.id, h.device_id, d.device_code, d.name AS device_name,
              h.reported_at, h.received_at, h.status, h.latency_ms, h.uptime_seconds,
              h.queue_depth, h.firmware_version, h.metrics, h.message
         FROM biometric.device_health h
         JOIN biometric.devices d ON d.id = h.device_id
        ORDER BY h.device_id, h.reported_at DESC
        LIMIT $1`,
      [Math.min(limit, 200)],
    );
    return res.rows.map(mapHealth);
  } catch {
    // biometric schema absent on this host — degrade to empty.
    return [];
  }
}

export async function recordHeartbeat(
  device: BiometricDeviceAuthRow,
  input: HeartbeatInput,
): Promise<BiometricDeviceHealth> {
  const reportedAt = input.reported_at ?? new Date().toISOString();
  return withTransaction(async (client) => {
    const res = await client.query<Row>(
      `INSERT INTO biometric.device_health
         (device_id, reported_at, status, latency_ms, uptime_seconds, queue_depth,
          firmware_version, metrics, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING id, device_id, reported_at, received_at, status, latency_ms,
                 uptime_seconds, queue_depth, firmware_version, metrics, message`,
      [
        device.id,
        reportedAt,
        input.status,
        input.latency_ms ?? null,
        input.uptime_seconds ?? null,
        input.queue_depth ?? null,
        input.firmware_version ?? device.firmware_version ?? null,
        JSON.stringify(input.metrics ?? {}),
        input.message ?? null,
      ],
    );
    await client.query(
      `UPDATE biometric.devices SET last_seen_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [device.id],
    );
    const health = mapHealth({ ...res.rows[0], device_code: device.device_code, device_name: device.name });
    await recordAudit(client, {
      actor_type: "DEVICE",
      actor_id: device.id,
      action: "HEARTBEAT_RECORDED",
      entity_type: "DEVICE",
      entity_id: device.id,
      details: { status: health.status, queue_depth: health.queue_depth },
    });
    return health;
  });
}

export async function listPendingCommandsForDevice(
  device: BiometricDeviceAuthRow,
  limit = 50,
): Promise<BiometricControllerCommand[]> {
  const res = await query<Row>(
    `SELECT id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
            attempt_count, payload, physical_proof, requested_at, sent_at,
            acknowledged_at, failed_at, error_code, error_message
       FROM biometric.controller_commands
      WHERE device_id = $1 AND status IN ('QUEUED', 'SENT')
      ORDER BY requested_at ASC
      LIMIT $2`,
    [device.id, Math.min(limit, 100)],
  );
  return res.rows.map(mapCommand);
}

export async function acknowledgeCommand(
  device: BiometricDeviceAuthRow,
  input: {
    command_id: string;
    status: "ACKNOWLEDGED" | "FAILED" | "REJECTED";
    occurred_at?: string | null;
    error_code?: string | null;
    error_message?: string | null;
    metrics?: Record<string, string | number | boolean> | null;
  },
): Promise<BiometricControllerCommand> {
  return withTransaction(async (client) => {
    const res = await client.query<Row>(
      `UPDATE biometric.controller_commands
          SET status = $3,
              attempt_count = attempt_count + 1,
              acknowledged_at = CASE WHEN $3 = 'ACKNOWLEDGED' THEN COALESCE($4::timestamptz, NOW()) ELSE acknowledged_at END,
              failed_at = CASE WHEN $3 IN ('FAILED', 'REJECTED') THEN COALESCE($4::timestamptz, NOW()) ELSE failed_at END,
              error_code = $5,
              error_message = $6,
              metadata = metadata || $7::jsonb
        WHERE id = $1 AND device_id = $2
        RETURNING id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
                  attempt_count, payload, physical_proof, requested_at, sent_at,
                  acknowledged_at, failed_at, error_code, error_message`,
      [
        input.command_id,
        device.id,
        input.status,
        input.occurred_at ?? null,
        input.error_code ?? null,
        input.error_message ?? null,
        JSON.stringify(input.metrics ?? {}),
      ],
    );
    if (res.rows.length === 0) {
      throw Object.assign(new Error("Command not found for this device"), {
        status: 404,
        code: "NOT_FOUND",
      });
    }
    const command = mapCommand(res.rows[0]);
    await recordAudit(client, {
      actor_type: "DEVICE",
      actor_id: device.id,
      action: "COMMAND_ACKNOWLEDGED",
      entity_type: "CONTROLLER_COMMAND",
      entity_id: command.id,
      details: { status: command.status, error_code: command.error_code },
    });
    return command;
  });
}

export async function recordAudit(
  client: PoolClient,
  entry: {
    actor_type: "USER" | "DEVICE" | "SYSTEM";
    actor_id?: string | null;
    action: string;
    entity_type: string;
    entity_id?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO biometric.audit_log
       (actor_type, actor_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      entry.actor_type,
      entry.actor_id ?? null,
      entry.action,
      entry.entity_type,
      entry.entity_id ?? null,
      JSON.stringify(entry.details ?? {}),
    ],
  );
}

export async function markCommandSent(
  client: PoolClient,
  commandId: string,
  result: {
    status: string;
    physicalProof: boolean;
    errorCode?: string;
    errorMessage?: string;
  },
): Promise<BiometricControllerCommand> {
  const res = await client.query<Row>(
    `UPDATE biometric.controller_commands
        SET status = $2,
            sent_at = CASE WHEN $2 IN ('SENT', 'ACKNOWLEDGED', 'FAILED', 'REJECTED', 'EXPIRED')
                           THEN COALESCE(sent_at, NOW()) ELSE sent_at END,
            acknowledged_at = CASE WHEN $2 = 'ACKNOWLEDGED' THEN NOW() ELSE acknowledged_at END,
            failed_at = CASE WHEN $2 IN ('FAILED', 'REJECTED', 'EXPIRED') THEN NOW() ELSE failed_at END,
            error_code = $4,
            error_message = $5,
            physical_proof = physical_proof OR $3
      WHERE id = $1
      RETURNING id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
                attempt_count, payload, physical_proof, requested_at, sent_at,
                acknowledged_at, failed_at, error_code, error_message`,
    [commandId, result.status, result.physicalProof, result.errorCode ?? null, result.errorMessage ?? null],
  );
  return mapCommand(res.rows[0]);
}

export type { IngestEventInput, BiometricCredentialType, BiometricStreamEvent };
