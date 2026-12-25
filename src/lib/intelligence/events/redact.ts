/**
 * src/lib/intelligence/events/redact.ts
 *
 * Sensitive-field redaction for telemetry. Never log complete student records,
 * personal data, response bodies, tokens, or passwords to prove that a data
 * leak might have occurred.
 *
 * The redaction list mirrors src/lib/log.ts SENSITIVE_KEYS but is applied to
 * the normalized event metadata and any risk-signal context before it reaches
 * the detection engine or persistence layer.
 */

const SENSITIVE_KEYS = new Set([
  "password", "pin", "token", "secret", "authorization", "cookie", "set-cookie",
  "password_hash", "pin_hash", "rawpassword", "currentpassword", "newpassword",
  "otp", "access_token", "refresh_token", "csrf", "csrf_token", "x-csrf-token",
  "api_key", "apikey", "private_key", "database_url", "dsn", "session_id",
  "passkey", "credential", "body", "response_body", "request_body",
  "user_name", "email", "phone", "address", "student_id", "roll_number",
  "aadhaar", "pan", "marks", "grade", "result",
]);

const SENSITIVE_SUBSTRINGS = ["token", "secret", "password", "credential", "api_key", "private_key"];

/** Check if a metadata key should be redacted. */
export function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (SENSITIVE_KEYS.has(lower)) return true;
  return SENSITIVE_SUBSTRINGS.some((s) => lower.includes(s));
}

/** Redact sensitive values from a metadata object (shallow). */
export function redactMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (isSensitiveKey(k)) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "string") {
      out[k] = v.length > 256 ? v.slice(0, 256) + "…[truncated]" : v;
    } else if (typeof v === "object" && v !== null) {
      out[k] = "[OBJECT_REDACTED]";
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Redact sensitive fields from a risk-signal context. Never includes PII. */
export function redactRiskContext(ctx: Record<string, unknown>): Record<string, unknown> {
  return redactMetadata(ctx);
}

/**
 * Redact a full NormalizedEvent's metadata, returning a sanitized copy.
 * The original event is not mutated.
 */
export function redactEvent(event: { metadata: Record<string, unknown>; risk_signals: string[] }): {
  metadata: Record<string, unknown>;
  risk_signals: string[];
} {
  return {
    metadata: redactMetadata(event.metadata),
    risk_signals: event.risk_signals.map((s) => (isSensitiveKey(s) ? "[REDACTED]" : s)),
  };
}
