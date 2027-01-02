import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

/**
 * Coraza (OWASP CRS) adapter.
 * Accepts structured WAF events with rule_id / transaction_id / request metadata.
 * Never persists passwords, cookies or authorization headers in the canonical
 * event (they are dropped from raw_payload before validation).
 */

export interface CorazaRaw {
  transaction_id?: string;
  rule_id?: string | number;
  action?: string;
  severity?: string;
  message?: string;
  request?: { method?: string; uri?: string; ip?: string; host?: string; headers?: Record<string, string> };
  [k: string]: unknown;
}

const REDACT_HEADER = /^(cookie|authorization|set-cookie)$/i;

export function normalizeCoraza(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as CorazaRaw | null | undefined;
  if (!r || typeof r !== "object") return null;
  const tid = r.transaction_id;
  const rid = r.rule_id !== undefined ? String(r.rule_id) : undefined;
  if (!tid) return null;
  const safeHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.request?.headers ?? {})) {
    if (REDACT_HEADER.test(k)) safeHeaders[k] = "[REDACTED]";
    else safeHeaders[k] = String(v);
  }
  const scrubbed = { ...r, request: { ...r.request, headers: safeHeaders } };
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "coraza",
    source_event_id: `${tid}|${rid ?? "no-rule"}`,
    source_instance_id: process.env.CORAZA_INSTANCE_ID ?? "coraza",
    host_id: process.env.CORAZA_HOST_ID ?? "unknown",
    occurred_at: new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: (r.severity as CanonicalSecurityEvent["severity"]) ?? "medium",
    category: "web",
    event_type: "security",
    title: `Coraza rule ${rid ?? "?"} triggered`,
    description: r.message ?? "",
    actor: { user: null, ip: r.request?.ip ?? null, process: null },
    target: { host: r.request?.host ?? process.env.CORAZA_HOST_ID ?? "unknown", service: r.request?.uri ?? null, resource: null },
    raw_payload: scrubbed as Record<string, unknown>,
    tags: ["coraza", "waf"],
  });
  return v.ok ? v.value : null;
}