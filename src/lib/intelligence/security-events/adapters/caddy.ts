import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface CaddyAccessLog {
  ts?: string;
  request?: { method?: string; uri?: string; proto?: string; headers?: Record<string, string>; remote_ip?: string; host?: string };
  status?: number;
  duration?: number;
  size?: number;
  [k: string]: unknown;
}

export function normalizeCaddyAccess(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as CaddyAccessLog | null | undefined;
  if (!r || typeof r !== "object") return null;
  const ip = r.request?.remote_ip ?? null;
  const status = r.status ?? 0;
  const sev = status >= 500 ? "high" : status >= 400 ? "medium" : "info";
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "cejoss",
    source_event_id: `${r.ts ?? Date.now()}|${ip ?? "-"}|${r.request?.uri ?? "-"}`,
    source_instance_id: process.env.CADDY_INSTANCE_ID ?? "caddy",
    host_id: process.env.CADDY_HOST_ID ?? "unknown",
    occurred_at: r.ts ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: sev,
    category: status >= 400 ? "web" : "availability",
    event_type: "caddy-access",
    title: `Caddy ${r.request?.method ?? "?"} ${r.request?.uri ?? "?"} -> ${status}`,
    description: "",
    actor: { user: null, ip, process: null },
    target: { host: r.request?.host ?? "unknown", service: "caddy", resource: r.request?.uri ?? null },
    raw_payload: r as Record<string, unknown>,
    tags: ["caddy", "access"],
  });
  return v.ok ? v.value : null;
}