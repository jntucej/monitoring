import { z } from "zod";
import {
  BIOMETRIC_COMMAND_STATUSES,
  BIOMETRIC_CONTROLLER_TYPES,
  BIOMETRIC_CREDENTIAL_TYPES,
  BIOMETRIC_DEVICE_PROTOCOLS,
  BIOMETRIC_DEVICE_STATUSES,
  BIOMETRIC_DIRECTIONS,
  BIOMETRIC_EVENT_TYPES,
  BIOMETRIC_HEALTH_STATUSES,
  BIOMETRIC_VERIFICATION_RESULTS,
} from "./types";
import { UBDA_CAPABILITIES, UBDA_MODALITIES } from "../ubda";

const ubdaModalities = z.enum(UBDA_MODALITIES);
const ubdaCapabilities = z.enum(UBDA_CAPABILITIES);
const protocolEnum = z.enum(BIOMETRIC_DEVICE_PROTOCOLS);
const safeEndpointRef = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._:-]+$/, "Endpoint ref must be an opaque identifier, not a URL")
  .refine((v) => !v.includes("://"), {
    message: "Endpoint ref must be an opaque identifier, not a URL",
  });

const isoDateTime = z.string().datetime({ offset: true });
const uuid = z.string().uuid();
const safeMetadata = z
  .record(z.string(), z.union([z.string().max(512), z.number(), z.boolean()]))
  .optional()
  .nullable();

/** Keys that would imply raw biometric material must never enter the module. */
export const FORBIDDEN_BIOMETRIC_KEYS = [
  "template",
  "raw_template",
  "biometric_template",
  "image",
  "image_base64",
  "frame",
  "embedding",
  "fingerprint",
  "face_data",
  "iris_data",
  "palm_data",
] as const;

function hasForbiddenKey(value: unknown, path = ""): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = hasForbiddenKey(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (FORBIDDEN_BIOMETRIC_KEYS.some((forbidden) => lower.includes(forbidden))) {
        return path ? `${path}.${key}` : key;
      }
      const hit = hasForbiddenKey(child, path ? `${path}.${key}` : key);
      if (hit) return hit;
    }
  }
  return null;
}

const opaqueReference = z
  .string()
  .min(6)
  .max(512)
  .refine((value) => !/^data:/i.test(value) && !/base64/i.test(value), {
    message: "Raw biometric/template payloads are not accepted; supply an opaque credential reference.",
  });

export const deviceCodeSchema = z
  .string()
  .min(3)
  .max(80)
  .regex(/^[A-Za-z0-9._:-]+$/, "Device code may only contain letters, digits, . _ : -");

export const createDeviceSchema = z
  .object({
    device_code: deviceCodeSchema.optional(),
    name: z.string().min(1).max(120),
    vendor: z.string().min(1).max(120).optional().nullable(),
    model: z.string().min(1).max(120).optional().nullable(),
    serial_number: z.string().min(1).max(160).optional().nullable(),
    firmware_version: z.string().min(1).max(120).optional().nullable(),
    gate_id: uuid.optional().nullable(),
    status: z.enum(BIOMETRIC_DEVICE_STATUSES).optional(),
    protocol: protocolEnum.optional().nullable(),
    adapter_id: z.string().min(3).max(120).optional().nullable(),
    modalities: z.array(ubdaModalities).min(1).max(6).optional().nullable(),
    capabilities: z.array(ubdaCapabilities).min(1).max(30).optional().nullable(),
    endpoint_ref: safeEndpointRef.optional().nullable(),
    simulated: z.boolean().optional(),
    metadata: safeMetadata,
  })
  .strict()
  .superRefine((v, ctx) => {
    const hit = hasForbiddenKey(v.metadata);
    if (hit) {
      ctx.addIssue({ code: "custom", path: ["metadata", hit], message: "Unsafe biometric metadata field rejected." });
    }
    // ONVIF devices may only advertise discovery capability, never biometric verification.
    if (v.protocol === "ONVIF" && v.capabilities?.some((c) => c.endsWith("_VERIFICATION"))) {
      ctx.addIssue({
        code: "custom",
        path: ["capabilities"],
        message: "ONVIF devices cannot advertise biometric verification capabilities.",
      });
    }
  });

export const updateDeviceSchema = z
  .object({
    device_id: uuid,
    name: z.string().min(1).max(120).optional(),
    gate_id: uuid.optional().nullable(),
    status: z.enum(BIOMETRIC_DEVICE_STATUSES).optional(),
    firmware_version: z.string().min(1).max(120).optional().nullable(),
    protocol: protocolEnum.optional().nullable(),
    adapter_id: z.string().min(3).max(120).optional().nullable(),
    modalities: z.array(ubdaModalities).min(1).max(6).optional().nullable(),
    capabilities: z.array(ubdaCapabilities).min(1).max(30).optional().nullable(),
    endpoint_ref: safeEndpointRef.optional().nullable(),
    simulated: z.boolean().optional(),
    rotate_credential: z.boolean().optional(),
  })
  .strict();

export const createGateSchema = z
  .object({
    gate_code: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[A-Za-z0-9._:-]+$/, "Gate code may only contain letters, digits, . _ : -"),
    name: z.string().min(1).max(120),
    canonical_gate_id: uuid.optional().nullable(),
    controller_type: z.enum(BIOMETRIC_CONTROLLER_TYPES).optional(),
    required_confidence: z.number().min(0).max(1).optional(),
    allow_directions: z.array(z.enum(BIOMETRIC_DIRECTIONS)).min(1).max(3).optional(),
    review_required: z.boolean().optional(),
    is_active: z.boolean().optional(),
    policy: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const updateGateSchema = z
  .object({
    gate_id: uuid,
    name: z.string().min(1).max(120).optional(),
    canonical_gate_id: uuid.optional().nullable(),
    controller_type: z.enum(BIOMETRIC_CONTROLLER_TYPES).optional(),
    required_confidence: z.number().min(0).max(1).optional(),
    allow_directions: z.array(z.enum(BIOMETRIC_DIRECTIONS)).min(1).max(3).optional(),
    review_required: z.boolean().optional(),
    is_active: z.boolean().optional(),
    policy: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export const createEnrollmentSchema = z
  .object({
    user_id: uuid,
    gate_id: uuid.optional().nullable(),
    credential_type: z.enum(BIOMETRIC_CREDENTIAL_TYPES),
    /** Opaque reference only; hashed before storage and never persisted or logged raw. */
    credential_reference: opaqueReference,
    expires_at: isoDateTime.optional().nullable(),
    metadata: safeMetadata,
  })
  .strict()
  .refine((v) => !hasForbiddenKey(v.metadata), { message: "Unsafe biometric metadata field rejected." });

export const revokeEnrollmentSchema = z
  .object({
    enrollment_id: uuid,
    reason: z.string().min(1).max(500).optional(),
  })
  .strict();

export const ingestEventSchema = z
  .object({
    event_id: z
      .string()
      .min(8)
      .max(128)
      .regex(/^[A-Za-z0-9._:-]+$/, "event_id has an invalid format"),
    vendor_event_reference: z.string().min(1).max(200),
    gate_code: z.string().min(2).max(80),
    event_type: z.enum(BIOMETRIC_EVENT_TYPES).default("VERIFICATION"),
    verification_result: z.enum(BIOMETRIC_VERIFICATION_RESULTS).optional().nullable(),
    credential_type: z.enum(BIOMETRIC_CREDENTIAL_TYPES).optional().nullable(),
    credential_reference: opaqueReference.optional().nullable(),
    confidence: z.number().min(0).max(1).optional().nullable(),
    direction: z.enum(BIOMETRIC_DIRECTIONS).optional().nullable(),
    sequence_number: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional().nullable(),
    captured_at: isoDateTime,
    metadata: safeMetadata,
  })
  .strict()
  .superRefine((value, ctx) => {
    const hit = hasForbiddenKey(value.metadata);
    if (hit) {
      ctx.addIssue({
        code: "custom",
        path: ["metadata", hit],
        message: "Raw biometric template/image/embedding fields are not accepted.",
      });
    }
  });

export const ingestBatchSchema = z
  .object({
    events: z.array(ingestEventSchema).min(1).max(100),
  })
  .strict();

export const heartbeatSchema = z
  .object({
    reported_at: isoDateTime.optional().nullable(),
    status: z.enum(BIOMETRIC_HEALTH_STATUSES),
    latency_ms: z.number().int().min(0).max(600_000).optional().nullable(),
    uptime_seconds: z.number().int().min(0).optional().nullable(),
    queue_depth: z.number().int().min(0).max(1_000_000).optional().nullable(),
    firmware_version: z.string().min(1).max(120).optional().nullable(),
    metrics: safeMetadata,
    message: z.string().max(500).optional().nullable(),
  })
  .strict()
  .refine((v) => !hasForbiddenKey(v.metrics), { message: "Unsafe health metric field rejected." });

export const commandAckSchema = z
  .object({
    command_id: uuid,
    status: z.enum(["ACKNOWLEDGED", "FAILED", "REJECTED"]),
    occurred_at: isoDateTime.optional().nullable(),
    error_code: z.string().min(1).max(120).optional().nullable(),
    error_message: z.string().max(500).optional().nullable(),
    metrics: safeMetadata,
  })
  .strict()
  .refine((v) => !hasForbiddenKey(v.metrics), { message: "Unsafe command ack field rejected." });

export const listEventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  device_id: uuid.optional(),
  gate_id: uuid.optional(),
  outcome: z.enum(["AUTHORIZED", "DENIED", "REVIEW"]).optional(),
  since: isoDateTime.optional(),
});

export const listDevicesQuerySchema = z.object({
  status: z.enum(BIOMETRIC_DEVICE_STATUSES).optional(),
  gate_id: uuid.optional(),
});

export const listCommandsQuerySchema = z.object({
  status: z.enum(BIOMETRIC_COMMAND_STATUSES).optional(),
  gate_id: uuid.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const listEnrollmentsQuerySchema = z.object({
  user_id: uuid.optional(),
  gate_id: uuid.optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "REVOKED", "EXPIRED"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;
export type CreateGateInput = z.infer<typeof createGateSchema>;
export type UpdateGateInput = z.infer<typeof updateGateSchema>;
export type CreateEnrollmentInput = z.infer<typeof createEnrollmentSchema>;
export type IngestEventInput = z.infer<typeof ingestEventSchema>;
export type HeartbeatInput = z.infer<typeof heartbeatSchema>;
export type CommandAckInput = z.infer<typeof commandAckSchema>;
