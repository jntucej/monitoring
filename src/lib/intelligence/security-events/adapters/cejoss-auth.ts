import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface CejosAuthEvent {
  event_type?: string;
  outcome?: "success" | "failure" | "denied";
  user_id?: string | null;
  ip?: string | null;
  session_id?: string | null;
  request_id?: string | null;
  timestamp?: string;
  reason?: string | null;
  [k: string]: unknown;
}

export function normalizeCejosAuth(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as CejosAuthEvent | null | undefined;
  if (!r || typeof r !== "object") return null;
  if (!r.event_type) return null;
  const outcome = r.outcome ?? "unknown";
  const sev = outcome === "denied" || outcome === "failure" ? "medium" : "info";
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "cejoss",
    source_event_id: `${r.timestamp ?? Date.now()}|${r.user_id ?? "-"}|${r.event_type}`,
    source_instance_id: process.env.CEJOS_INSTANCE_ID ?? "cejoss",
    host_id: process.env.CEJOS_HOST_ID ?? "unknown",
    occurred_at: r.timestamp ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: sev,
    category: "authentication",
    event_type: r.event_type,
    title: `CEJOS auth: ${r.event_type} (${outcome})`,
    description: r.reason ?? "",
    actor: { user: r.user_id ?? null, ip: r.ip ?? null, process: null },
    target: { host: process.env.CEJOS_HOST_ID ?? "unknown", service: "cejoss", resource: null },
    raw_payload: r as Record<string, unknown>,
    tags: ["cejoss", "auth", outcome],
  });
  return v.ok ? v.value : null;
}