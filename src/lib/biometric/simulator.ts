/**
 * Hardware-free terminal/gateway simulator used by tests.
 *
 * It mirrors the failure modes the real Rust gateway must handle: offline
 * backend, ordered retry queue, duplicate delivery and concurrent devices.
 * It is intentionally not imported by production routes.
 */

import type {
  BiometricEventInput,
  BiometricGate,
  BiometricVerificationResult,
} from "./contracts/types";
import { hashOpaqueReference } from "./crypto";
import {
  evaluateBiometricAuthorization,
  type PolicyDevice,
  type PolicyEnrollment,
  type PolicyUser,
} from "./authorization";

export interface QueuedDelivery {
  event: BiometricEventInput;
  attempts: number;
}

export class DurableDeliveryQueue {
  private items: QueuedDelivery[] = [];

  enqueue(event: BiometricEventInput): void {
    const duplicate = this.items.some(
      (item) =>
        item.event.event_id === event.event_id &&
        item.event.vendor_event_reference === event.vendor_event_reference,
    );
    if (!duplicate) this.items.push({ event, attempts: 0 });
  }

  size(): number {
    return this.items.length;
  }

  peek(): QueuedDelivery | null {
    return this.items.length > 0 ? this.items[0] : null;
  }

  markAttempt(): void {
    if (this.items.length > 0) this.items[0].attempts += 1;
  }

  ack(): void {
    this.items.shift();
  }

  /**
   * Deliver in FIFO order. A transport error leaves the item at the head for
   * a later retry; a duplicate/conflict or success acknowledges it so it can
   * never wedge the queue.
   */
  async flush(
    transport: (event: BiometricEventInput) => Promise<"accepted" | "duplicate">,
    maxDeliveries = 100,
  ): Promise<{ delivered: number; remaining: number }> {
    let delivered = 0;
    while (this.items.length > 0 && delivered < maxDeliveries) {
      const head = this.items[0];
      this.markAttempt();
      try {
        await transport(head.event);
        this.ack();
        delivered += 1;
      } catch {
        // Offline/backend error: keep the head for the next flush.
        break;
      }
    }
    return { delivered, remaining: this.items.length };
  }
}

export interface SimulatedLedgerDeps {
  gates: Map<string, BiometricGate>;
  devices: Map<string, PolicyDevice & { gate_id: string | null }>;
  enrollmentsByHash: Map<string, PolicyEnrollment & { user_id: string }>;
  users: Map<string, PolicyUser>;
  now?: () => Date;
}

export interface SimulatedLedgerResult {
  status: "accepted" | "duplicate";
  decision?: ReturnType<typeof evaluateBiometricAuthorization>;
}

/**
 * In-memory mirror of the server's idempotent event processor. Used to test
 * policy, duplicate suppression and concurrent devices deterministically.
 */
export class SimulatedBiometricLedger {
  private readonly eventIds = new Set<string>();
  private readonly vendorRefs = new Set<string>();
  readonly decisions: Array<{ event_id: string; outcome: string; reason_code: string }> = [];

  constructor(private readonly deps: SimulatedLedgerDeps) {}

  process(deviceId: string, event: BiometricEventInput): SimulatedLedgerResult {
    const vendorKey = `${deviceId}:${event.vendor_event_reference}`;
    if (this.eventIds.has(event.event_id) || this.vendorRefs.has(vendorKey)) {
      return { status: "duplicate" };
    }
    this.eventIds.add(event.event_id);
    this.vendorRefs.add(vendorKey);

    const gate = this.deps.gates.get(event.gate_code);
    const device = this.deps.devices.get(deviceId);
    if (!gate || !device) {
      const decision = {
        outcome: "DENIED" as const,
        reason_code: !device ? "UNKNOWN_DEVICE" : "UNKNOWN_GATE",
        reason_detail: "Simulated lookup failed.",
        policy_snapshot: {},
      };
      this.decisions.push({ event_id: event.event_id, ...decision });
      return { status: "accepted", decision };
    }

    const credentialHash = event.credential_reference
      ? hashOpaqueReference(event.credential_reference)
      : null;
    const enrollment = credentialHash
      ? this.deps.enrollmentsByHash.get(credentialHash) ?? null
      : null;
    const user = enrollment ? this.deps.users.get(enrollment.user_id) ?? null : null;
    const decision = evaluateBiometricAuthorization({
      gate: {
        id: gate.id,
        is_active: gate.is_active,
        allow_directions: gate.allow_directions,
        required_confidence: gate.required_confidence,
        review_required: gate.review_required,
        policy: gate.policy,
      },
      device,
      event: {
        event_type: event.event_type,
        verification_result: (event.verification_result ?? null) as BiometricVerificationResult | null,
        confidence: event.confidence ?? null,
        direction: event.direction ?? null,
        credential_reference_hash: credentialHash,
      },
      enrollment,
      user,
      now: this.deps.now ? this.deps.now() : new Date(),
    });
    this.decisions.push({
      event_id: event.event_id,
      outcome: decision.outcome,
      reason_code: decision.reason_code,
    });
    return { status: "accepted", decision };
  }
}
