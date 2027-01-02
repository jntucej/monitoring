import { validateCanonicalEvent, type CanonicalSecurityEvent } from "../canonical";

export interface DockerLifecycleEvent {
  Action?: string;
  Actor?: { Attributes?: { name?: string }; ID?: string };
  Type?: string;
  time?: number;
  [k: string]: unknown;
}

export function normalizeDockerLifecycle(raw: unknown): CanonicalSecurityEvent | null {
  const r = raw as DockerLifecycleEvent | null | undefined;
  if (!r || typeof r !== "object") return null;
  if (!r.Action) return null;
  const sev = /die|kill|destroy|oom/i.test(r.Action) ? "high" : "info";
  const ts = r.time ? new Date(r.time * 1000).toISOString() : new Date().toISOString();
  const v = validateCanonicalEvent({
    event_id: crypto.randomUUID ? (crypto.randomUUID as () => string)() : String(Date.now()),
    schema_version: "1.0.0",
    source: "serverguard",
    source_event_id: `${r.time ?? Date.now()}|${r.Type ?? "-"}|${r.Action}|${r.Actor?.ID ?? "-"}`,
    source_instance_id: process.env.DOCKER_INSTANCE_ID ?? "docker",
    host_id: process.env.DOCKER_HOST_ID ?? "unknown",
    occurred_at: ts,
    ingested_at: new Date().toISOString(),
    severity: sev,
    category: "container",
    event_type: `docker-${r.Action}`,
    title: `Docker ${r.Type ?? "container"} ${r.Action}`,
    description: r.Actor?.Attributes?.name ?? "",
    actor: { user: null, ip: null, process: "dockerd" },
    target: { host: process.env.DOCKER_HOST_ID ?? "unknown", service: "docker", resource: r.Actor?.ID ?? null },
    raw_payload: r as Record<string, unknown>,
    tags: ["docker", "container", r.Action],
  });
  return v.ok ? v.value : null;
}