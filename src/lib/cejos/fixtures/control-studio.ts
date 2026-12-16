// Simulated fixture data for the 6-dashboard Control Studio.
// Mirrors what GET /api/v1/control-studio would return from PostgreSQL +
// Prometheus + OmniRoute + domain_outbox in production.

import type { ControlStudioSnapshot } from "@/lib/cejos/control-studio-contracts";

export const controlStudioFixture: ControlStudioSnapshot = {
  generatedAt: "2026-12-06T00:00:00Z",
  components: [
    { id: "comp-001", slug: "autopilot-core", name: "AUTOPILOT Core", layer: "control", techStack: "Python · FastAPI", description: "Mission orchestration and agent runtime", status: "HEALTHY", isox: 1, isoy: 0, healthEndpoint: "/healthz" },
    { id: "comp-002", slug: "omniroute", name: "OmniRoute Gateway", layer: "control", techStack: "Go · Envoy", description: "Task-based model routing with cost metering", status: "HEALTHY", isox: 1, isoy: 1 },
    { id: "comp-003", slug: "policy-engine", name: "Policy Engine", layer: "control", techStack: "Rust · JSONLogic", description: "Deterministic RBAC + ABAC + capability gating", status: "HEALTHY", isox: 1, isoy: 2 },
    { id: "comp-004", slug: "postgres", name: "PostgreSQL + pgvector", layer: "data", techStack: "Postgres 16", description: "Authoritative records with strict tenant RLS", status: "HEALTHY", isox: 0, isoy: 1, healthEndpoint: "/pg_isready" },
    { id: "comp-005", slug: "redis", name: "Redis Streams", layer: "data", techStack: "Redis 7", description: "domain_outbox relay + event streams", status: "HEALTHY", isox: 0, isoy: 2 },
    { id: "comp-006", slug: "worker-pool", name: "Worker Pool", layer: "edge", techStack: "Python · FastAPI", description: "Sandboxed task execution (6/8 active)", status: "DEGRADED", isox: 2, isoy: 1 },
    { id: "comp-007", slug: "gate-monitor", name: "Gate Monitor", layer: "edge", techStack: "Rust · MQTT", description: "H0201 biometric punch capture + 300s debounce", status: "HEALTHY", isox: 2, isoy: 2 },
    { id: "comp-008", slug: "web-frontend", name: "Web Workbench", layer: "frontend", techStack: "Next.js · HeroUI", description: "19 role workbenches, dark operational canvas", status: "HEALTHY", isox: 0, isoy: 0 },
    { id: "comp-009", slug: "r2-archive", name: "Cloudflare R2", layer: "data", techStack: "S3-compatible", description: "8-year cold archive for NAAC/NBA/NIRF audits", status: "HEALTHY", isox: 2, isoy: 0 },
    { id: "comp-010", slug: "prometheus", name: "Prometheus + Grafana", layer: "edge", techStack: "Go", description: "4-dimension observability: infra, agent, intelligence, ops", status: "HEALTHY", isox: 0, isoy: 2 },
  ],
  connections: [
    { id: "conn-001", sourceId: "comp-001", targetId: "comp-002", protocol: "MCP", isActive: true },
    { id: "conn-002", sourceId: "comp-001", targetId: "comp-003", protocol: "HTTP", isActive: true },
    { id: "conn-003", sourceId: "comp-001", targetId: "comp-004", protocol: "SQL", isActive: true },
    { id: "conn-004", sourceId: "comp-001", targetId: "comp-005", protocol: "REDIS", isActive: true },
    { id: "conn-005", sourceId: "comp-002", targetId: "comp-006", protocol: "HTTP", isActive: true },
    { id: "conn-006", sourceId: "comp-006", targetId: "comp-007", protocol: "TUNNEL", isActive: true },
    { id: "conn-007", sourceId: "comp-008", targetId: "comp-001", protocol: "HTTP", isActive: true },
    { id: "conn-008", sourceId: "comp-005", targetId: "comp-009", protocol: "OUTBOX", isActive: true },
    { id: "conn-009", sourceId: "comp-010", targetId: "comp-006", protocol: "MCP", isActive: true },
  ],
  agents: [
    { id: "am-001", agentId: "principal", name: "Principal Executive", division: "Administration", version: "0.1.0", capabilities: ["policy_studio", "rollover_wizard", "emergency_telemetry"], allowedTools: ["policy.dry_run", "audit.export", "telemetry.query"], allowedRoles: ["PRINCIPAL", "SYSADMIN"], autonomyLevel: "L2", timeoutSeconds: 300, maxSteps: 20, retryLimit: 2, isPilotCore: true, status: "ACTIVE", tokensUsed24h: 12400, costUsd24h: 0.62, activeCalls1h: 3 },
    { id: "am-002", agentId: "academic", name: "Academic Regulations", division: "Academic", version: "0.1.0", capabilities: ["regulation_lookup", "eligibility_compute", "condonation_check"], allowedTools: ["pgvector.search", "jsonlogic.evaluate"], allowedRoles: ["HOD", "OIE", "FACULTY"], autonomyLevel: "L0", timeoutSeconds: 120, maxSteps: 8, retryLimit: 3, isPilotCore: true, status: "ACTIVE", tokensUsed24h: 8200, costUsd24h: 0.41, activeCalls1h: 7 },
    { id: "am-003", agentId: "helpdesk", name: "University Helpdesk", division: "Student Services", version: "0.1.0", capabilities: ["kb_retrieval", "ticket_routing", "faq_staging"], allowedTools: ["pgvector.search", "bridge.send", "memory.write_episodic"], allowedRoles: ["STUDENT", "FACULTY", "STAFF"], autonomyLevel: "L0", timeoutSeconds: 60, maxSteps: 12, retryLimit: 3, isPilotCore: true, status: "ACTIVE", tokensUsed24h: 24800, costUsd24h: 1.24, activeCalls1h: 18 },
    { id: "am-004", agentId: "reporting", name: "Reporting & Analytics", division: "Intelligence", version: "0.1.0", capabilities: ["naac_export", "attendance_analytics", "risk_scoring"], allowedTools: ["sql.aggregate", "chart.render"], allowedRoles: ["OIE", "HOD"], autonomyLevel: "L1", timeoutSeconds: 180, maxSteps: 10, retryLimit: 2, isPilotCore: true, status: "ACTIVE", tokensUsed24h: 5600, costUsd24h: 0.28, activeCalls1h: 2 },
    { id: "am-005", agentId: "infra", name: "Infrastructure", division: "Infrastructure", version: "0.1.0", capabilities: ["health_check", "deploy_monitor", "gate_monitor", "log_ingest"], allowedTools: ["prometheus.query", "docker.inspect"], allowedRoles: ["SYSADMIN"], autonomyLevel: "L0", timeoutSeconds: 90, maxSteps: 6, retryLimit: 4, isPilotCore: true, status: "ACTIVE", tokensUsed24h: 3100, costUsd24h: 0.16, activeCalls1h: 1 },
    { id: "am-006", agentId: "exam", name: "Examination", division: "Examination", version: "0.0.1", capabilities: ["hall_ticket", "result_publish"], allowedTools: ["sql.query", "bridge.send"], allowedRoles: ["CONTROLLER_EXAM"], autonomyLevel: "L2", timeoutSeconds: 120, maxSteps: 8, retryLimit: 1, isPilotCore: false, status: "DISABLED", tokensUsed24h: 0, costUsd24h: 0, activeCalls1h: 0 },
    { id: "am-007", agentId: "hostel", name: "Hostel", division: "Student Services", version: "0.1.0", capabilities: ["outing_pass", "mess_rebate", "curfew_watch"], allowedTools: ["jsonlogic.evaluate", "bridge.send"], allowedRoles: ["HOSTEL_WARDEN"], autonomyLevel: "L1", timeoutSeconds: 60, maxSteps: 10, retryLimit: 3, isPilotCore: false, status: "ACTIVE", tokensUsed24h: 4200, costUsd24h: 0.21, activeCalls1h: 4 },
    { id: "am-008", agentId: "security", name: "Security", division: "Infrastructure", version: "0.0.1", capabilities: ["ragging_patrol", "emergency_dispatch"], allowedTools: ["prometheus.query"], allowedRoles: ["SECURITY_OFFICER"], autonomyLevel: "L2", timeoutSeconds: 120, maxSteps: 6, retryLimit: 2, isPilotCore: false, status: "DEPRECATED", tokensUsed24h: 0, costUsd24h: 0, activeCalls1h: 0 },
  ],
  delegations: [
    { id: "del-001", fromAgentId: "helpdesk", toAgentId: "academic", relation: "forwards_to", activeCalls1h: 4, lastDelegatedAt: "2026-12-06T09:12:00Z" },
    { id: "del-002", fromAgentId: "principal", toAgentId: "reporting", relation: "requests_export", activeCalls1h: 1, lastDelegatedAt: "2026-12-06T08:45:00Z" },
    { id: "del-003", fromAgentId: "infra", toAgentId: "security", relation: "escalates_to", activeCalls1h: 0, lastDelegatedAt: "2026-12-05T14:22:00Z" },
    { id: "del-004", fromAgentId: "helpdesk", toAgentId: "hostel", relation: "routes_to", activeCalls1h: 2, lastDelegatedAt: "2026-12-06T09:30:00Z" },
  ],
  policyRuns: [
    { id: "pr-001", policyVersionId: "pv-001", policyLabel: "Attendance Buffer v2026.1", buildNumber: 4, linterPassed: true, linterErrors: [], dryRunDeltas: [{ scope: "CSE · 3rd Year", affected: 12, note: "3 students in 65-74% range" }, { scope: "All UG", affected: 245, note: "no status changes" }], coveragePct: 94.2, pipelineStage: "ACTIVE", executedBy: "operator-academics", createdAt: "2026-11-20T10:00:00Z" },
    { id: "pr-002", policyVersionId: "pv-002", policyLabel: "Fee Slab M.Tech Self-Financed", buildNumber: 2, linterPassed: false, linterErrors: ["Cohort 2025-26 has no fee rule", "Escalation chain references retired role: FIN_OFFICER"], dryRunDeltas: [], coveragePct: 61.8, pipelineStage: "DRAFT", executedBy: "operator-finance", createdAt: "2026-12-01T14:30:00Z" },
    { id: "pr-003", policyVersionId: "pv-003", policyLabel: "Hostel Outing Pass Quota 2026", buildNumber: 1, linterPassed: true, linterErrors: [], dryRunDeltas: [{ scope: "Boys Hostel", affected: 48, note: "no changes" }, { scope: "Girls Hostel", affected: 41, note: "no changes" }], coveragePct: 100.0, pipelineStage: "QUORUM_PENDING", executedBy: "operator-hostel", createdAt: "2026-12-04T09:00:00Z" },
  ],
  tasks: [
    { id: "task-001", requestText: "Audit CSE 3rd year attendance and generate hall ticket eligibility report", status: "COMPLETED", totalDurationMs: 42300, parallelRatioPct: 34.0, retryCount: 0, idempotencyKey: "idem-20261206-001", createdBy: "operator-academics", createdAt: "2026-12-06T08:00:00Z", costUsd: 0.18, steps: [
      { id: "ts-001", taskId: "task-001", stepOrder: 0, phase: "PLAN", agentId: "academic", toolName: "omniroute.plan", status: "completed", startOffsetMs: 0, durationMs: 1200, gateType: "NONE" },
      { id: "ts-002", taskId: "task-001", stepOrder: 1, phase: "EXECUTE", agentId: "academic", toolName: "pgvector.search", status: "completed", startOffsetMs: 1400, durationMs: 480, gateType: "NONE" },
      { id: "ts-003", taskId: "task-001", stepOrder: 2, phase: "EXECUTE", agentId: "academic", toolName: "jsonlogic.evaluate", status: "completed", startOffsetMs: 2000, durationMs: 180, gateType: "TOOL_CHECK" },
      { id: "ts-004", taskId: "task-001", stepOrder: 3, phase: "VERIFY", agentId: "qa", toolName: "evidence.verify", status: "completed", startOffsetMs: 2300, durationMs: 890, gateType: "VERIFY_CHECK" },
      { id: "ts-005", taskId: "task-001", stepOrder: 4, phase: "OUTPUT", agentId: "reporting", toolName: "chart.render", status: "completed", startOffsetMs: 3400, durationMs: 210, gateType: "NONE" },
    ]},
    { id: "task-002", requestText: "Generate NAAC evidence pack for CSE department", status: "RUNNING", totalDurationMs: 18400, parallelRatioPct: 52.0, retryCount: 1, idempotencyKey: "idem-20261206-002", createdBy: "operator-oie", createdAt: "2026-12-06T09:30:00Z", costUsd: 0.09, steps: [
      { id: "ts-006", taskId: "task-002", stepOrder: 0, phase: "PLAN", agentId: "reporting", toolName: "omniroute.plan", status: "completed", startOffsetMs: 0, durationMs: 900, gateType: "NONE" },
      { id: "ts-007", taskId: "task-002", stepOrder: 1, phase: "EXECUTE", agentId: "reporting", toolName: "sql.aggregate", status: "completed", startOffsetMs: 1100, durationMs: 2400, gateType: "NONE" },
      { id: "ts-008", taskId: "task-002", stepOrder: 2, phase: "EXECUTE", agentId: "reporting", toolName: "r2.export", status: "running", startOffsetMs: 3600, durationMs: 0, gateType: "NONE" },
      { id: "ts-009", taskId: "task-002", stepOrder: 3, phase: "VERIFY", agentId: "qa", toolName: "evidence.verify", status: "pending", startOffsetMs: 0, durationMs: 0, gateType: "VERIFY_CHECK" },
    ]},
    { id: "task-003", requestText: "Migrate 2025 exam results to new schema", status: "WAITING_APPROVAL", totalDurationMs: 0, parallelRatioPct: 0, retryCount: 0, idempotencyKey: "idem-20261205-003", createdBy: "operator-exams", createdAt: "2026-12-05T16:00:00Z", costUsd: 0, steps: [
      { id: "ts-010", taskId: "task-003", stepOrder: 0, phase: "PLAN", agentId: "exam", toolName: "omniroute.plan", status: "completed", startOffsetMs: 0, durationMs: 600, gateType: "NONE" },
      { id: "ts-011", taskId: "task-003", stepOrder: 1, phase: "EXECUTE", agentId: "exam", toolName: "sql.migrate", status: "pending", startOffsetMs: 0, durationMs: 0, gateType: "TOOL_CHECK" },
    ]},
  ],
  waveTasks: [
    { id: "wt-001", waveIndex: 1, dependsOnTaskIds: [], assignedAgentId: "academic", roleTag: "HOD · CSE", approvalMode: "auto", status: "completed", estimatedCostUsd: 0.08 },
    { id: "wt-002", waveIndex: 1, dependsOnTaskIds: [], assignedAgentId: "helpdesk", roleTag: "Student Services", approvalMode: "auto", status: "completed", estimatedCostUsd: 0.12 },
    { id: "wt-003", waveIndex: 2, dependsOnTaskIds: ["wt-001"], assignedAgentId: "reporting", roleTag: "OIE Cell", approvalMode: "review_first", status: "running", estimatedCostUsd: 0.22 },
    { id: "wt-004", waveIndex: 2, dependsOnTaskIds: ["wt-002"], assignedAgentId: "hostel", roleTag: "Hostel Warden", approvalMode: "auto", status: "completed", estimatedCostUsd: 0.05 },
    { id: "wt-005", waveIndex: 3, dependsOnTaskIds: ["wt-003", "wt-004"], assignedAgentId: "principal", roleTag: "PRINCIPAL", approvalMode: "quorum", status: "pending", estimatedCostUsd: 0.15 },
  ],
  ledger: [
    { id: "lg-001", taskId: "task-001", agentId: "academic", provider: "omniroute", model: "gpt-5.4", inputTokens: 3200, outputTokens: 1800, latencyMs: 2400, estimatedCostUsd: 0.09, success: true },
    { id: "lg-002", taskId: "task-001", agentId: "qa", provider: "omniroute", model: "claude-sonnet-4", inputTokens: 800, outputTokens: 400, latencyMs: 890, estimatedCostUsd: 0.04, success: true },
    { id: "lg-003", taskId: "task-002", agentId: "reporting", provider: "omniroute", model: "gpt-5.4", inputTokens: 2100, outputTokens: 1400, latencyMs: 1800, estimatedCostUsd: 0.07, success: true },
  ],
  catalog: {
    llmCircuitOpen: false,
    activeRegulations: ["pv-001", "pv-003"],
    activeYear: 2026,
    rbacCapabilities: {
      topology_mutate: true,
      policy_publish: false,
      task_create: true,
      wave_execute: true,
      agent_delegate: true,
      governance_edit: false,
    },
    runtimeKnobs: {
      embeddingDimension: 768,
      abstentionCosineThreshold: 0.15,
      abstentionClusterMinCount: 3,
      llmCircuitFailSec: 60,
      retentionYears: 8,
    },
  },
};
