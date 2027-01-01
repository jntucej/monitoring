/**
 * Cryptography helpers for the biometric gateway boundary.
 *
 * Two different concerns live here:
 *   1. Device-to-server authentication: each device has a high-entropy secret
 *      provisioned once. The server stores a salted scrypt verifier plus an
 *      AES-256-GCM ciphertext of the secret (needed to verify HMAC requests).
 *   2. Data minimisation: opaque credential references and payloads are hashed
 *      before they touch storage or logs. Raw biometric material never enters
 *      this module.
 *
 * No secret has a hardcoded fallback. Provisioning/verification fail closed
 * when BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY is absent or malformed.
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export const DEVICE_AUTH_HEADERS = {
  device: "x-biometric-device",
  timestamp: "x-biometric-timestamp",
  nonce: "x-biometric-nonce",
  signature: "x-biometric-signature",
} as const;

export const DEVICE_AUTH_MAX_SKEW_SECONDS = 300;
export const NONCE_TTL_SECONDS = 600;

const DEVICE_SECRET_PREFIX = "bio_";
const CIPHER_VERSION = "v1";

export function sha256Hex(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Stable JSON serialisation used for payload hashes (object keys sorted). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}

export function hashOpaqueReference(reference: string): string {
  return sha256Hex(reference.trim());
}

export function hashPayload(value: unknown): string {
  return sha256Hex(typeof value === "string" ? value : stableStringify(value));
}

export function generateDeviceSecret(): string {
  return `${DEVICE_SECRET_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function generateSalt(): string {
  return randomBytes(16).toString("hex");
}

export function generateNonce(): string {
  return randomBytes(18).toString("base64url");
}

export function hashDeviceSecret(secret: string, salt: string): string {
  return scryptSync(secret, salt, 32).toString("hex");
}

export function verifyDeviceSecretHash(
  secret: string,
  salt: string,
  expectedHash: string
): boolean {
  try {
    const actual = Buffer.from(hashDeviceSecret(secret, salt), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    if (actual.length !== expected.length || expected.length === 0) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function encryptionKey(): Buffer {
  const raw = process.env.BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY;
  if (!raw || raw.trim().length < 32) {
    throw new Error(
      "BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY is not configured (need 32 bytes, hex or base64)",
    );
  }
  const trimmed = raw.trim();
  let key: Buffer;
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) {
    key = Buffer.from(trimmed, "hex");
  } else {
    key = Buffer.from(trimmed, "base64");
  }
  if (key.length !== 32) {
    throw new Error("BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY must decode to exactly 32 bytes");
  }
  return key;
}

/** Encrypt a device secret at rest. Format: v1:<iv b64>:<tag b64>:<ciphertext b64>. */
export function encryptDeviceSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    CIPHER_VERSION,
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

export function decryptDeviceSecret(ciphertext: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
    throw new Error("Unsupported biometric device credential ciphertext");
  }
  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const data = Buffer.from(parts[3], "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export interface DeviceSignatureInput {
  secret: string;
  deviceCode: string;
  method: string;
  pathname: string;
  timestamp: string;
  nonce: string;
  body: string | Buffer;
}

export function canonicalDeviceRequest(input: Omit<DeviceSignatureInput, "secret">): string {
  const bodyHash = sha256Hex(
    typeof input.body === "string" ? Buffer.from(input.body, "utf8") : input.body,
  );
  return [
    input.deviceCode,
    input.method.toUpperCase(),
    input.pathname,
    input.timestamp,
    input.nonce,
    bodyHash,
  ].join("\n");
}

export function signDeviceRequest(input: DeviceSignatureInput): string {
  return createHmac("sha256", input.secret)
    .update(canonicalDeviceRequest(input))
    .digest("hex");
}

export function verifyDeviceSignature(input: DeviceSignatureInput, signature: string): boolean {
  try {
    const expected = Buffer.from(signDeviceRequest(input), "hex");
    const actual = Buffer.from(signature.trim().toLowerCase(), "hex");
    if (actual.length !== expected.length || expected.length === 0) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function buildDeviceAuthHeaders(input: {
  secret: string;
  deviceCode: string;
  method: string;
  pathname: string;
  body?: string;
  timestamp?: number;
  nonce?: string;
}): Record<string, string> {
  const timestamp = String(input.timestamp ?? Math.floor(Date.now() / 1000));
  const nonce = input.nonce ?? generateNonce();
  const body = input.body ?? "";
  return {
    [DEVICE_AUTH_HEADERS.device]: input.deviceCode,
    [DEVICE_AUTH_HEADERS.timestamp]: timestamp,
    [DEVICE_AUTH_HEADERS.nonce]: nonce,
    [DEVICE_AUTH_HEADERS.signature]: signDeviceRequest({
      secret: input.secret,
      deviceCode: input.deviceCode,
      method: input.method,
      pathname: input.pathname,
      timestamp,
      nonce,
      body,
    }),
  };
}
