export type IncidentState = "NEW" | "TRIAGED" | "INVESTIGATING" | "CONTAINED" | "RESOLVED" | "CLOSED";

const ALLOWED: Record<IncidentState, IncidentState[]> = {
  NEW: ["TRIAGED", "CLOSED"],
  TRIAGED: ["INVESTIGATING", "CLOSED"],
  INVESTIGATING: ["CONTAINED", "RESOLVED", "CLOSED"],
  CONTAINED: ["RESOLVED", "INVESTIGATING"],
  RESOLVED: ["CLOSED", "INVESTIGATING"],
  CLOSED: [],
};

export function canTransition(from: IncidentState, to: IncidentState): boolean {
  return ALLOWED[from]?.includes(to) ?? false;
}

export function transition(state: IncidentState, to: IncidentState, actor: string): { ok: true; state: IncidentState; audit: { from: IncidentState; to: IncidentState; actor: string; at: string } } | { ok: false; reason: string } {
  if (!canTransition(state, to)) return { ok: false, reason: `transition ${state}->${to} not allowed` };
  return { ok: true, state: to, audit: { from: state, to, actor, at: new Date().toISOString() } };
}