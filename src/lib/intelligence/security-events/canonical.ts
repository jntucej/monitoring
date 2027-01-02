import { z } from "zod";

export const SCHEMA_VERSION = "1.0.0";

export const SECURITY_SOURCES = ["serverguard", "coraza", "suricata", "changedetection", "cejoss"] as const;
export const SECURITY_SEVERITIES = ["info", "low", "medium", "high", "critical"] as const;
export const SECURITY_CATEGORIES = [
  "authentication",
  "authorization",
  "web",
  "network",
  "file_integrity",
  "process",
  "container",
  "vulnerability",
  "availability",
] as const;

export const ActorSchema = z.object({
  user: z.string().nullable().default(null),
  ip: z.string().nullable().default(null),
  process: z.string().nullable().default(null),
});

export const TargetSchema = z.object({
  host: z.string().min(1),
  service: z.string().nullable().default(null),
  resource: z.string().nullable().default(null),
});

export const CanonicalSecurityEventSchema = z.object({
  event_id: z.string().uuid(),
  schema_version: z.string().regex(/^\d+\.\d+\.\d+$/),
  source: z.enum(SECURITY_SOURCES),
  source_event_id: z.string().min(1).max(256),
  source_instance_id: z.string().min(1).max(128),
  host_id: z.string().min(1).max(128),
  occurred_at: z.string().datetime({ offset: true }),
  ingested_at: z.string().datetime({ offset: true }),
  severity: z.enum(SECURITY_SEVERITIES),
  category: z.enum(SECURITY_CATEGORIES),
  event_type: z.string().min(1).max(128),
  title: z.string().min(1).max(256),
  description: z.string().max(4096).default(""),
  actor: ActorSchema.default({ user: null, ip: null, process: null }),
  target: TargetSchema,
  raw_payload: z.record(z.string(), z.unknown()).default({}),
  tags: z.array(z.string().max(64)).max(32).default([]),
  correlation_id: z.string().uuid().nullable().default(null),
  incident_id: z.string().uuid().nullable().default(null),
});

export type CanonicalSecurityEvent = z.infer<typeof CanonicalSecurityEventSchema>;

export function validateCanonicalEvent(input: unknown): { ok: true; value: CanonicalSecurityEvent } | { ok: false; error: string } {
  const r = CanonicalSecurityEventSchema.safeParse(input);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, value: r.data };
}

export function redactSecrets(obj: unknown): unknown {
  const SENSITIVE = /password|secret|token|cookie|authorization|api[_-]?key/i;
  if (obj === null || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(redactSecrets);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE.test(k)) out[k] = "[REDACTED]";
    else out[k] = redactSecrets(v);
  }
  return out;
}