/**
 * CEJ OS / AUTOPILOT control-plane contracts.
 *
 * The Rust crate `autopilot-core` is the source of truth for mission state.
 * The `MissionState` union and the transition table in `mission-states.ts`
 * mirror `autopilot/crates/autopilot-core/src/mission.rs` and
 * `state/lifecycle.rs`. Keep them in sync when the Rust enum changes.
 */
export type RuntimeMode = "mock" | "live";

export type MissionState =
  | "created"
  | "queued"
  | "context_assembly"
  | "planning"
  | "policy_check"
  | "executing"
  | "waiting_approval"
  | "retrying"
  | "retry_scheduled"
  | "validating"
  | "paused"
  | "suspended"
  | "cancel_requested"
  | "blocked"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired";

export type VerificationState =
  | "not_started"
  | "pending"
  | "passed"
  | "failed"
  | "inconclusive";

export type AgentState = "idle" | "active" | "waiting" | "degraded" | "unavailable";

export type WorkerState =
  | "created"
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "timed_out";

export type ObjectRef = {
  id: string;
  kind: "agent" | "worker" | "tool" | "mission" | "memory" | "model" | "gate";
  label: string;
};

export interface Mission {
  id: string;
  tenantId?: string;
  objective: string;
  state: MissionState;
  verification: VerificationState;
  initiator: string;
  missionType: string;
  assignedAgentIds: string[];
  workerTaskIds: string[];
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  resourceBudget: {
    cpuLimit?: number;
    memoryLimitBytes?: number;
    timeoutSeconds: number;
    maxContextTokens: number;
  };
  resourceUsage?: {
    cpuPercent?: number;
    memoryBytes?: number;
    elapsedMs?: number;
  };
  lastEventId?: string;
}

export interface Agent {
  id: string;
  name: string;
  description: string;
  agentType: string;
  state: AgentState;
  capabilities: string[];
  permittedToolIds: string[];
  assignedMissionIds: string[];
  memoryNamespaceIds: string[];
  modelId?: string;
}

export interface Worker {
  id: string;
  missionId: string;
  taskId: string;
  workerType: "code" | "infrastructure" | "research" | "qa";
  state: WorkerState;
  startedAt?: string;
  completedAt?: string;
  resourceLimits: {
    cpu?: number;
    memoryBytes?: number;
    timeoutSeconds: number;
  };
  observedUsage?: {
    cpuPercent?: number;
    memoryBytes?: number;
  };
  exitCode?: number;
  artifactIds: string[];
}

export interface ToolDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  capabilities: string[];
  riskClass: string;
  sideEffectClass: string;
  enabled: boolean;
}

export interface UniverseNode {
  id: string;
  ref: ObjectRef;
  state: string;
  position?: { x: number; y: number };
}

export interface UniverseEdge {
  id: string;
  sourceId: string;
  targetId: string;
  relationship:
    | "delegates"
    | "assigned_to"
    | "invokes"
    | "uses_memory"
    | "depends_on";
  state?: string;
}

export interface UniverseSnapshot {
  generatedAt: string;
  nodes: UniverseNode[];
  edges: UniverseEdge[];
}

export interface RuntimeEvent {
  id: string;
  missionId?: string;
  tenantId?: string;
  correlationId?: string;
  causationId?: string;
  type: string;
  occurredAt: string;
  producer: string;
  payload: Record<string, unknown>;
}

export interface Evidence {
  id: string;
  missionId: string;
  evidenceType: string;
  description: string;
  source: string;
  createdAt: string;
  verification: VerificationState;
  artifactUri?: string;
}

export interface ApprovalRequest {
  id: string;
  missionId: string;
  action: string;
  target: string;
  requiredApproverRole: string;
  policyVersion: string;
  expiresAt: string;
  status: "pending" | "approved" | "rejected" | "expired";
}

export interface MissionListQuery {
  state?: MissionState[];
  search?: string;
  limit?: number;
  cursor?: string;
}

export interface CreateMissionInput {
  objective: string;
  missionType: string;
  constraints: Record<string, unknown>;
  acceptanceCriteria: string[];
}

/**
 * Raised when a capability exists in the mock adapter but has no real backend
 * in live mode. Live mode never silently falls back to fixture data.
 */
export class CapabilityUnavailableError extends Error {
  readonly capability: string;
  constructor(capability: string, detail?: string) {
    super(
      detail ??
        `"${capability}" is not available in live mode. The AUTOPILOT control plane does not expose a backing endpoint for it yet.`
    );
    this.name = "CapabilityUnavailableError";
    this.capability = capability;
  }
}

export interface AutopilotDataAdapter {
  readonly mode: RuntimeMode;
  getUniverse(): Promise<UniverseSnapshot>;
  listMissions(query?: MissionListQuery): Promise<{ items: Mission[]; nextCursor?: string }>;
  getMission(id: string): Promise<Mission>;
  createMission(input: CreateMissionInput): Promise<Mission>;
  transitionMission(id: string, to: MissionState): Promise<Mission>;
  listAgents(): Promise<Agent[]>;
  getAgent(id: string): Promise<Agent>;
  listWorkers(): Promise<Worker[]>;
  getWorker(id: string): Promise<Worker>;
  listTools(): Promise<ToolDefinition[]>;
  listMissionEvents(missionId: string): Promise<RuntimeEvent[]>;
  listEvidence(missionId: string): Promise<Evidence[]>;
  listApprovals(): Promise<ApprovalRequest[]>;
  decideApproval(
    id: string,
    decision: "approved" | "rejected",
    reason?: string
  ): Promise<ApprovalRequest>;
  subscribeToEvents(
    onEvent: (event: RuntimeEvent) => void,
    onConnectionChange: (connected: boolean) => void
  ): () => void;
}
