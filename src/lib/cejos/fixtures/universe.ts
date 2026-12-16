import type { UniverseSnapshot, UniverseNode, UniverseEdge, ApprovalRequest } from "@/lib/cejos/contracts";

const nodes: UniverseNode[] = [
  // Central reasoning engine
  { id: "node-core", ref: { id: "core", kind: "model", label: "AUTOPILOT Core" }, state: "active", position: { x: 50, y: 42 } },

  // Agents
  { id: "agent-research", ref: { id: "agent-research", kind: "agent", label: "Research Agent" }, state: "active", position: { x: 25, y: 22 } },
  { id: "agent-code", ref: { id: "agent-code", kind: "agent", label: "Code Agent" }, state: "active", position: { x: 75, y: 22 } },
  { id: "agent-qa", ref: { id: "agent-qa", kind: "agent", label: "QA Agent" }, state: "idle", position: { x: 25, y: 68 } },
  { id: "agent-infra", ref: { id: "agent-infra", kind: "agent", label: "Infrastructure Agent" }, state: "degraded", position: { x: 75, y: 68 } },

  // Workers
  { id: "worker-r1", ref: { id: "worker-r1", kind: "worker", label: "Research Worker 1" }, state: "running", position: { x: 12, y: 14 } },
  { id: "worker-c1", ref: { id: "worker-c1", kind: "worker", label: "Code Worker 1" }, state: "running", position: { x: 88, y: 14 } },
  { id: "worker-qa1", ref: { id: "worker-qa1", kind: "worker", label: "QA Worker 1" }, state: "completed", position: { x: 12, y: 80 } },
  { id: "worker-i1", ref: { id: "worker-i1", kind: "worker", label: "Infra Worker 1" }, state: "failed", position: { x: 88, y: 80 } },

  // Tools
  { id: "tool-search", ref: { id: "tool-search", kind: "tool", label: "Search Tool" }, state: "available", position: { x: 5, y: 45 } },
  { id: "tool-lsp", ref: { id: "tool-lsp", kind: "tool", label: "LSP Tool" }, state: "available", position: { x: 95, y: 45 } },
  { id: "tool-browser", ref: { id: "tool-browser", kind: "tool", label: "Browser Tool" }, state: "available", position: { x: 50, y: 85 } },

  // Missions
  { id: "mission-01", ref: { id: "mission-01", kind: "mission", label: "Academic Audit" }, state: "executing", position: { x: 38, y: 55 } },
  { id: "mission-02", ref: { id: "mission-02", kind: "mission", label: "API Migration" }, state: "completed", position: { x: 62, y: 55 } },

  // Memory
  { id: "mem-kb", ref: { id: "mem-kb", kind: "memory", label: "Knowledge Base" }, state: "active", position: { x: 50, y: 10 } },

  // Model gateway
  { id: "model-llama", ref: { id: "model-llama", kind: "model", label: "llama.cpp Local" }, state: "active", position: { x: 50, y: 58 } },
];

const edges: UniverseEdge[] = [
  { id: "e1", sourceId: "node-core", targetId: "agent-research", relationship: "delegates" },
  { id: "e2", sourceId: "node-core", targetId: "agent-code", relationship: "delegates" },
  { id: "e3", sourceId: "node-core", targetId: "agent-qa", relationship: "delegates" },
  { id: "e4", sourceId: "node-core", targetId: "agent-infra", relationship: "delegates" },

  { id: "e5", sourceId: "agent-research", targetId: "worker-r1", relationship: "assigned_to" },
  { id: "e6", sourceId: "agent-code", targetId: "worker-c1", relationship: "assigned_to" },
  { id: "e7", sourceId: "agent-qa", targetId: "worker-qa1", relationship: "assigned_to" },
  { id: "e8", sourceId: "agent-infra", targetId: "worker-i1", relationship: "assigned_to" },

  { id: "e9", sourceId: "worker-r1", targetId: "tool-search", relationship: "invokes" },
  { id: "e10", sourceId: "worker-c1", targetId: "tool-lsp", relationship: "invokes" },
  { id: "e11", sourceId: "worker-qa1", targetId: "tool-browser", relationship: "invokes" },

  { id: "e12", sourceId: "mission-01", targetId: "agent-research", relationship: "depends_on" },
  { id: "e13", sourceId: "mission-01", targetId: "agent-code", relationship: "depends_on" },
  { id: "e14", sourceId: "mission-02", targetId: "agent-qa", relationship: "depends_on" },

  { id: "e15", sourceId: "agent-research", targetId: "mem-kb", relationship: "uses_memory" },
  { id: "e16", sourceId: "agent-code", targetId: "mem-kb", relationship: "uses_memory" },

  { id: "e17", sourceId: "node-core", targetId: "model-llama", relationship: "depends_on" },
  { id: "e18", sourceId: "agent-code", targetId: "model-llama", relationship: "depends_on" },
];

export const universeFixture: UniverseSnapshot = {
  generatedAt: new Date().toISOString(),
  nodes,
  edges,
};

// Canonical approvals data — single source of truth shared by the backend
// (mock-adapter.listApprovals) and the UI (approvals page). Roles are the
// same strings the UI displays (Operator / Security / SRE).
export const approvalsFixture: ApprovalRequest[] = [
  {
    id: "appr-001",
    missionId: "mission-01",
    action: "Deploy patched build to staging",
    target: "staging.academic.internal",
    requiredApproverRole: "SRE",
    policyVersion: "v3",
    expiresAt: "2h remaining",
    status: "pending",
  },
  {
    id: "appr-002",
    missionId: "mission-02",
    action: "Publish migration report",
    target: "reports.academic.internal",
    requiredApproverRole: "Operator",
    policyVersion: "v3",
    expiresAt: "—",
    status: "approved",
  },
  {
    id: "appr-003",
    missionId: "mission-03",
    action: "Access restricted document archive",
    target: "archive.internal (level 3)",
    requiredApproverRole: "Security",
    policyVersion: "v3",
    expiresAt: "45m remaining",
    status: "pending",
  },
];
