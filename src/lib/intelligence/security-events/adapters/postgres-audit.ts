import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface PostgresAuditEvent {
  user?: string | null;
  database?: string | null;
  client_addr?: string | null;
  action?: string;
  status?: "success" | "failure" | "denied";
  timestamp?: string;
  [k: string]: unknown;
}

export function normalizePostgresAudit(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as PostgresAuditEvent | null | undefined;
  if (!r || typeof r !== "object") return null;
  if (!r.action) return null;
  const outcome = r.status ?? "unknown";
  const sev = outcome === "failure" || outcome === "denied" ? "high" : "info";
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "serverguard",
    source_event_id: `${r.timestamp ?? Date.now()}|${r.user ?? "-"}|${r.action}`,
    source_instance_id: process.env.PG_AUDIT_INSTANCE_ID ?? "postgres",
    host_id: process.env.PG_HOST_ID ?? "unknown",
    occurred_at: r.timestamp ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: sev,
    category: "authentication",
    event_type: "postgres-audit",
    title: `Postgres ${r.action} by ${r.user ?? "unknown"}`,
    description: "",
    actor: { user: r.user ?? null, ip: r.client_addr ?? null, process: null },
    target: { host: process.env.PG_HOST_ID ?? "unknown", service: "postgres", resource: r.database ?? null },
    raw_payload: r as Record<string, unknown>,
    tags: ["postgres", "audit", outcome],
  });
  return v.ok ? v.value : null;
}