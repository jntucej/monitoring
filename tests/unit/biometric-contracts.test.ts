import { describe, it, expect } from "vitest";
import {
  FORBIDDEN_BIOMETRIC_KEYS,
  ingestEventSchema,
  ingestBatchSchema,
  createEnrollmentSchema,
  heartbeatSchema,
  commandAckSchema,
  createDeviceSchema,
} from "@/lib/biometric/contracts/schemas";

const BASE_EVENT = {
  event_id: "evt_00000001",
  vendor_event_reference: "vendor-ref-1",
  gate_code: "BIO-NORTH",
  event_type: "VERIFICATION",
  verification_result: "MATCH",
  credential_type: "FINGERPRINT",
  credential_reference: "vault://opaque/ref/1",
  confidence: 0.94,
  direction: "IN",
  captured_at: "2026-12-31T10:00:00.000Z",
};

describe("biometric strict contracts", () => {
  it("accepts a valid event and defaults nothing unsafe", () => {
    const parsed = ingestEventSchema.safeParse(BASE_EVENT);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.event_id).toBe("evt_00000001");
      expect(parsed.data.metadata).toBeUndefined();
    }
  });

  it("rejects unknown top-level fields and raw biometric material", () => {
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, extra: true }).success).toBe(false);
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, template: "raw-bytes" }).success).toBe(false);
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, image_base64: "AAAA" }).success).toBe(false);
    expect(
      ingestEventSchema.safeParse({ ...BASE_EVENT, metadata: { biometric_template: "x" } }).success,
    ).toBe(false);
    expect(
      ingestEventSchema.safeParse({ ...BASE_EVENT, metadata: { face_data: "x" } }).success,
    ).toBe(false);
  });

  it("rejects data:/base64 credential references as raw payloads", () => {
    expect(
      ingestEventSchema.safeParse({
        ...BASE_EVENT,
        credential_reference: "data:image/png;base64,AAAA",
      }).success,
    ).toBe(false);
    expect(
      ingestEventSchema.safeParse({
        ...BASE_EVENT,
        credential_reference: "this-is-base64-encoded-template",
      }).success,
    ).toBe(false);
  });

  it("rejects invalid confidence, direction and captured_at", () => {
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, confidence: 1.2 }).success).toBe(false);
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, confidence: -0.1 }).success).toBe(false);
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, direction: "SIDEWAYS" }).success).toBe(false);
    expect(ingestEventSchema.safeParse({ ...BASE_EVENT, captured_at: "yesterday" }).success).toBe(false);
  });

  it("enforces batch bounds", () => {
    expect(ingestBatchSchema.safeParse({ events: [] }).success).toBe(false);
    expect(ingestBatchSchema.safeParse({ events: [BASE_EVENT] }).success).toBe(true);
    const tooMany = Array.from({ length: 101 }, (_, i) => ({
      ...BASE_EVENT,
      event_id: `evt_${String(i).padStart(8, "0")}`,
    }));
    expect(ingestBatchSchema.safeParse({ events: tooMany }).success).toBe(false);
  });

  it("rejects forbidden keys in health, command ack, enrollment and device metadata", () => {
    expect(
      heartbeatSchema.safeParse({ status: "ONLINE", metrics: { embedding: "x" } }).success,
    ).toBe(false);
    expect(
      commandAckSchema.safeParse({
        command_id: "00000000-0000-4000-8000-000000000001",
        status: "ACKNOWLEDGED",
        metrics: { image: "x" },
      }).success,
    ).toBe(false);
    expect(
      createEnrollmentSchema.safeParse({
        user_id: "00000000-0000-4000-8000-000000000001",
        credential_type: "FACE",
        credential_reference: "vault://opaque/ref/2",
        metadata: { raw_template: "x" },
      }).success,
    ).toBe(false);
    expect(
      createDeviceSchema.safeParse({
        name: "Terminal",
        metadata: { fingerprint: "x" },
      }).success,
    ).toBe(false);
  });

  it("publishes a forbidden-key list covering raw biometric forms", () => {
    expect(FORBIDDEN_BIOMETRIC_KEYS).toContain("template");
    expect(FORBIDDEN_BIOMETRIC_KEYS).toContain("image_base64");
    expect(FORBIDDEN_BIOMETRIC_KEYS).toContain("embedding");
  });
});
