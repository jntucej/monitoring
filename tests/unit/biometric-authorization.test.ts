import { describe, it, expect } from "vitest";
import {
  evaluateBiometricAuthorization,
  type AuthorizationInput,
} from "@/lib/biometric/authorization";
import {
  ManualGateController,
  SimulatedGateController,
  createGateController,
} from "@/lib/biometric/controller";
import { hashOpaqueReference } from "@/lib/biometric/crypto";
import {
  DurableDeliveryQueue,
  SimulatedBiometricLedger,
} from "@/lib/biometric/simulator";
import type { BiometricEventInput, BiometricGate } from "@/lib/biometric/contracts/types";

const NOW = new Date("2026-12-31T10:00:00.000Z");
const HASH = hashOpaqueReference("vault://opaque/ref/1");

function baseInput(overrides: Partial<AuthorizationInput> = {}): AuthorizationInput {
  return {
    gate: {
      id: "gate-1",
      is_active: true,
      allow_directions: ["IN", "OUT"],
      required_confidence: 0.85,
      review_required: false,
      policy: {},
    },
    device: { id: "dev-1", status: "ACTIVE", gate_id: "gate-1" },
    event: {
      event_type: "VERIFICATION",
      verification_result: "MATCH",
      confidence: 0.94,
      direction: "IN",
      credential_reference_hash: HASH,
    },
    enrollment: {
      id: "enr-1",
      status: "ACTIVE",
      gate_id: "gate-1",
      expires_at: null,
    },
    user: { id: "usr-1", status: "ACTIVE", role: "student" },
    now: NOW,
    ...overrides,
  };
}

describe("server-side biometric authorization policy", () => {
  it("authorizes a fully valid match", () => {
    const result = evaluateBiometricAuthorization(baseInput());
    expect(result.outcome).toBe("AUTHORIZED");
    expect(result.reason_code).toBe("POLICY_AUTHORIZED");
    expect(result.policy_snapshot.authority).toBeUndefined();
    expect(result.policy_snapshot.gate_id).toBe("gate-1");
  });

  it("denies a terminal-reported NO_MATCH / ERROR even with a credential reference", () => {
    for (const verification_result of ["NO_MATCH", "ERROR"] as const) {
      const result = evaluateBiometricAuthorization(
        baseInput({
          event: { ...baseInput().event, verification_result },
        }),
      );
      expect(result.outcome).toBe("DENIED");
      expect(["BIOMETRIC_NO_MATCH", "BIOMETRIC_ERROR"]).toContain(result.reason_code);
    }
  });

  it("denies low confidence and invalid confidence", () => {
    expect(
      evaluateBiometricAuthorization(
        baseInput({ event: { ...baseInput().event, confidence: 0.5 } }),
      ).reason_code,
    ).toBe("LOW_CONFIDENCE");
    expect(
      evaluateBiometricAuthorization(
        baseInput({ event: { ...baseInput().event, confidence: null } }),
      ).reason_code,
    ).toBe("CONFIDENCE_INVALID");
  });

  it("denies unknown, disabled and missing canonical users", () => {
    expect(evaluateBiometricAuthorization(baseInput({ user: null })).reason_code).toBe(
      "UNKNOWN_USER",
    );
    for (const status of ["INACTIVE", "SUSPENDED", "DISABLED"]) {
      const result = evaluateBiometricAuthorization(
        baseInput({ user: { id: "usr-1", status, role: "student" } }),
      );
      expect(result.outcome).toBe("DENIED");
      expect(result.reason_code).toBe("USER_NOT_ACTIVE");
    }
  });

  it("denies inactive device, device/gate mismatch and inactive gate", () => {
    expect(
      evaluateBiometricAuthorization(
        baseInput({ device: { id: "dev-1", status: "DISABLED", gate_id: "gate-1" } }),
      ).reason_code,
    ).toBe("DEVICE_NOT_ACTIVE");
    expect(
      evaluateBiometricAuthorization(
        baseInput({ device: { id: "dev-1", status: "ACTIVE", gate_id: "gate-2" } }),
      ).reason_code,
    ).toBe("DEVICE_GATE_MISMATCH");
    expect(
      evaluateBiometricAuthorization(
        baseInput({ device: { id: "dev-1", status: "ACTIVE", gate_id: null } }),
      ).reason_code,
    ).toBe("DEVICE_GATE_MISMATCH");
    expect(
      evaluateBiometricAuthorization(
        baseInput({
          gate: { ...baseInput().gate, is_active: false },
        }),
      ).reason_code,
    ).toBe("GATE_INACTIVE");
  });

  it("denies missing/not-allowed direction and enrollment mismatches", () => {
    expect(
      evaluateBiometricAuthorization(
        baseInput({ event: { ...baseInput().event, direction: null } }),
      ).reason_code,
    ).toBe("DIRECTION_REQUIRED");
    expect(
      evaluateBiometricAuthorization(
        baseInput({
          gate: { ...baseInput().gate, allow_directions: ["OUT"] },
        }),
      ).reason_code,
    ).toBe("DIRECTION_NOT_ALLOWED");
    expect(
      evaluateBiometricAuthorization(
        baseInput({ event: { ...baseInput().event, credential_reference_hash: null } }),
      ).reason_code,
    ).toBe("NO_CREDENTIAL_REFERENCE");
    expect(evaluateBiometricAuthorization(baseInput({ enrollment: null })).reason_code).toBe(
      "ENROLLMENT_NOT_FOUND",
    );
    expect(
      evaluateBiometricAuthorization(
        baseInput({
          enrollment: { id: "enr-1", status: "REVOKED", gate_id: "gate-1", expires_at: null },
        }),
      ).reason_code,
    ).toBe("ENROLLMENT_NOT_ACTIVE");
    expect(
      evaluateBiometricAuthorization(
        baseInput({
          enrollment: { id: "enr-1", status: "ACTIVE", gate_id: "gate-2", expires_at: null },
        }),
      ).reason_code,
    ).toBe("ENROLLMENT_GATE_MISMATCH");
    expect(
      evaluateBiometricAuthorization(
        baseInput({
          enrollment: {
            id: "enr-1",
            status: "ACTIVE",
            gate_id: "gate-1",
            expires_at: "2026-12-31T09:59:59.000Z",
          },
        }),
      ).reason_code,
    ).toBe("ENROLLMENT_EXPIRED");
  });

  it("requires review when configured and enforces role policy", () => {
    const review = evaluateBiometricAuthorization(
      baseInput({ gate: { ...baseInput().gate, review_required: true } }),
    );
    expect(review.outcome).toBe("REVIEW");
    expect(review.reason_code).toBe("MANUAL_REVIEW_REQUIRED");

    const roleDenied = evaluateBiometricAuthorization(
      baseInput({ gate: { ...baseInput().gate, policy: { allowed_roles: ["staff"] } } }),
    );
    expect(roleDenied.outcome).toBe("DENIED");
    expect(roleDenied.reason_code).toBe("ROLE_NOT_ALLOWED");

    const roleAllowed = evaluateBiometricAuthorization(
      baseInput({
        gate: { ...baseInput().gate, policy: { allowed_roles: ["student", "staff"] } },
      }),
    );
    expect(roleAllowed.outcome).toBe("AUTHORIZED");
  });

  it("never authorizes a non-verification event", () => {
    for (const event_type of ["HEARTBEAT", "CONTROLLER_ACK", "TAMPER", "DOOR_STATE"]) {
      const result = evaluateBiometricAuthorization(
        baseInput({ event: { ...baseInput().event, event_type } }),
      );
      expect(result.outcome).toBe("DENIED");
      expect(result.reason_code).toBe("UNSUPPORTED_EVENT_TYPE");
    }
  });
});

describe("controller abstraction", () => {
  const command = {
    id: "cmd-1",
    gateId: "gate-1",
    deviceId: "dev-1",
    decisionId: "dec-1",
    commandType: "UNLOCK" as const,
    idempotencyKey: "unlock:evt-1",
    requestedAt: NOW.toISOString(),
  };

  it("manual controller queues without physical proof", async () => {
    const result = await new ManualGateController().execute(command);
    expect(result).toEqual({ status: "QUEUED", physicalProof: false });
  });

  it("simulated controller acknowledges or fails without claiming physical proof", async () => {
    const ok = await new SimulatedGateController().execute(command);
    expect(ok.status).toBe("ACKNOWLEDGED");
    expect(ok.physicalProof).toBe(false);

    const failed = await new SimulatedGateController({ failures: 1 }).execute(command);
    expect(failed.status).toBe("FAILED");
    expect(failed.physicalProof).toBe(false);
    expect(failed.errorCode).toBe("SIMULATED_CONTROLLER_FAILURE");
  });

  it("factory defaults to manual, never a hardware adapter", () => {
    expect(createGateController("manual").type).toBe("manual");
    expect(createGateController("simulated").type).toBe("simulated");
  });
});

describe("simulated terminal scenarios", () => {
  const gate: BiometricGate = {
    id: "gate-1",
    gate_code: "BIO-NORTH",
    name: "North gate",
    canonical_gate_id: null,
    controller_type: "simulated",
    required_confidence: 0.85,
    allow_directions: ["IN", "OUT"],
    review_required: false,
    is_active: true,
    policy: {},
    created_at: NOW.toISOString(),
    updated_at: NOW.toISOString(),
  };

  function makeEnv() {
    const gates = new Map([[gate.gate_code, gate]]);
    const devices = new Map<string, { id: string; status: string; gate_id: string | null }>([
      ["dev-1", { id: "dev-1", status: "ACTIVE", gate_id: "gate-1" }],
      ["dev-2", { id: "dev-2", status: "ACTIVE", gate_id: "gate-1" }],
      ["dev-disabled", { id: "dev-disabled", status: "DISABLED", gate_id: "gate-1" }],
      ["dev-other-gate", { id: "dev-other-gate", status: "ACTIVE", gate_id: "gate-2" }],
    ]);
    const enrollmentsByHash = new Map([
      [hashOpaqueReference("ref-active"), { id: "enr-1", status: "ACTIVE", gate_id: "gate-1", expires_at: null, user_id: "u-active" }],
      [hashOpaqueReference("ref-disabled"), { id: "enr-2", status: "ACTIVE", gate_id: "gate-1", expires_at: null, user_id: "u-disabled" }],
      [hashOpaqueReference("ref-revoked"), { id: "enr-3", status: "REVOKED", gate_id: "gate-1", expires_at: null, user_id: "u-active" }],
    ]);
    const users = new Map([
      ["u-active", { id: "u-active", status: "ACTIVE", role: "student" }],
      ["u-disabled", { id: "u-disabled", status: "DISABLED", role: "student" }],
    ]);
    return { gates, devices, enrollmentsByHash, users };
  }

  function event(overrides: Partial<BiometricEventInput> = {}): BiometricEventInput {
    return {
      event_id: "evt_00000001",
      vendor_event_reference: "vendor-1",
      gate_code: "BIO-NORTH",
      event_type: "VERIFICATION",
      verification_result: "MATCH",
      credential_type: "FINGERPRINT",
      credential_reference: "ref-active",
      confidence: 0.95,
      direction: "IN",
      captured_at: NOW.toISOString(),
      ...overrides,
    };
  }

  it("processes success, no-match failure, unknown/disabled user and unauthorized gate", () => {
    const env = makeEnv();
    const ledger = new SimulatedBiometricLedger({ ...env, now: () => NOW });

    expect(ledger.process("dev-1", event()).decision?.outcome).toBe("AUTHORIZED");
    expect(
      ledger.process("dev-1", event({ event_id: "evt_00000002", vendor_event_reference: "v2", verification_result: "NO_MATCH" }))
        .decision?.reason_code,
    ).toBe("BIOMETRIC_NO_MATCH");
    expect(
      ledger.process("dev-1", event({ event_id: "evt_00000003", vendor_event_reference: "v3", credential_reference: "unknown-ref" }))
        .decision?.reason_code,
    ).toBe("ENROLLMENT_NOT_FOUND");
    expect(
      ledger.process("dev-1", event({ event_id: "evt_00000004", vendor_event_reference: "v4", credential_reference: "ref-disabled" }))
        .decision?.reason_code,
    ).toBe("USER_NOT_ACTIVE");
    expect(
      ledger.process("dev-1", event({ event_id: "evt_00000005", vendor_event_reference: "v5", credential_reference: "ref-revoked" }))
        .decision?.reason_code,
    ).toBe("ENROLLMENT_NOT_ACTIVE");
    expect(
      ledger.process("dev-other-gate", event({ event_id: "evt_00000006", vendor_event_reference: "v6" }))
        .decision?.reason_code,
    ).toBe("DEVICE_GATE_MISMATCH");
    expect(
      ledger.process("dev-disabled", event({ event_id: "evt_00000007", vendor_event_reference: "v7" }))
        .decision?.reason_code,
    ).toBe("DEVICE_NOT_ACTIVE");
  });

  it("suppresses duplicate event ids and per-device vendor references", () => {
    const env = makeEnv();
    const ledger = new SimulatedBiometricLedger({ ...env, now: () => NOW });
    expect(ledger.process("dev-1", event()).status).toBe("accepted");
    expect(ledger.process("dev-1", event()).status).toBe("duplicate");
    // Same vendor reference on the same device is duplicate even with a new event id.
    expect(
      ledger.process("dev-1", event({ event_id: "evt_00000002" })).status,
    ).toBe("duplicate");
    // Another device may reuse a local vendor reference.
    expect(
      ledger.process("dev-2", event({ event_id: "evt_same_vendor_ref" })).status,
    ).toBe("accepted");
  });

  it("handles concurrent devices sharing the ledger", async () => {
    const env = makeEnv();
    const ledger = new SimulatedBiometricLedger({ ...env, now: () => NOW });
    const results = await Promise.all(
      ["dev-1", "dev-2", "dev-1", "dev-2"].map((deviceId, index) =>
        Promise.resolve().then(() =>
          ledger.process(deviceId, event({
            event_id: `evt_concurrent_${index}`,
            vendor_event_reference: `vendor-concurrent-${index}`,
          })),
        ),
      ),
    );
    // Each (device, vendor ref) pair is unique here; all accepted exactly once.
    expect(results.every((r) => r.status === "accepted")).toBe(true);
    expect(ledger.decisions).toHaveLength(4);
  });

  it("reinforces the durable queue on an offline backend", async () => {
    const queue = new DurableDeliveryQueue();
    queue.enqueue(event());
    queue.enqueue(event({ event_id: "evt_00000002", vendor_event_reference: "vendor-2" }));
    let offline = true;
    const first = await queue.flush(async () => {
      if (offline) throw new Error("backend offline");
      return "accepted";
    });
    expect(first).toEqual({ delivered: 0, remaining: 2 });

    offline = false;
    const second = await queue.flush(async () => "accepted");
    expect(second).toEqual({ delivered: 2, remaining: 0 });
    expect(queue.size()).toBe(0);
  });

  it("queues in FIFO order and retries the head without skipping", async () => {
    const queue = new DurableDeliveryQueue();
    queue.enqueue(event({ event_id: "evt_00000001" }));
    queue.enqueue(event({ event_id: "evt_00000002", vendor_event_reference: "vendor-2" }));
    const seen: string[] = [];
    const firstFail = new Set(["evt_00000001"]);
    const first = await queue.flush(async (evt) => {
      seen.push(evt.event_id);
      if (firstFail.has(evt.event_id)) throw new Error("offline");
      return "accepted";
    });
    expect(first.remaining).toBe(2);
    expect(seen).toEqual(["evt_00000001"]);

    const second = await queue.flush(async (evt) => {
      seen.push(evt.event_id);
      return "accepted";
    });
    expect(seen).toEqual(["evt_00000001", "evt_00000001", "evt_00000002"]);
    expect(second.delivered).toBe(2);
    expect(second.remaining).toBe(0);
  });
});
