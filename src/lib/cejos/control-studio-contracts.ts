// Control Studio — TypeScript contracts mirroring the PostgreSQL schema
// from 004_autopilot_control_studio.sql. All data in the UI is SIMULATED.

export type ComponentLayer =
  | "control"
  | "api"
  | "services"
  | "data"
  | "edge"
  | "frontend";

export type ComponentStatus = "HEALTHY" | "DEGRADED" | "DOWN";

export type ConnectionProtocol =
  | "HTTP"
  | "SQL"
  | "REDIS"
  | "OUTBOX"
  | "TUNNEL"
  | "MCP";

export interface ArchitectureComponent {
  id: string;
  slug: string;
  name: string;
  layer: ComponentLayer;
  techStack: string;
  description: string;
  healthEndpoint?: string;
  status: ComponentStatus;
  isox: number;
  isoy: number;
}

export interface ArchitectureConnection {
  id: string;
  sourceId: string;
  targetId: string;
  protocol: ConnectionProtocol;
  isActive: boolean;
}

export type AgentAutonomy = "L0" | "L1" | "L2" | "L3";
export type AgentStatus = "ACTIVE" | "DISABLED" | "DEPRECATED";

export interface AgentManifest {
  id: string;
  agentId: string;
  name: string;
  division: string;
  version: string;
  capabilities: string[];
  allowedTools: string[];
  allowedRoles: string[];
  autonomyLevel: AgentAutonomy;
  timeoutSeconds: number;
  maxSteps: number;
  retryLimit: number;
  isPilotCore: boolean;
  status: AgentStatus;
  // 24h telemetry
  tokensUsed24h: number;
  costUsd24h: number;
  activeCalls1h: number;
}

export interface DelegationEdge {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  relation: string;
  activeCalls1h: number;
  lastDelegatedAt: string;
}

export type PolicyStage =
  | "DRAFT"
  | "LINTED"
  | "DRY_RUN_VERIFIED"
  | "QUORUM_PENDING"
  | "ACTIVE"
  | "ROLLED_BACK";

export interface PolicyVerificationRun {
  id: string;
  policyVersionId: string;
  policyLabel: string;
  buildNumber: number;
  linterPassed: boolean;
  linterErrors: string[];
  dryRunDeltas: { scope: string; affected: number; note: string }[];
  coveragePct: number;
  pipelineStage: PolicyStage;
  executedBy: string;
  createdAt: string;
}

export type TaskStatus =
  | "CREATED"
  | "QUEUED"
  | "PLANNING"
  | "POLICY_CHECK"
  | "RUNNING"
  | "WAITING_APPROVAL"
  | "RETRYING"
  | "COMPENSATING"
  | "FAILED"
  | "COMPLETED"
  | "CANCELLED";

export type StepPhase = "PLAN" | "EXECUTE" | "VERIFY" | "OUTPUT";
export type StepStatus = "completed" | "running" | "pending" | "failed";
export type GateType = "NONE" | "TOOL_CHECK" | "VERIFY_CHECK";

export interface TaskStep {
  id: string;
  taskId: string;
  stepOrder: number;
  phase: StepPhase;
  agentId: string;
  toolName: string;
  status: StepStatus;
  startOffsetMs: number;
  durationMs: number;
  gateType: GateType;
}

export interface AutopilotTask {
  id: string;
  requestText: string;
  status: TaskStatus;
  totalDurationMs: number;
  parallelRatioPct: number;
  retryCount: number;
  idempotencyKey: string;
  createdBy: string;
  createdAt: string;
  steps: TaskStep[];
  costUsd: number;
}

export type WaveTaskStatus =
  | "pending"
  | "queued"
  | "running"
  | "waiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

export interface WaveTask {
  id: string;
  waveIndex: number;
  dependsOnTaskIds: string[];
  assignedAgentId: string;
  roleTag: string;
  modelOverride?: string;
  approvalMode: "auto" | "review_first" | "quorum";
  status: WaveTaskStatus;
  estimatedCostUsd: number;
}

export interface OmnirouteLedgerEntry {
  id: string;
  taskId: string;
  agentId: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  success: boolean;
}

export interface CatalogContext {
  llmCircuitOpen: boolean;
  activeRegulations: string[];
  activeYear: number;
  rbacCapabilities: Record<string, boolean>;
  runtimeKnobs: {
    embeddingDimension: number;
    abstentionCosineThreshold: number;
    abstentionClusterMinCount: number;
    llmCircuitFailSec: number;
    retentionYears: number;
  };
}

export interface ControlStudioSnapshot {
  components: ArchitectureComponent[];
  connections: ArchitectureConnection[];
  agents: AgentManifest[];
  delegations: DelegationEdge[];
  policyRuns: PolicyVerificationRun[];
  tasks: AutopilotTask[];
  waveTasks: WaveTask[];
  ledger: OmnirouteLedgerEntry[];
  catalog: CatalogContext;
  generatedAt: string;
}
