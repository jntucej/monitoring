// Knowledge Graph Studio — Mock data contracts
// These mirror the PostgreSQL schema from 003_knowledge_graph_and_memory.sql
// All data here is SIMULATED for UI development. In production, this would
// come from GET /api/v1/knowledge/graph with pgvector + RLS.

export type DocType = "REGULATION" | "CIRCULAR" | "CORRIGENDUM" | "PROCEDURE" | "POLICY";
export type DocStatus = "DRAFT" | "ACTIVE" | "SUPERSEDED" | "HISTORICAL" | "ARCHIVED";
export type DataClassification = "PUBLIC" | "INTERNAL" | "CONFIDENTIAL" | "RESTRICTED";
export type MemoryType = "WORKING" | "USER" | "INSTITUTIONAL" | "EPISODIC" | "OPERATIONAL";
export type MemoryStatus = "STAGED" | "CONFIRMED" | "EXPIRED" | "TOMBSTONED";
export type SessionStatus = "RUNNING" | "COMPLETED" | "WAITING_APPROVAL" | "FAILED" | "CANCELLED";
export type EdgeRelation =
  | "CITES"
  | "EXECUTED_BY"
  | "RETRIEVED_CHUNK"
  | "PRODUCED_MEMORY"
  | "PROMOTED_TO"
  | "TOMBSTONED_BY"
  | "SUPERSEDES"
  | "GOVERNS"
  | "DELEGATED_TO";
export type GapStatus = "OPEN" | "PROMOTED" | "DISMISSED";

export interface KnowledgeDocument {
  id: string;
  docType: DocType;
  docCode: string;
  title: string;
  regulationVersion: string;
  departmentScope: string;
  dataClassification: DataClassification;
  effectiveFrom: string; // ISO date
  effectiveTo: string | null; // null = open-ended
  status: DocStatus;
  supersededById?: string;
  createdBy: string;
  approvedBy: string;
  r2ObjectKey?: string;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  sectionRef: string;
  content: string;
  tombstonedAt?: string;
  supersededByRef?: string;
  confidence: number; // 0.000 - 1.000
}

export interface MemoryEntry {
  id: string;
  memoryType: MemoryType;
  agentId: string;
  sessionId?: string;
  title: string;
  content: string;
  sourceReference?: string;
  confidence: number;
  status: MemoryStatus;
  createdBy: string;
  approvedBy?: string;
  expiresAt?: string;
}

export interface AgentSession {
  id: string;
  agentId: string;
  division: string;
  status: SessionStatus;
  tokensUsed: number;
  estimatedCostUsd: number;
  durationMs: number;
  startedAt: string;
  completedAt?: string;
  steps: ExecutionStep[];
}

export interface ExecutionStep {
  stepIndex: number;
  stageLabel: string;
  toolName: string;
  status: "completed" | "running" | "failed" | "pending";
  latencyMs: number;
  evidenceRefs: string[];
}

export interface GraphEdge {
  id: string;
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  relation: EdgeRelation;
  weight: number;
}

export interface GapCluster {
  id: string;
  clusterLabel: string;
  abstentionCount: number;
  assignedRole: string;
  status: GapStatus;
  promotedMemoryId?: string;
}

export interface CatalogMeta {
  llmCircuitOpen: boolean;
  activeRegulations: string[];
  runtimeKnobs: {
    abstentionCosineThreshold: number;
    abstentionClusterMinCount: number;
    llmCircuitFailSec: number;
    retentionYears: number;
    embeddingDimension: number;
  };
}

export interface KnowledgeGraphSnapshot {
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  memory: MemoryEntry[];
  sessions: AgentSession[];
  edges: GraphEdge[];
  gaps: GapCluster[];
  catalog: CatalogMeta;
  generatedAt: string;
}
