/**
 * Idempotent biometric event ingestion and server-side authorization.
 *
 * Every accepted event is stored once (event_id + device/vendor reference),
 * evaluated entirely on the server, and followed by an immutable decision.
 * An AUTHORIZED decision queues a controller command; the controller adapter
 * may report its own status but cannot fabricate physical proof.
 */

import type { PoolClient } from "pg";
import { withTransaction } from "@/lib/postgres";
import { evaluateBiometricAuthorization } from "./authorization";
import { createGateController } from "./controller";
import { hashOpaqueReference, hashPayload } from "./crypto";
import { mapGate, markCommandSent, recordAudit } from "./repository";
import { publishBiometricEvent } from "./stream";
import type {
  BiometricControllerCommand,
  BiometricDecision,
  BiometricDeviceAuthRow,
  BiometricEvent,
  BiometricEventType,
} from "./contracts/types";
import type { IngestEventInput } from "./contracts/schemas";

type Row = Record<string, any>;

export interface IngestResult {
  duplicate: boolean;
  event: BiometricEvent;
  decision: BiometricDecision | null;
  command: BiometricControllerCommand | null;
}

interface TransactionIngestResult extends IngestResult {
  gate_id_for_publish: string;
}

function statusError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

async function findDuplicate(
  client: PoolClient,
  deviceId: string,
  input: IngestEventInput,
): Promise<IngestResult | null> {
  const res = await client.query<Row>(
    `SELECT e.id, e.event_id, e.device_id, d.device_code, d.name AS device_name,
            e.gate_id, g.gate_code, g.name AS gate_name, e.vendor_event_reference,
            e.event_type, e.verification_result, e.credential_type,
            e.confidence::float8 AS confidence, e.direction, e.sequence_number,
            e.payload_hash, e.captured_at, e.received_at, e.metadata
       FROM biometric.events e
       JOIN biometric.devices d ON d.id = e.device_id
       JOIN biometric.gates g ON g.id = e.gate_id
      WHERE e.event_id = $1 OR (e.device_id = $2 AND e.vendor_event_reference = $3)
      ORDER BY e.received_at ASC
      LIMIT 1`,
    [input.event_id, deviceId, input.vendor_event_reference],
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  if (row.device_id !== deviceId) {
    throw statusError(409, "EVENT_ID_CONFLICT", "event_id is already owned by another device.");
  }
  const event = mapEventRow(row);
  const decisionRes = await client.query<Row>(
    `SELECT id, event_id, outcome, reason_code, reason_detail, authority,
            policy_snapshot, decided_at, latency_ms
       FROM biometric.decisions WHERE event_id = $1 LIMIT 1`,
    [row.id],
  );
  const decision = decisionRes.rows.length ? mapDecisionRow(decisionRes.rows[0]) : null;
  const commandRes = decision
    ? await client.query<Row>(
        `SELECT id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
                attempt_count, payload, physical_proof, requested_at, sent_at,
                acknowledged_at, failed_at, error_code, error_message
           FROM biometric.controller_commands WHERE decision_id = $1 LIMIT 1`,
        [decision.id],
      )
    : { rows: [] as Row[] };
  const command = commandRes.rows.length ? mapCommandRow(commandRes.rows[0]) : null;
  return { duplicate: true, event, decision, command };
}

function mapEventRow(row: Row): BiometricEvent {
  return {
    id: row.id,
    event_id: row.event_id,
    device_id: row.device_id,
    device_code: row.device_code,
    device_name: row.device_name,
    gate_id: row.gate_id,
    gate_code: row.gate_code,
    gate_name: row.gate_name,
    vendor_event_reference: row.vendor_event_reference,
    event_type: row.event_type as BiometricEventType,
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

function mapDecisionRow(row: Row): BiometricDecision {
  return {
    id: row.id,
    event_id: row.event_id,
    outcome: row.outcome,
    reason_code: row.reason_code,
    reason_detail: row.reason_detail ?? null,
    authority: "SERVER_POLICY",
    policy_snapshot: row.policy_snapshot ?? {},
    decided_at: new Date(row.decided_at).toISOString(),
    latency_ms: row.latency_ms ?? null,
  };
}

function mapCommandRow(row: Row): BiometricControllerCommand {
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

export async function ingestEvent(
  device: BiometricDeviceAuthRow,
  input: IngestEventInput,
): Promise<IngestResult> {
  const credentialHash = input.credential_reference
    ? hashOpaqueReference(input.credential_reference)
    : null;
  const payloadHash = hashPayload({
    event_id: input.event_id,
    vendor_event_reference: input.vendor_event_reference,
    gate_code: input.gate_code,
    event_type: input.event_type,
    verification_result: input.verification_result ?? null,
    credential_type: input.credential_type ?? null,
    credential_reference_hash: credentialHash,
    confidence: input.confidence ?? null,
    direction: input.direction ?? null,
    sequence_number: input.sequence_number ?? null,
    captured_at: input.captured_at,
    metadata: input.metadata ?? {},
  });

  const result = await withTransaction<TransactionIngestResult>(async (client) => {
    const gateRes = await client.query<Row>(
      `SELECT id, gate_code, name, canonical_gate_id, controller_type,
              required_confidence::float8 AS required_confidence, allow_directions,
              review_required, is_active, policy, created_at, updated_at
         FROM biometric.gates
        WHERE gate_code = $1
        LIMIT 1`,
      [input.gate_code],
    );
    if (gateRes.rows.length === 0) {
      throw statusError(422, "UNKNOWN_GATE", "The event references an unknown gate.");
    }
    const gate = mapGate(gateRes.rows[0]);

    const insertRes = await client.query<Row>(
      `INSERT INTO biometric.events
         (event_id, device_id, gate_id, vendor_event_reference, event_type,
          verification_result, credential_type, credential_reference_hash,
          confidence, direction, sequence_number, payload_hash, captured_at, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)
       ON CONFLICT DO NOTHING
       RETURNING id, event_id, device_id, gate_id, vendor_event_reference, event_type,
                 verification_result, credential_type, confidence::float8 AS confidence,
                 direction, sequence_number, payload_hash, captured_at, received_at, metadata`,
      [
        input.event_id,
        device.id,
        gate.id,
        input.vendor_event_reference,
        input.event_type,
        input.verification_result ?? null,
        input.credential_type ?? null,
        credentialHash,
        input.confidence ?? null,
        input.direction ?? null,
        input.sequence_number ?? null,
        payloadHash,
        input.captured_at,
        JSON.stringify(input.metadata ?? {}),
      ],
    );

    if (insertRes.rows.length === 0) {
      const duplicate = await findDuplicate(client, device.id, input);
      if (!duplicate) {
        throw statusError(409, "DUPLICATE_EVENT", "Event was already ingested.");
      }
      return { ...duplicate, gate_id_for_publish: gate.id };
    }

    const inserted = insertRes.rows[0];
    const event = mapEventRow({
      ...inserted,
      device_code: device.device_code,
      device_name: device.name,
      gate_code: gate.gate_code,
      gate_name: gate.name,
    });

    // Resolve the opaque credential reference to a canonical CEJOS user.
    let enrollment: {
      id: string;
      status: string;
      gate_id: string | null;
      expires_at: string | null;
    } | null = null;
    let user: { id: string; status: string; role: string | null } | null = null;
    if (credentialHash) {
      const enrollmentRes = await client.query<Row>(
        `SELECT e.id AS enrollment_id, e.status AS enrollment_status,
                e.gate_id AS enrollment_gate_id, e.expires_at AS enrollment_expires_at,
                u.id AS user_id, u.status AS user_status, u.role AS user_role
           FROM biometric.enrollments e
           JOIN public.users u ON u.id = e.user_id
          WHERE e.credential_reference_hash = $1
          LIMIT 1`,
        [credentialHash],
      );
      if (enrollmentRes.rows.length > 0) {
        const r = enrollmentRes.rows[0];
        enrollment = {
          id: r.enrollment_id,
          status: r.enrollment_status,
          gate_id: r.enrollment_gate_id ?? null,
          expires_at: r.enrollment_expires_at
            ? new Date(r.enrollment_expires_at).toISOString()
            : null,
        };
        user = {
          id: r.user_id,
          status: r.user_status,
          role: r.user_role ?? null,
        };
      }
    }

    const policy = evaluateBiometricAuthorization({
      gate,
      device: { id: device.id, status: device.status, gate_id: device.gate_id },
      event: {
        event_type: event.event_type,
        verification_result: event.verification_result,
        confidence: event.confidence,
        direction: event.direction,
        credential_reference_hash: credentialHash,
      },
      enrollment,
      user,
    });

    const capturedMs = new Date(input.captured_at).getTime();
    const latency = Number.isFinite(capturedMs)
      ? Math.max(0, Math.min(Date.now() - capturedMs, 2_147_483_647))
      : null;
    const decisionRes = await client.query<Row>(
      `INSERT INTO biometric.decisions
         (event_id, outcome, reason_code, reason_detail, policy_snapshot, latency_ms)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, event_id, outcome, reason_code, reason_detail, authority,
                 policy_snapshot, decided_at, latency_ms`,
      [
        event.id,
        policy.outcome,
        policy.reason_code,
        policy.reason_detail,
        JSON.stringify(policy.policy_snapshot),
        latency,
      ],
    );
    const decision = mapDecisionRow(decisionRes.rows[0]);

    let command: BiometricControllerCommand | null = null;
    if (decision.outcome === "AUTHORIZED") {
      const commandRes = await client.query<Row>(
        `INSERT INTO biometric.controller_commands
           (decision_id, gate_id, device_id, command_type, status, idempotency_key, payload)
         VALUES ($1, $2, $3, 'UNLOCK', 'QUEUED', $4, $5::jsonb)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id, decision_id, gate_id, device_id, command_type, status, idempotency_key,
                   attempt_count, payload, physical_proof, requested_at, sent_at,
                   acknowledged_at, failed_at, error_code, error_message`,
        [
          decision.id,
          gate.id,
          device.id,
          `unlock:${event.event_id}`,
          JSON.stringify({
            event_id: event.event_id,
            decision_id: decision.id,
            gate_id: gate.id,
          }),
        ],
      );
      if (commandRes.rows.length > 0) {
        const queued = mapCommandRow(commandRes.rows[0]);
        const controller = createGateController(gate.controller_type);
        let controllerResult;
        try {
          controllerResult = await controller.execute({
            id: queued.id,
            gateId: gate.id,
            deviceId: device.id,
            decisionId: decision.id,
            commandType: "UNLOCK",
            idempotencyKey: queued.idempotency_key,
            requestedAt: queued.requested_at,
          });
        } catch (err) {
          controllerResult = {
            status: "FAILED" as const,
            physicalProof: false,
            errorCode: "CONTROLLER_EXCEPTION",
            errorMessage: err instanceof Error ? err.message : "Controller adapter failed",
          };
        }
        command = await markCommandSent(client, queued.id, controllerResult);
      }
    }

    await client.query(
      `UPDATE biometric.devices SET last_seen_at = NOW() WHERE id = $1`,
      [device.id],
    );
    await recordAudit(client, {
      actor_type: "DEVICE",
      actor_id: device.id,
      action: "EVENT_INGESTED",
      entity_type: "EVENT",
      entity_id: event.id,
      details: {
        event_id: event.event_id,
        gate_id: gate.id,
        outcome: decision.outcome,
        reason_code: decision.reason_code,
        command_status: command?.status ?? null,
      },
    });

    return { duplicate: false, event, decision, command, gate_id_for_publish: gate.id };
  });

  const { gate_id_for_publish: _gateId, ...publicResult } = result;
  if (!publicResult.duplicate) {
    publishBiometricEvent("event", {
      event: publicResult.event,
      decision: publicResult.decision,
    });
    if (publicResult.decision) {
      publishBiometricEvent("decision", {
        decision: publicResult.decision,
        event_id: publicResult.event.event_id,
        gate_id: publicResult.event.gate_id,
      });
    }
    if (publicResult.command) {
      publishBiometricEvent("command", { command: publicResult.command });
    }
  }
  return publicResult;
}

export async function ingestBatch(
  device: BiometricDeviceAuthRow,
  events: IngestEventInput[],
): Promise<{ accepted: number; duplicates: number; results: IngestResult[] }> {
  const results: IngestResult[] = [];
  let accepted = 0;
  let duplicates = 0;
  for (const event of events) {
    const result = await ingestEvent(device, event);
    results.push(result);
    if (result.duplicate) duplicates += 1;
    else accepted += 1;
  }
  return { accepted, duplicates, results };
}
