import { describe, it, expect, vi, beforeEach } from "vitest";
import type { IngestEventInput } from "@/lib/biometric/contracts/schemas";
import type { BiometricDeviceAuthRow } from "@/lib/biometric/contracts/types";

const h = vi.hoisted(() => {
  const state = {
    seq: 1,
    gates: new Map<string, any>(),
    devices: new Map<string, any>(),
    enrollments: new Map<string, any>(),
    users: new Map<string, any>(),
    events: [] as any[],
    decisions: [] as any[],
    commands: [] as any[],
    health: [] as any[],
    audits: [] as any[],
    controllerMode: "real" as "real" | "fail",
  };
  const nextId = (prefix: string) => `${prefix}-${state.seq++}`;
  return { state, nextId };
});

vi.mock("@/lib/biometric/controller", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/biometric/controller")>();
  return {
    ...actual,
    createGateController: (type: "manual" | "simulated") => {
      if (h.state.controllerMode === "fail") {
        return {
          type,
          execute: async () => ({
            status: "FAILED" as const,
            physicalProof: false,
            errorCode: "SIMULATED_CONTROLLER_FAILURE",
            errorMessage: "Injected controller failure",
          }),
        };
      }
      return actual.createGateController(type);
    },
  };
});

function jsonb(value: unknown) {
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

async function fakeQuery(sql: string, params: unknown[] = []) {
  const q = sql.replace(/\s+/g, " ").trim();
  const s = h.state;

  if (q.includes("FROM biometric.gates WHERE gate_code = $1")) {
    const gate = s.gates.get(String(params[0]));
    return { rows: gate ? [{ ...gate }] : [] };
  }

  if (q.startsWith("INSERT INTO biometric.events")) {
    const [event_id, device_id, gate_id, vendor_event_reference, event_type,
      verification_result, credential_type, credential_reference_hash, confidence,
      direction, sequence_number, payload_hash, captured_at, metadata] = params;
    const conflict = s.events.some(
      (e) =>
        e.event_id === event_id ||
        (e.device_id === device_id && e.vendor_event_reference === vendor_event_reference),
    );
    if (conflict) return { rows: [] };
    const row = {
      id: h.nextId("event-row"),
      event_id,
      device_id,
      gate_id,
      vendor_event_reference,
      event_type,
      verification_result: verification_result ?? null,
      credential_type: credential_type ?? null,
      credential_reference_hash: credential_reference_hash ?? null,
      confidence: confidence ?? null,
      direction: direction ?? null,
      sequence_number: sequence_number ?? null,
      payload_hash,
      captured_at: new Date(String(captured_at)),
      received_at: new Date(),
      metadata: jsonb(metadata) ?? {},
    };
    s.events.push(row);
    return { rows: [row] };
  }

  if (q.includes("FROM biometric.events e JOIN biometric.devices d") && q.includes("WHERE e.event_id = $1 OR")) {
    const eventId = params[0];
    const deviceId = params[1];
    const vendorRef = params[2];
    const row = s.events.find(
      (e) => e.event_id === eventId || (e.device_id === deviceId && e.vendor_event_reference === vendorRef),
    );
    if (!row) return { rows: [] };
    const device = [...s.devices.values()].find((d) => d.id === row.device_id);
    const gate = [...s.gates.values()].find((g) => g.id === row.gate_id);
    return {
      rows: [{
        ...row,
        device_code: device?.device_code,
        device_name: device?.name,
        gate_code: gate?.gate_code,
        gate_name: gate?.name,
      }],
    };
  }

  if (q.includes("FROM biometric.enrollments e JOIN public.users u") && q.includes("WHERE e.credential_reference_hash = $1")) {
    const enrollment = s.enrollments.get(String(params[0]));
    if (!enrollment) return { rows: [] };
    const user = s.users.get(enrollment.user_id);
    if (!user) return { rows: [] };
    return {
      rows: [{
        enrollment_id: enrollment.id,
        enrollment_status: enrollment.status,
        enrollment_gate_id: enrollment.gate_id,
        enrollment_expires_at: enrollment.expires_at,
        user_id: user.id,
        user_status: user.status,
        user_role: user.role ?? null,
      }],
    };
  }

  if (q.startsWith("INSERT INTO biometric.decisions")) {
    const [event_id, outcome, reason_code, reason_detail, policy_snapshot, latency_ms] = params;
    const row = {
      id: h.nextId("decision"),
      event_id,
      outcome,
      reason_code,
      reason_detail: reason_detail ?? null,
      authority: "SERVER_POLICY",
      policy_snapshot: jsonb(policy_snapshot) ?? {},
      decided_at: new Date(),
      latency_ms: latency_ms ?? null,
    };
    s.decisions.push(row);
    return { rows: [row] };
  }

  if (q.includes("FROM biometric.decisions WHERE event_id = $1")) {
    const decision = s.decisions.find((d) => d.event_id === params[0]);
    return { rows: decision ? [decision] : [] };
  }

  if (q.startsWith("INSERT INTO biometric.controller_commands")) {
    const [decision_id, gate_id, device_id, idempotency_key, payload] = params;
    const existing = s.commands.find((c) => c.idempotency_key === idempotency_key);
    if (existing) return { rows: [] };
    const row = {
      id: h.nextId("command"),
      decision_id,
      gate_id,
      device_id,
      command_type: "UNLOCK",
      status: "QUEUED",
      idempotency_key,
      attempt_count: 0,
      payload: jsonb(payload) ?? {},
      physical_proof: false,
      requested_at: new Date(),
      sent_at: null,
      acknowledged_at: null,
      failed_at: null,
      error_code: null,
      error_message: null,
    };
    s.commands.push(row);
    return { rows: [row] };
  }

  if (q.includes("FROM biometric.controller_commands WHERE decision_id = $1")) {
    const command = s.commands.find((c) => c.decision_id === params[0]);
    return { rows: command ? [command] : [] };
  }

  if (q.startsWith("UPDATE biometric.controller_commands SET status = $2")) {
    const command = s.commands.find((c) => c.id === params[0]);
    if (!command) return { rows: [] };
    command.status = params[1];
    command.physical_proof = Boolean(command.physical_proof || params[2]);
    command.error_code = params[3] ?? null;
    command.error_message = params[4] ?? null;
    if (["SENT", "ACKNOWLEDGED", "FAILED", "REJECTED", "EXPIRED"].includes(command.status)) {
      command.sent_at = command.sent_at ?? new Date();
    }
    if (command.status === "ACKNOWLEDGED") command.acknowledged_at = new Date();
    if (["FAILED", "REJECTED", "EXPIRED"].includes(command.status)) command.failed_at = new Date();
    return { rows: [command] };
  }

  if (q.startsWith("UPDATE biometric.devices SET last_seen_at")) {
    return { rows: [] };
  }

  if (q.startsWith("INSERT INTO biometric.audit_log")) {
    s.audits.push({ params });
    return { rows: [] };
  }

  if (q.startsWith("INSERT INTO biometric.device_health")) {
    const [device_id, reported_at, status, latency_ms, uptime_seconds, queue_depth,
      firmware_version, metrics, message] = params;
    const row = {
      id: h.nextId("health"),
      device_id,
      reported_at: new Date(String(reported_at)),
      received_at: new Date(),
      status,
      latency_ms: latency_ms ?? null,
      uptime_seconds: uptime_seconds ?? null,
      queue_depth: queue_depth ?? null,
      firmware_version: firmware_version ?? null,
      metrics: jsonb(metrics) ?? {},
      message: message ?? null,
    };
    s.health.push(row);
    return { rows: [row] };
  }

  throw new Error(`Unhandled fake query: ${q.slice(0, 120)}`);
}

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  withTransaction: async (fn: (client: unknown) => Promise<unknown>) => {
    const client = { query: fakeQuery };
    return fn(client);
  },
}));

import { ingestBatch, ingestEvent } from "@/lib/biometric/ingest";
import { recordHeartbeat } from "@/lib/biometric/repository";
import { hashOpaqueReference } from "@/lib/biometric/crypto";

const GATE_MANUAL = {
  id: "gate-manual",
  gate_code: "BIO-NORTH",
  name: "North gate",
  canonical_gate_id: null,
  controller_type: "manual",
  required_confidence: 0.85,
  allow_directions: ["IN", "OUT"],
  review_required: false,
  is_active: true,
  policy: {},
  created_at: new Date("2026-12-31T09:00:00.000Z"),
  updated_at: new Date("2026-12-31T09:00:00.000Z"),
};

const GATE_SIM = {
  ...GATE_MANUAL,
  id: "gate-sim",
  gate_code: "BIO-SIM",
  name: "Simulated gate",
  controller_type: "simulated",
};

function device(id: string, code: string, gateId: string): BiometricDeviceAuthRow {
  return {
    id,
    device_code: code,
    name: `Device ${code}`,
    vendor: null,
    model: null,
    serial_number: null,
    firmware_version: null,
    gate_id: gateId,
    status: "ACTIVE",
    last_seen_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    credential_salt: "salt",
    credential_hash: "hash",
    credential_secret_ciphertext: "cipher",
    gate: null,
  };
}

const DEVICE = device("dev-1", "BIO-TEST-01", GATE_MANUAL.id);
const DEVICE_SIM = device("dev-sim", "BIO-TEST-02", GATE_SIM.id);
const DEVICE_2 = device("dev-2", "BIO-TEST-03", GATE_MANUAL.id);

function input(overrides: Partial<IngestEventInput> = {}): IngestEventInput {
  return {
    event_id: "evt_00000001",
    vendor_event_reference: "vendor-1",
    gate_code: "BIO-NORTH",
    event_type: "VERIFICATION",
    verification_result: "MATCH",
    credential_type: "FINGERPRINT",
    credential_reference: "vault://ref/active",
    confidence: 0.95,
    direction: "IN",
    sequence_number: 1,
    captured_at: new Date().toISOString(),
    metadata: { firmware: "sim-1" },
    ...overrides,
  };
}

beforeEach(() => {
  const s = h.state;
  s.seq = 1;
  s.gates.clear();
  s.devices.clear();
  s.enrollments.clear();
  s.users.clear();
  s.events.length = 0;
  s.decisions.length = 0;
  s.commands.length = 0;
  s.health.length = 0;
  s.audits.length = 0;
  s.controllerMode = "real";

  s.gates.set("BIO-NORTH", GATE_MANUAL);
  s.gates.set("BIO-SIM", GATE_SIM);
  for (const d of [DEVICE, DEVICE_SIM, DEVICE_2]) s.devices.set(d.id, d);

  s.users.set("u-active", { id: "u-active", status: "ACTIVE", role: "student" });
  s.users.set("u-disabled", { id: "u-disabled", status: "DISABLED", role: "student" });
  s.enrollments.set(hashOpaqueReference("vault://ref/active"), {
    id: "enr-1",
    user_id: "u-active",
    status: "ACTIVE",
    gate_id: GATE_MANUAL.id,
    expires_at: null,
  });
  s.enrollments.set(hashOpaqueReference("vault://ref/disabled"), {
    id: "enr-2",
    user_id: "u-disabled",
    status: "ACTIVE",
    gate_id: GATE_MANUAL.id,
    expires_at: null,
  });
  s.enrollments.set(hashOpaqueReference("vault://ref/active-any"), {
    id: "enr-3",
    user_id: "u-active",
    status: "ACTIVE",
    gate_id: null,
    expires_at: null,
  });
});

describe("biometric event ingestion (fake transactional DB)", () => {
  it("stores an accepted event, evaluates policy server-side and queues a manual command", async () => {
    const result = await ingestEvent(DEVICE, input());
    expect(result.duplicate).toBe(false);
    expect(result.event.event_id).toBe("evt_00000001");
    expect(result.decision?.outcome).toBe("AUTHORIZED");
    expect(result.decision?.authority).toBe("SERVER_POLICY");
    expect(result.command?.status).toBe("QUEUED");
    expect(result.command?.physical_proof).toBe(false);

    expect(h.state.events).toHaveLength(1);
    expect(h.state.decisions).toHaveLength(1);
    expect(h.state.commands).toHaveLength(1);
    expect(h.state.audits).toHaveLength(1);

    // Opaque reference is hashed, never stored raw.
    expect(h.state.events[0].credential_reference_hash).toBe(
      hashOpaqueReference("vault://ref/active"),
    );
    expect(JSON.stringify(h.state)).not.toContain("vault://ref/active");
  });

  it("acknowledges a simulated controller without claiming physical proof", async () => {
    const result = await ingestEvent(
      DEVICE_SIM,
      input({
        gate_code: "BIO-SIM",
        event_id: "evt_sim_0001",
        vendor_event_reference: "vendor-sim-1",
        credential_reference: "vault://ref/active-any",
      }),
    );
    expect(result.decision?.outcome).toBe("AUTHORIZED");
    expect(result.command?.status).toBe("ACKNOWLEDGED");
    expect(result.command?.physical_proof).toBe(false);
  });

  it("denies a reported no-match without creating a controller command", async () => {
    const result = await ingestEvent(DEVICE, input({ verification_result: "NO_MATCH" }));
    expect(result.decision?.outcome).toBe("DENIED");
    expect(result.decision?.reason_code).toBe("BIOMETRIC_NO_MATCH");
    expect(result.command).toBeNull();
    expect(h.state.commands).toHaveLength(0);
  });

  it("denies unknown credentials, disabled canonical users and revoked enrollments", async () => {
    const unknown = await ingestEvent(
      DEVICE,
      input({
        event_id: "evt_unknown_1",
        vendor_event_reference: "vendor-unknown-1",
        credential_reference: "vault://ref/unknown",
      }),
    );
    expect(unknown.decision?.reason_code).toBe("ENROLLMENT_NOT_FOUND");
    expect(unknown.command).toBeNull();

    const disabled = await ingestEvent(
      DEVICE,
      input({
        event_id: "evt_disabled_1",
        vendor_event_reference: "vendor-disabled-1",
        credential_reference: "vault://ref/disabled",
      }),
    );
    expect(disabled.decision?.reason_code).toBe("USER_NOT_ACTIVE");
    expect(disabled.command).toBeNull();

    const enrollment = h.state.enrollments.get(hashOpaqueReference("vault://ref/active"));
    enrollment.status = "REVOKED";
    const revoked = await ingestEvent(
      DEVICE,
      input({ event_id: "evt_revoked_1", vendor_event_reference: "vendor-revoked-1" }),
    );
    expect(revoked.decision?.reason_code).toBe("ENROLLMENT_NOT_ACTIVE");
  });

  it("denies an event whose gate does not match the device assignment", async () => {
    const result = await ingestEvent(
      DEVICE,
      input({ gate_code: "BIO-SIM", event_id: "evt_mismatch_1" }),
    );
    expect(result.decision?.outcome).toBe("DENIED");
    expect(result.decision?.reason_code).toBe("DEVICE_GATE_MISMATCH");
    expect(result.command).toBeNull();
  });

  it("rejects an unknown gate with a 422 UNKNOWN_GATE error", async () => {
    await expect(
      ingestEvent(DEVICE, input({ gate_code: "BIO-DOES-NOT-EXIST" })),
    ).rejects.toMatchObject({ status: 422, code: "UNKNOWN_GATE" });
    expect(h.state.events).toHaveLength(0);
  });

  it("is idempotent for duplicate event ids and duplicate device vendor references", async () => {
    const first = await ingestEvent(DEVICE, input());
    const second = await ingestEvent(DEVICE, input());
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.event.event_id).toBe(first.event.event_id);
    expect(second.decision?.id).toBe(first.decision?.id);
    expect(second.command?.id).toBe(first.command?.id);
    expect(h.state.events).toHaveLength(1);
    expect(h.state.decisions).toHaveLength(1);
    expect(h.state.commands).toHaveLength(1);

    const third = await ingestEvent(
      DEVICE,
      input({ event_id: "evt_00000002" }),
    );
    expect(third.duplicate).toBe(true);
    expect(h.state.events).toHaveLength(1);
  });

  it("rejects reuse of an event_id from another device with 409 EVENT_ID_CONFLICT", async () => {
    await ingestEvent(DEVICE, input());
    await expect(
      ingestEvent(DEVICE_2, input({ vendor_event_reference: "vendor-other" })),
    ).rejects.toMatchObject({ status: 409, code: "EVENT_ID_CONFLICT" });
  });

  it("records controller failure without physical proof and without throwing", async () => {
    h.state.controllerMode = "fail";
    const result = await ingestEvent(DEVICE, input());
    expect(result.decision?.outcome).toBe("AUTHORIZED");
    expect(result.command?.status).toBe("FAILED");
    expect(result.command?.physical_proof).toBe(false);
    expect(result.command?.error_code).toBe("SIMULATED_CONTROLLER_FAILURE");
  });

  it("ingests batches with counts for accepted and duplicates", async () => {
    const batch = await ingestBatch(DEVICE, [
      input(),
      input(),
      input({ event_id: "evt_00000003", vendor_event_reference: "vendor-3", verification_result: "NO_MATCH" }),
    ]);
    expect(batch.accepted).toBe(2);
    expect(batch.duplicates).toBe(1);
    expect(batch.results).toHaveLength(3);
    expect(h.state.events).toHaveLength(2);
  });

  it("stores heartbeats with metrics metadata for a device", async () => {
    const health = await recordHeartbeat(DEVICE, {
      status: "ONLINE",
      queue_depth: 2,
      latency_ms: 15,
      uptime_seconds: 3600,
      metrics: { queue_mode: "durable" },
    });
    expect(health.device_id).toBe("dev-1");
    expect(health.status).toBe("ONLINE");
    expect(health.queue_depth).toBe(2);
    expect(health.metrics).toEqual({ queue_mode: "durable" });
    expect(h.state.health).toHaveLength(1);
    expect(h.state.audits).toHaveLength(1);
  });
});
