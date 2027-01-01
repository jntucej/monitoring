/**
 * CEJOS Universal Biometric Device Adapter (UBDA) — shared TypeScript layer.
 *
 * Pure contracts, capability allowlisting and the two simulated vendor
 * normalizers that mirror the Rust gateway adapters. No vendor SDK, socket,
 * process or raw biometric material is ever handled here.
 */

export const UBDA_PROTOCOLS = [
  "HTTP_REST",
  "WEBHOOK",
  "MQTT",
  "TCP",
  "USB_SERIAL",
  "VENDOR_SDK",
  "OSDP",
  "ONVIF",
] as const;
export type UbdaProtocol = (typeof UBDA_PROTOCOLS)[number];

export const UBDA_CAPABILITIES = [
  "FACE_VERIFICATION",
  "FINGERPRINT_VERIFICATION",
  "PALM_VERIFICATION",
  "IRIS_VERIFICATION",
  "CARD_VERIFICATION",
  "MULTI_FACTOR_VERIFICATION",
  "LIVENESS_RESULT",
  "ACCESS_REQUEST",
  "ACCESS_DECISION_CALLBACK",
  "DEVICE_HEALTH",
  "EVENT_PUSH",
  "EVENT_POLL",
  "OFFLINE_EVENT_BUFFER",
  "ENROLLMENT_REFERENCE",
  "DOOR_STATUS",
  "GATE_FEEDBACK",
  "CONFIDENCE_SCORE",
  "DIRECTION_DETECTION",
  "OFFLINE_BUFFERING",
  "EVENT_SEQUENCE",
  "TAMPER_REPORTING",
  "DOOR_STATE",
  "HEARTBEAT",
  "REMOTE_UNLOCK",
  "OSDP_SECURE_CHANNEL",
  "ONVIF_DISCOVERY",
] as const;
export type UbdaCapability = (typeof UBDA_CAPABILITIES)[number];

const BIOMETRIC_VERIFICATION_CAPABILITIES: ReadonlySet<UbdaCapability> = new Set([
  "FACE_VERIFICATION",
  "FINGERPRINT_VERIFICATION",
  "PALM_VERIFICATION",
  "IRIS_VERIFICATION",
]);

export const UBDA_MODALITIES = [
  "FACE",
  "FINGERPRINT",
  "PALM",
  "IRIS",
  "CARD",
  "MULTI_FACTOR",
  "UNKNOWN",
] as const;
export type UbdaModality = (typeof UBDA_MODALITIES)[number];

export interface UbdaDeviceDescriptor {
  device_code: string;
  vendor: string;
  model: string;
  firmware_version?: string | null;
  protocol: UbdaProtocol;
  endpoint_ref?: string | null;
  modalities: UbdaModality[];
  capabilities: string[];
}

export interface UbdaAdapterDescriptor {
  adapter_id: string;
  vendor: string;
  protocol: UbdaProtocol;
  adapter_version: string;
  supported_capabilities: UbdaCapability[];
}

export interface UbdaCapabilityPolicy {
  allowed_protocols: UbdaProtocol[];
  allowed_capabilities: UbdaCapability[];
  required_capabilities?: UbdaCapability[];
  max_payload_bytes: number;
  allow_remote_unlock: boolean;
  allow_network_discovery: boolean;
}

export interface UbdaNormalizationContext {
  device_code: string;
  gate_code: string;
  adapter_id: string;
  max_payload_bytes: number;
}

export interface UbdaRawObservation {
  payload: Uint8Array | string;
  topic?: string | null;
  source?: string | null;
  attributes?: Record<string, string>;
  received_at?: string;
}

export interface UbdaNormalizedEvent {
  event_id: string;
  vendor_event_reference: string;
  gate_code: string;
  event_type:
    | "VERIFICATION"
    | "HEARTBEAT"
    | "CONTROLLER_ACK"
    | "TAMPER"
    | "DOOR_STATE"
    | "ACCESS_REQUEST"
    | "GATE_FEEDBACK";
  verification_result: "MATCH" | "NO_MATCH" | "ERROR" | "LIVENESS_FAILED" | null;
  credential_type: UbdaModality | null;
  credential_reference: string | null;
  confidence: number | null;
  direction: "IN" | "OUT" | "UNKNOWN" | null;
  sequence_number: number | null;
  captured_at: string;
  metadata: Record<string, string | number | boolean>;
}

export interface UbdaNegotiationResult {
  compatible: boolean;
  agreed_capabilities: UbdaCapability[];
  issues: string[];
  policy_violations: string[];
}

export class UbdaContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UbdaContractError";
  }
}

const FORBIDDEN_BIOMETRIC_KEYS = [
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

const SAFE_SLUG = /^[A-Za-z0-9._:-]+$/;

export function isSafeSlug(value: string, min: number, max: number): boolean {
  return value.length >= min && value.length <= max && SAFE_SLUG.test(value);
}

export function parseUbdaProtocol(value: string): UbdaProtocol | null {
  const upper = value.trim().toUpperCase();
  if (upper === "HTTP" || upper === "REST") return "HTTP_REST";
  if (upper === "TCP_IP") return "TCP";
  if (upper === "SERIAL" || upper === "USB") return "USB_SERIAL";
  if (upper === "SDK") return "VENDOR_SDK";
  return (UBDA_PROTOCOLS as readonly string[]).includes(upper)
    ? (upper as UbdaProtocol)
    : null;
}

export function parseUbdaCapability(value: string): UbdaCapability | null {
  const upper = value.trim().toUpperCase();
  return (UBDA_CAPABILITIES as readonly string[]).includes(upper)
    ? (upper as UbdaCapability)
    : null;
}

export function validateCapabilityPolicy(policy: UbdaCapabilityPolicy): void {
  if (policy.allowed_protocols.length === 0) {
    throw new UbdaContractError("capability policy must allow at least one protocol");
  }
  if (policy.allowed_capabilities.length === 0) {
    throw new UbdaContractError("capability policy must allow at least one capability");
  }
  if (policy.max_payload_bytes < 1024 || policy.max_payload_bytes > 1_048_576) {
    throw new UbdaContractError("max_payload_bytes must be between 1024 and 1048576");
  }
  if (policy.allow_network_discovery) {
    throw new UbdaContractError("active network discovery is not supported by UBDA");
  }
  if (policy.allow_remote_unlock) {
    throw new UbdaContractError("remote unlock is disabled by UBDA policy");
  }
  for (const protocol of policy.allowed_protocols) {
    if (!parseUbdaProtocol(protocol)) {
      throw new UbdaContractError(`unknown protocol: ${protocol}`);
    }
  }
  for (const capability of policy.allowed_capabilities) {
    if (!parseUbdaCapability(capability)) {
      throw new UbdaContractError(`unknown capability: ${capability}`);
    }
  }
  const allowed = new Set(policy.allowed_capabilities);
  for (const required of policy.required_capabilities ?? []) {
    if (!allowed.has(required)) {
      throw new UbdaContractError("required capabilities must be a subset of allowed capabilities");
    }
  }
}

export function validateDeviceDescriptor(descriptor: UbdaDeviceDescriptor): void {
  if (!isSafeSlug(descriptor.device_code, 3, 80)) {
    throw new UbdaContractError("device code must be 3-80 chars of letters, digits, '.', '_', ':', '-'");
  }
  if (!descriptor.vendor.trim()) throw new UbdaContractError("vendor is required");
  if (!descriptor.model.trim()) throw new UbdaContractError("model is required");
  if (!parseUbdaProtocol(descriptor.protocol)) {
    throw new UbdaContractError(`unknown protocol: ${descriptor.protocol}`);
  }
  if (!descriptor.modalities.length) {
    throw new UbdaContractError("at least one modality is required");
  }
  for (const modality of descriptor.modalities) {
    if (!(UBDA_MODALITIES as readonly string[]).includes(modality)) {
      throw new UbdaContractError(`unknown modality: ${modality}`);
    }
  }
  if (descriptor.endpoint_ref && /:\/\//.test(descriptor.endpoint_ref)) {
    throw new UbdaContractError("endpoint_ref must be an opaque reference, not a URL");
  }
  if (descriptor.capabilities.length === 0) {
    throw new UbdaContractError("capabilities must not be empty");
  }
  for (const capability of descriptor.capabilities) {
    if (!parseUbdaCapability(capability)) {
      throw new UbdaContractError(`unknown capability: ${capability}`);
    }
  }
}

export function negotiateCapabilities(
  descriptor: UbdaDeviceDescriptor,
  adapter: UbdaAdapterDescriptor,
  policy: UbdaCapabilityPolicy,
): UbdaNegotiationResult {
  const issues: string[] = [];
  const policyViolations: string[] = [];
  validateCapabilityPolicy(policy);
  validateDeviceDescriptor(descriptor);
  if (!isSafeSlug(adapter.adapter_id, 3, 80)) {
    throw new UbdaContractError("adapter_id is not a safe slug");
  }
  if (!parseUbdaProtocol(adapter.protocol)) {
    throw new UbdaContractError(`unknown adapter protocol: ${adapter.protocol}`);
  }
  if (adapter.protocol === "ONVIF") {
    for (const capability of adapter.supported_capabilities) {
      if (BIOMETRIC_VERIFICATION_CAPABILITIES.has(capability)) {
        throw new UbdaContractError("ONVIF adapters cannot advertise biometric verification capabilities");
      }
    }
  }
  const allowedProtocols = new Set(policy.allowed_protocols);
  const allowedCapabilities = new Set(policy.allowed_capabilities);
  const adapterCapabilities = new Set(adapter.supported_capabilities);
  if (descriptor.protocol !== adapter.protocol) {
    issues.push(`device protocol ${descriptor.protocol} does not match adapter protocol ${adapter.protocol}`);
  }
  if (!allowedProtocols.has(descriptor.protocol)) {
    policyViolations.push(`protocol ${descriptor.protocol} is not allowed`);
  }
  const deviceCapabilities = new Set<UbdaCapability>();
  for (const raw of descriptor.capabilities) {
    const capability = parseUbdaCapability(raw);
    if (!capability) throw new UbdaContractError(`unknown capability: ${raw}`);
    if (!allowedCapabilities.has(capability)) {
      policyViolations.push(`capability ${capability} is not allowed by policy`);
    }
    if (!adapterCapabilities.has(capability)) {
      issues.push(`adapter ${adapter.adapter_id} does not support ${capability}`);
    }
    deviceCapabilities.add(capability);
  }
  for (const required of policy.required_capabilities ?? []) {
    if (!deviceCapabilities.has(required)) {
      issues.push(`required capability ${required} is not advertised by the device`);
    }
  }
  const agreed = [...deviceCapabilities]
    .filter((capability) => allowedCapabilities.has(capability) && adapterCapabilities.has(capability))
    .sort();
  return {
    compatible: issues.length === 0 && policyViolations.length === 0,
    agreed_capabilities: agreed,
    issues,
    policy_violations: policyViolations,
  };
}

function looksLikeForbiddenKey(key: string): boolean {
  const lower = key.toLowerCase();
  return FORBIDDEN_BIOMETRIC_KEYS.some((forbidden) => lower.includes(forbidden));
}

function findForbidden(value: unknown, path = ""): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower.startsWith("data:") && (lower.includes("base64") || lower.includes("image"))) {
      return `${path} (raw data URI)`;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbidden(value[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const next = path ? `${path}.${key}` : key;
      if (looksLikeForbiddenKey(key)) return next;
      const hit = findForbidden(child, next);
      if (hit) return hit;
    }
  }
  return null;
}

export function rejectForbiddenBiometricMaterial(value: unknown): void {
  const hit = findForbidden(value);
  if (hit) {
    throw new UbdaContractError(`raw biometric material rejected: ${hit}`);
  }
}

// --- pure SHA-256 (FIPS 180-4) so the normalizer runs in any JS runtime -----

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
  0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
  0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
  0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
  0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const bitLen = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLen / 0x1_0000_0000));
  view.setUint32(paddedLength - 4, bitLen >>> 0);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
    0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  return [...h].map((value) => value.toString(16).padStart(8, "0")).join("");
}

export function opaqueIdentityReference(adapterId: string, vendorSubject: string): string {
  return `vref:${adapterId}:${sha256Hex(vendorSubject.trim())}`;
}

export function canonicalEventId(deviceCode: string, adapterId: string, vendorEventId: string): string {
  return `ubda-${sha256Hex(`${deviceCode}:${adapterId}:${vendorEventId}`).slice(0, 32)}`;
}

function parsePayload(context: UbdaNormalizationContext, raw: UbdaRawObservation): unknown {
  const bytes =
    typeof raw.payload === "string" ? new TextEncoder().encode(raw.payload) : raw.payload;
  if (bytes.length > context.max_payload_bytes) {
    throw new UbdaContractError(`payload exceeds limit of ${context.max_payload_bytes} bytes`);
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new UbdaContractError("invalid JSON payload");
  }
  rejectForbiddenBiometricMaterial(value);
  return value;
}

function requiredString(object: Record<string, unknown>, key: string): string {
  const value = object[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new UbdaContractError(`${key} is required`);
  }
  return value;
}

const ACME_ADAPTER_ID = "sim.acme-face.rest";
const ACME_SCHEMA = "sim.acme-face.rest/v1";

export const SIMULATED_ACME_ADAPTER: UbdaAdapterDescriptor = {
  adapter_id: ACME_ADAPTER_ID,
  vendor: "SIM-ACME",
  protocol: "HTTP_REST",
  adapter_version: "0.1.0-sim",
  supported_capabilities: [
    "FACE_VERIFICATION",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
  ],
};

export function normalizeSimulatedAcme(
  context: UbdaNormalizationContext,
  raw: UbdaRawObservation,
): UbdaNormalizedEvent {
  if (context.adapter_id !== ACME_ADAPTER_ID) {
    throw new UbdaContractError("normalization context adapter_id does not match ACME adapter");
  }
  const root = parsePayload(context, raw) as Record<string, unknown>;
  if (root.schema !== ACME_SCHEMA) {
    throw new UbdaContractError(`unsupported ACME schema: ${String(root.schema)}`);
  }
  const event = root.event as Record<string, unknown> | undefined;
  if (!event || typeof event !== "object") {
    throw new UbdaContractError("event object is required");
  }
  const vendorId = requiredString(event, "id");
  if (vendorId.length > 120) throw new UbdaContractError("event.id exceeds 120 chars");
  const kind = requiredString(event, "kind");
  const result =
    kind === "face.match" ? "MATCH" : kind === "face.nomatch" ? "NO_MATCH" : kind === "face.error" ? "ERROR" : null;
  if (!result) throw new UbdaContractError(`unsupported ACME event kind: ${kind}`);
  const occurredAt = requiredString(event, "occurred_at");
  if (Number.isNaN(Date.parse(occurredAt))) {
    throw new UbdaContractError("occurred_at must be RFC3339");
  }
  const direction = event.lane === "IN" ? "IN" : event.lane === "OUT" ? "OUT" : "UNKNOWN";
  const match = event.match as Record<string, unknown> | undefined;
  const confidence = match?.score;
  if (typeof confidence !== "number" || confidence < 0 || confidence > 1) {
    throw new UbdaContractError("match.score must be between 0 and 1");
  }
  let credentialReference: string | null = null;
  if (result === "MATCH") {
    const subject = event.subject as Record<string, unknown> | undefined;
    const token = subject?.face_token;
    if (typeof token !== "string" || !token.trim()) {
      throw new UbdaContractError("subject.face_token is required for a MATCH");
    }
    credentialReference = opaqueIdentityReference(ACME_ADAPTER_ID, token);
  }
  return {
    event_id: canonicalEventId(context.device_code, ACME_ADAPTER_ID, vendorId),
    vendor_event_reference: vendorId,
    gate_code: context.gate_code,
    event_type: "VERIFICATION",
    verification_result: result,
    credential_type: "FACE",
    credential_reference: credentialReference,
    confidence,
    direction,
    sequence_number: null,
    captured_at: new Date(occurredAt).toISOString(),
    metadata: {
      adapter: ACME_ADAPTER_ID,
      vendor: "SIM-ACME",
      protocol: "HTTP_REST",
      simulated: true,
      source_schema: ACME_SCHEMA,
    },
  };
}

const ZYRA_ADAPTER_ID = "sim.zyra-fp.mqtt";

export const SIMULATED_ZYRA_ADAPTER: UbdaAdapterDescriptor = {
  adapter_id: ZYRA_ADAPTER_ID,
  vendor: "SIM-ZYRA",
  protocol: "MQTT",
  adapter_version: "0.1.0-sim",
  supported_capabilities: [
    "FINGERPRINT_VERIFICATION",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
  ],
};

export function normalizeSimulatedZyra(
  context: UbdaNormalizationContext,
  raw: UbdaRawObservation,
): UbdaNormalizedEvent {
  if (context.adapter_id !== ZYRA_ADAPTER_ID) {
    throw new UbdaContractError("normalization context adapter_id does not match ZYRA adapter");
  }
  const root = parsePayload(context, raw) as Record<string, unknown>;
  if (root.v !== 2) throw new UbdaContractError(`unsupported ZYRA payload version: ${String(root.v)}`);
  const vendorId = requiredString(root, "msg_id").trim();
  if (vendorId.length > 120) throw new UbdaContractError("msg_id exceeds 120 chars");
  if (root.event !== "fp_verify") {
    throw new UbdaContractError(`unsupported ZYRA event: ${String(root.event)}`);
  }
  const result =
    root.outcome === "pass" ? "MATCH" : root.outcome === "fail" ? "NO_MATCH" : root.outcome === "err" ? "ERROR" : null;
  if (!result) throw new UbdaContractError(`unsupported ZYRA outcome: ${String(root.outcome)}`);
  if (typeof root.ts_ms !== "number") throw new UbdaContractError("ts_ms is required");
  const capturedAt = new Date(root.ts_ms);
  if (Number.isNaN(capturedAt.getTime())) throw new UbdaContractError("ts_ms is out of range");
  if (typeof root.score !== "number" || root.score < 0 || root.score > 100) {
    throw new UbdaContractError("score must be a percentage between 0 and 100");
  }
  const direction = root.door === "entry" ? "IN" : root.door === "exit" ? "OUT" : "UNKNOWN";
  const sequenceNumber = typeof root.seq === "number" ? Math.trunc(root.seq) : null;
  let credentialReference: string | null = null;
  if (result === "MATCH") {
    const badge = root.badge as Record<string, unknown> | undefined;
    const token = badge?.uid;
    if (typeof token !== "string" || !token.trim()) {
      throw new UbdaContractError("badge.uid is required for a pass");
    }
    credentialReference = opaqueIdentityReference(ZYRA_ADAPTER_ID, token);
  }
  return {
    event_id: canonicalEventId(context.device_code, ZYRA_ADAPTER_ID, vendorId),
    vendor_event_reference: vendorId,
    gate_code: context.gate_code,
    event_type: "VERIFICATION",
    verification_result: result,
    credential_type: "FINGERPRINT",
    credential_reference: credentialReference,
    confidence: root.score / 100,
    direction,
    sequence_number: sequenceNumber,
    captured_at: capturedAt.toISOString(),
    metadata: {
      adapter: ZYRA_ADAPTER_ID,
      vendor: "SIM-ZYRA",
      protocol: "MQTT",
      simulated: true,
      source_version: 2,
    },
  };
}

// --- SIM-POLLARA — third simulated manufacturer (multi-factor, TCP) ----------

const POLLARA_ADAPTER_ID = "sim.pollara-card.tcp";

export const SIMULATED_POLLARA_ADAPTER: UbdaAdapterDescriptor = {
  adapter_id: POLLARA_ADAPTER_ID,
  vendor: "SIM-POLLARA",
  protocol: "TCP",
  adapter_version: "0.1.0-sim",
  supported_capabilities: [
    "MULTI_FACTOR_VERIFICATION",
    "LIVENESS_RESULT",
    "CONFIDENCE_SCORE",
    "DIRECTION_DETECTION",
    "EVENT_SEQUENCE",
    "OFFLINE_BUFFERING",
    "HEARTBEAT",
    "ACCESS_REQUEST",
    "ACCESS_DECISION_CALLBACK",
  ],
};

export function normalizeSimulatedPollara(
  context: UbdaNormalizationContext,
  raw: UbdaRawObservation,
): UbdaNormalizedEvent {
  if (context.adapter_id !== POLLARA_ADAPTER_ID) {
    throw new UbdaContractError(
      "normalization context adapter_id does not match POLLARA adapter",
    );
  }
  const root = parsePayload(context, raw) as Record<string, unknown>;
  if (root.v !== 3) {
    throw new UbdaContractError(`unsupported POLLARA payload version: ${String(root.v)}`);
  }
  const vendorId = requiredString(root, "id").trim();
  if (vendorId.length > 120) throw new UbdaContractError("id exceeds 120 chars");
  if (root.kind !== "mf_verify") {
    throw new UbdaContractError(`unsupported POLLARA event kind: ${String(root.kind)}`);
  }
  const outcome = root.outcome as string;
  let result: UbdaNormalizedEvent["verification_result"];
  let livenessFailed = false;
  if (outcome === "pass") result = "MATCH";
  else if (outcome === "liveness_fail") {
    result = "LIVENESS_FAILED";
    livenessFailed = true;
  } else if (outcome === "err") result = "ERROR";
  else throw new UbdaContractError(`unsupported POLLARA outcome: ${String(outcome)}`);
  if (typeof root.ts_unix !== "number") throw new UbdaContractError("ts_unix is required");
  const capturedAt = new Date(root.ts_unix * 1000);
  if (Number.isNaN(capturedAt.getTime())) throw new UbdaContractError("ts_unix is out of range");
  if (typeof root.score !== "number" || root.score < 0 || root.score > 1) {
    throw new UbdaContractError("score must be between 0 and 1");
  }
  const direction = root.door === "in" ? "IN" : root.door === "out" ? "OUT" : "UNKNOWN";
  const sequenceNumber = typeof root.seq === "number" ? Math.trunc(root.seq) : null;
  let credentialReference: string | null = null;
  if (result === "MATCH") {
    const subject = root.subject as Record<string, unknown> | undefined;
    const token = subject?.fp_ref;
    if (typeof token !== "string" || !token.trim()) {
      throw new UbdaContractError("subject.fp_ref is required for a MATCH");
    }
    credentialReference = opaqueIdentityReference(POLLARA_ADAPTER_ID, token);
  }
  const metadata: Record<string, string | number | boolean> = {
    adapter: POLLARA_ADAPTER_ID,
    vendor: "SIM-POLLARA",
    protocol: "TCP",
    simulated: true,
    source_version: 3,
  };
  if (livenessFailed) metadata.liveness_result = "FAILED";
  return {
    event_id: canonicalEventId(context.device_code, POLLARA_ADAPTER_ID, vendorId),
    vendor_event_reference: vendorId,
    gate_code: context.gate_code,
    event_type: "VERIFICATION",
    verification_result: result,
    credential_type: "MULTI_FACTOR",
    credential_reference: credentialReference,
    confidence: root.score,
    direction,
    sequence_number: sequenceNumber,
    captured_at: capturedAt.toISOString(),
    metadata,
  };
}
