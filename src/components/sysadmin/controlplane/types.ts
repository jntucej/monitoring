/**
 * SysAdmin Control Plane — shared types.
 *
 * Zero-hardcoding: every value on these types arrives from
 *   GET /api/config/catalog  +  GET /api/sysadmin/state (+ the /api/sysadmin/*
 * mutation routes). No number, label, or version string is baked into the UI.
 */

/** A segment of the Kernel Throughput / KPI telemetry strip. */
export interface TelemetrySegment {
  id: string;
  label: string;
  sublabel?: string;
  value: string;
  status: "ok" | "warn" | "error" | "muted";
  spark?: string;
}

/**
 * One sample of the dual-curve throughput chart.
 *
 * Honest-by-construction: when a poll's kernel counters are unavailable the
 * sample records `kernel: null` (rendered as a gap / "—"), NEVER a fabricated
 * 0. `agent`/`kernel` are the real outbox counter readings for that poll.
 */
export interface ThroughputPoint {
  t: string;
  agent: number | null;
  kernel: number | null;
}

/** A Campus node (org unit / facility) for the radial cluster. */
export interface CampusNode {
  code: string;
  name: string;
  kind: string;
  /**
   * Liveness of the node. Catalog org-units/facilities carry NO liveness
   * signal, so this is "unknown" — the UI must render that as "no liveness
   * data", never as a fabricated "online".
   */
  status: "online" | "degraded" | "offline" | "unknown";
  metricLabel: string;
  metricValue: string;
}

/** One row of the filterable domain_outbox DLQ. */
export interface DlqRow {
  id: string;
  eventType: string;
  attempts: number;
  lastError: string | null;
  payload: string | null;
  createdAt: string;
}

/** One integration_adapters row. */
export interface AdapterRow {
  adapterKey: string;
  direction: string;
  status: string;
  transportKind: string;
  idempotencyKeyTemplate: string;
}

/** One runtime_profiles row. */
export interface RuntimeProfileRow {
  profileKey: string;
  version: number;
  status: string;
  configJson: Record<string, unknown>;
}

/** One form_schemas row. */
export interface FormSchemaRow {
  key: string;
  name: string;
  description?: string;
  jsonSchema: Record<string, unknown>;
  uiSchema: Record<string, unknown>;
  workflowCode?: string | null;
  bypassStaging: boolean;
}

/** One active academic regulation (read-only Custodian view). */
export interface RegulationRow {
  code: string;
  version: number;
  status: string;
}

/** A 1-Click Topology mutation result. */
export interface TopologyResult {
  success: boolean;
  action: string;
  outboxEvent?: string;
  note?: string;
}

/** The full payload of GET /api/sysadmin/state (subset the control plane renders). */
export interface SysadminStateSlice {
  identity?: { name: string | null; role: string };
  kernel?: {
    outbox: { pending: number; sent: number; deadLetter: number; total: number };
    llmCircuit: { open: boolean; lastProbeAt: string | null; consecutiveFailures: number };
  };
  outboxDlq: DlqRow[];
  runtimeProfiles: RuntimeProfileRow[];
  adapters: AdapterRow[];
}
