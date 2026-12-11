/**
 * Typed reference contracts for infographics + the 5-link mutation chain.
 * Every infographic segment, table row, and KPI carries a `RecordRef` so
 * click-to-navigate routes straight into the target page / inspector /
 * FieldDetailDrawer with live audit context.
 */

// ── Entity types used by the monitoring core ───────────────────────────────
export type EntityKind =
  | "person"
  | "gate"
  | "terminal"
  | "anomaly"
  | "muster"
  | "muster_entry"
  | "policy_version"
  | "circular"
  | "knowledge_item"
  | "deadline_watch"
  | "outbox_event"
  | "audit_entry";

// ── Typed reference ─────────────────────────────────────────────────────────
export interface RecordRef {
  entityType: EntityKind;
  entityId: string;
  /** Optional tab/filters to pre-open on the destination. */
  tab?: string;
  filters?: Record<string, string>;
  /** Policy version / PIV snapshot context. */
  policyVersionId?: string;
}

// ── 5-link closed-loop contract ────────────────────────────────────────────
export interface ClosedLoopRecord {
  /** 1. Domain row — the state that changed. */
  domain: { table: string; pk: string; tenantId: string };
  /** 2. Idempotency key (ON CONFLICT DO NOTHING). */
  idempotencyKey?: string;
  /** 3. domain_outbox event_id + event_type + status. */
  outboxEventId?: string;
  outboxEventType?: string;
  outboxStatus?: "PENDING" | "DELIVERED" | "FAILED" | "RETRYING";
  /** 4. deadline_watch ref. */
  watchType?: string;
  watchEntityId?: string;
  /** 5. audit_trail ref (is_noted_audit, actor, action). */
  auditRef?: {
    actorId: string;
    actorRole: string;
    actionKey: string;
    isNotedAudit: boolean;
    reason?: string;
  };
}

// ── Semantic color tokens ───────────────────────────────────────────────────
export const SEMANTIC = {
  healthy:   "text-emerald-400 bg-emerald-500/15",
  present:   "text-emerald-400 bg-emerald-500/15",
  approved:  "text-emerald-400 bg-emerald-500/15",
  warning:   "text-amber-400 bg-amber-500/15",
  pending:   "text-amber-400 bg-amber-500/15",
  uncategorized: "text-amber-400 bg-amber-500/15",
  breach:    "text-rose-400 bg-rose-500/15",
  proxy:     "text-rose-400 bg-rose-500/15",
  deadLetter:"text-rose-400 bg-rose-500/15",
  neutral:   "text-slate-400 bg-slate-500/15",
  absent:    "text-slate-400 bg-slate-500/15",
  superseded:"text-slate-400 bg-slate-500/15",
} as const;

// ── Infographic data shapes ─────────────────────────────────────────────────
export interface SegmentedPresenceSlice {
  label: "PRESENT" | "ABSENT" | "ON_PASS" | "UNMATCHED_PUNCH" | "UNCATEGORIZED";
  count: number;
  ref: RecordRef;
}

export interface TaxonomyBreakdownRow {
  key: string;
  label: string;
  present: number;
  absent: number;
  onPass: number;
  targetMins?: number;
  ref: RecordRef;
}

export interface GateFlowCell {
  gate: string;
  hour: number; // 0..23
  inCount: number;
  outCount: number;
  dwellMins: number;
  ref: RecordRef;
}

export interface AnomalyWatchRow {
  anomalyType: string;
  openCount: number;
  resolvedToday: number;
  avgSlaMins: number;
  ref: RecordRef;
}

export interface MusterGaugeSlice {
  group: string; // block / dept / "Uncategorized"
  total: number;
  safe: number;
  needsAssistance: number;
  unaccounted: number;
  ref: RecordRef;
}

export interface SlaBottleneckRow {
  stage: string;
  p50Mins: number;
  p90Mins: number;
  activeDelegates: number;
  overdueWatches: number;
  ref: RecordRef;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
export function makeRef(
  entityType: EntityKind,
  entityId: string,
  opts?: { tab?: string; filters?: Record<string, string>; policyVersionId?: string },
): RecordRef {
  return { entityType, entityId, ...opts };
}

export function recordHref(ref: RecordRef): string {
  // Route into the canonical destination per entity kind.
  switch (ref.entityType) {
    case "person":       return `/record/user/${ref.entityId}`;
    case "muster":       return `/admin/muster?event=${ref.entityId}`;
    case "muster_entry": return `/supervisor/muster?muster=${ref.entityId}&person=${ref.entityId}`;
    case "anomaly":      return `/admin/anomalies?anomaly=${ref.entityId}&tab=${ref.tab ?? "detail"}`;
    case "gate":         return `/supervisor/gates?gate=${ref.entityId}`;
    case "terminal":     return `/sysadmin?device=${ref.entityId}`;
    case "policy_version": return `/sysadmin/policies?version=${ref.entityId}`;
    case "circular":     return `/principal/circulars?circular=${ref.entityId}`;
    case "knowledge_item": return `/sysadmin/knowledge?item=${ref.entityId}`;
    case "deadline_watch": return `/sysadmin/kernel?watch=${ref.entityId}`;
    case "outbox_event": return `/sysadmin/kernel?outbox=${ref.entityId}`;
    case "audit_entry":  return `/sysadmin/audit?entry=${ref.entityId}`;
    default:             return `/record/${ref.entityType}/${ref.entityId}`;
  }
}
