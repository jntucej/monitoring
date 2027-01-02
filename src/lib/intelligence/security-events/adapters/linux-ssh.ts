import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface LinuxSshEvent {
  event?: "accepted" | "failed" | "invalid" | "disconnected";
  user?: string | null;
  host?: string | null;
  timestamp?: string;
  [k: string]: unknown;
}

export function normalizeSsh(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as LinuxSshEvent | null | undefined;
  if (!r || typeof r !== "object") return null;
  if (!r.event) return null;
  const sev = r.event === "failed" ? "high" : r.event === "accepted" ? "info" : "medium";
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "serverguard",
    source_event_id: `${r.timestamp ?? Date.now()}|${r.user ?? "-"}|${r.event}`,
    source_instance_id: process.env.SSH_INSTANCE_ID ?? "serverguard",
    host_id: process.env.SSH_HOST_ID ?? "unknown",
    occurred_at: r.timestamp ?? new Date().toISOString(),
    ingested_at: new Date().toISOString(),
    severity: sev,
    category: "authentication",
    event_type: `ssh-${r.event}`,
    title: `SSH ${r.event} by ${r.user ?? "unknown"}`,
    description: "",
    actor: { user: r.user ?? null, ip: null, process: "sshd" },
    target: { host: r.host ?? process.env.SSH_HOST_ID ?? "unknown", service: "sshd", resource: null },
    raw_payload: r as Record<string, unknown>,
    tags: ["ssh", "linux"],
  });
  return v.ok ? v.value : null;
}