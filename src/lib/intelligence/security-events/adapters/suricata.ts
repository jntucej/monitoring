import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface SuricataEve {
  event_type?: string;
  timestamp?: string;
  src_ip?: string;
  dest_ip?: string;
  alert?: { signature?: string; severity?: number; signature_id?: number };
  dns?: { query?: Array<{ rrname?: string }> };
  tls?: { subject?: string };
  flow?: { bytes_toserver?: number; bytes_toclient?: number };
  [k: string]: unknown;
}

export function normalizeSuricata(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as SuricataEve | null | undefined;
  if (!r || typeof r !== "object") return null;
  const et = r.event_type;
  if (!et) return null;
  const sevMap: Record<number, CanonicalSecurityEvent["severity"]> = { 1: "critical", 2: "high", 3: "medium", 4: "low" };
  const sev = r.alert?.severity ? (sevMap[r.alert.severity] ?? "medium") : "info";
  const category = et === "alert" ? "network" : et === "dns" ? "network" : "network";
  const event_type = et === "alert" ? "suricata-alert" : `suricata-${et}`;
  const title = r.alert?.signature ?? `Suricata ${et}`;
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "suricata",
    source_event_id: `${r.timestamp ?? Date.now()}|${r.src_ip ?? "-"}|${r.dest_ip ?? "-"}`,
    source_instance_id: process.env.SURICATA_INSTANCE_ID ?? "suricata",
    host_id: process.env.SURICATA_HOST_ID ?? "unknown",
    occurred_at: r.timestamp ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: sev,
    category,
    event_type,
    title,
    description: "",
    actor: { user: null, ip: r.src_ip ?? null, process: null },
    target: { host: r.dest_ip ?? "unknown", service: null, resource: null },
    raw_payload: r as Record<string, unknown>,
    tags: ["suricata", et],
  });
  return v.ok ? v.value : null;
}