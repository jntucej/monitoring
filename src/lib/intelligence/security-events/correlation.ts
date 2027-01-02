export interface SecurityEventLike { event_id: string; source: string; source_event_id: string; severity: string; category: string; host_id: string; actor: { ip: string | null; user: string | null }; target: { service: string | null }; occurred_at: string; }

export interface IncidentCandidate {
  incident_id: string;
  title: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  events: string[];
  dimensions: Record<string, string>;
  confidence: number;
  explanation: string;
}

const SEV_RANK: Record<string, number> = { info: 1, low: 2, medium: 3, high: 4, critical: 5 };

export function correlateEvents(events: SecurityEventLike[], windowMs = 5 * 60 * 1000): IncidentCandidate[] {
  const groups = new Map<string, SecurityEventLike[]>();
  for (const e of events) {
    const key = `${e.host_id}|${e.actor.ip ?? "-"}|${e.target.service ?? "-"}`;
    const bucket = groups.get(key) ?? [];
    bucket.push(e);
    groups.set(key, bucket);
  }
  const out: IncidentCandidate[] = [];
  for (const [key, bucket] of groups) {
    if (bucket.length < 2) continue;
    const sorted = [...bucket].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const span = new Date(last.occurred_at).getTime() - new Date(first.occurred_at).getTime();
    if (span > windowMs) continue;
    const maxSev = bucket.reduce((m, e) => (SEV_RANK[e.severity] ?? 0) > (SEV_RANK[m] ?? 0) ? e.severity : m, "info");
    const confidence = Math.min(1, bucket.length / 5);
    out.push({
      incident_id: `inc-${key.replace(/[^a-z0-9]/gi, "-")}-${first.event_id.slice(0, 8)}`,
      title: `Correlated ${bucket.length} events on ${first.host_id}`,
      severity: maxSev as IncidentCandidate["severity"],
      events: bucket.map((e) => e.event_id),
      dimensions: { host: first.host_id, ip: first.actor.ip ?? "-", service: first.target.service ?? "-" },
      confidence,
      explanation: `${bucket.length} events within ${Math.round(span / 1000)}s sharing host/ip/service`,
    });
  }
  return out;
}

export function dedupeIncidents(candidates: IncidentCandidate[]): IncidentCandidate[] {
  const seen = new Set<string>();
  const out: IncidentCandidate[] = [];
  for (const c of candidates) {
    const sig = `${c.dimensions.host}|${c.dimensions.ip}|${c.dimensions.service}|${c.severity}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(c);
  }
  return out;
}