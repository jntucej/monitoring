import { validateCanonicalEvent, redactSecrets, type CanonicalSecurityEvent } from "./canonical";

/**
 * serverguard adapter — CONTRACT ONLY.
 *
 * serverguard source was unavailable (no Rust tree on disk; only compiled
 * binaries and config). Per the phase constraints, no undocumented field
 * names are invented. This adapter accepts an object that already carries a
 * stable source_event_id and maps only the documented security categories.
 * Callers must supply the real field mapping after obtaining source.
 */
export interface ServerguardRaw {
  id?: string;
  event_type?: string;
  severity?: string;
  occurred_at?: string;
  host_id?: string;
  message?: string;
}

export function normalizeServerguard(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as ServerguardRaw | null | undefined;
  if (!r || typeof r !== "object") return null;
  if (!r.id || typeof r.id !== "string") return null;
  return validateCanonicalEvent({
    event_id: r.id,
    schema_version: "1.0.0",
    source: "serverguard",
    source_event_id: r.id,
    source_instance_id: process.env.SERVERGUARD_HOST_ID ?? "serverguard",
    host_id: r.host_id ?? r.host_id ?? "unknown",
    occurred_at: r.occurred_at ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: (r.severity as CanonicalSecurityEvent["severity"]) ?? "info",
    category: "availability",
    event_type: r.event_type ?? "unknown",
    title: r.message ?? "serverguard event",
    description: "",
    raw_payload: redactSecrets(r) as Record<string, unknown>,
    tags: [],
  }).ok ? (validateCanonicalEvent({
    event_id: r.id,
    schema_version: "1.0.0",
    source: "serverguard",
    source_event_id: r.id,
    source_instance_id: process.env.SERVERGUARD_HOST_ID ?? "serverguard",
    host_id: r.host_id ?? "unknown",
    occurred_at: r.occurred_at ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: (r.severity as CanonicalSecurityEvent["severity"]) ?? "info",
    category: "availability",
    event_type: r.event_type ?? "unknown",
    title: r.message ?? "serverguard event",
    description: "",
    raw_payload: redactSecrets(r) as Record<string, unknown>,
    tags: [],
  }) as { ok: true; value: CanonicalSecurityEvent }).value : null;
}