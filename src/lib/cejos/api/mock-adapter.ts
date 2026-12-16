import type {
  AutopilotDataAdapter,
  UniverseSnapshot,
  Mission,
  MissionListQuery,
  Agent,
  Worker,
  ToolDefinition,
  RuntimeEvent,
  Evidence,
  ApprovalRequest,
  MissionState,
} from "../contracts";
import { universeFixture, approvalsFixture } from "../fixtures/universe";
import {
  missionsFixture,
  agentsFixture,
  workersFixture,
  toolsFixture,
  eventsFixture,
  evidenceFixture,
} from "../fixtures/missions";
import {
  canTransition,
  isTerminalMissionState,
  stateEventType,
  MISSION_STATES,
} from "../mission-states";

/**
 * In-memory mock adapter for CEJ OS.
 *
 * Mutations (mission creation, lifecycle transitions, approval decisions) are
 * persisted for the lifetime of the browser session and emit real events to
 * subscribers. This is explicitly labelled "mock" in the UI — it never
 * pretends to be a live backend.
 */

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const missions: Mission[] = clone(missionsFixture);
const agents: Agent[] = clone(agentsFixture);
const workers: Worker[] = clone(workersFixture);
const tools: ToolDefinition[] = clone(toolsFixture);
const events: RuntimeEvent[] = clone(eventsFixture);
const evidence: Evidence[] = clone(evidenceFixture);
const approvals: ApprovalRequest[] = clone(approvalsFixture);

const listeners = new Set<(event: RuntimeEvent) => void>();
let eventSeq = events.length;

function nowIso() {
  return new Date().toISOString();
}

function emit(event: Omit<RuntimeEvent, "id" | "occurredAt">): RuntimeEvent {
  eventSeq += 1;
  const full: RuntimeEvent = {
    ...event,
    id: `evt-${String(eventSeq).padStart(3, "0")}`,
    occurredAt: nowIso(),
  };
  events.push(full);
  for (const listener of listeners) {
    try {
      listener(full);
    } catch {
      /* a broken subscriber must not break the emitter */
    }
  }
  return full;
}

function findMission(id: string): Mission {
  const mission = missions.find((m) => m.id === id);
  if (!mission) throw new Error(`Mission not found: ${id}`);
  return mission;
}

function universeForCurrentState(): UniverseSnapshot {
  const snapshot = clone(universeFixture);
  const knownIds = new Set(snapshot.nodes.filter((n) => n.ref.kind === "mission").map((n) => n.id));
  for (const mission of missions) {
    if (knownIds.has(mission.id)) {
      const node = snapshot.nodes.find((n) => n.id === mission.id);
      if (node) node.state = mission.state;
      continue;
    }
    const index = snapshot.nodes.filter((n) => n.ref.kind === "mission").length;
    const nodeId = mission.id;
    snapshot.nodes.push({
      id: nodeId,
      ref: { id: mission.id, kind: "mission", label: mission.objective.slice(0, 36) },
      state: mission.state,
      position: { x: 30 + ((index * 17) % 40), y: 62 + ((index * 11) % 22) },
    });
    const core = snapshot.nodes.find((n) => n.id === "node-core");
    if (core) {
      snapshot.edges.push({
        id: `edge-${nodeId}-core`,
        sourceId: nodeId,
        targetId: core.id,
        relationship: "depends_on",
      });
    }
  }
  for (const node of snapshot.nodes) {
    if (node.ref.kind === "agent") {
      const agent = agents.find((a) => a.id === node.ref.id);
      if (agent) node.state = agent.state;
    }
    if (node.ref.kind === "worker") {
      const worker = workers.find((w) => w.id === node.ref.id);
      if (worker) node.state = worker.state;
    }
  }
  snapshot.generatedAt = nowIso();
  return snapshot;
}

function filteredMissions(query?: MissionListQuery) {
  let items = [...missions];
  if (query?.state && query.state.length > 0) {
    items = items.filter((m) => query.state!.includes(m.state));
  }
  if (query?.search) {
    const s = query.search.toLowerCase();
    items = items.filter(
      (m) => m.objective.toLowerCase().includes(s) || m.id.toLowerCase().includes(s)
    );
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const start = query?.cursor ? Number(query.cursor) || 0 : 0;
  const limit = query?.limit ?? items.length;
  const page = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : undefined;
  return { items: page, nextCursor: next };
}

export const mockAdapter: AutopilotDataAdapter & {
  readonly snapshotVersion: string;
} = {
  mode: "mock" as const,
  snapshotVersion: "mock-session",

  async getUniverse(): Promise<UniverseSnapshot> {
    return universeForCurrentState();
  },

  async listMissions(query) {
    return filteredMissions(query);
  },

  async getMission(id: string): Promise<Mission> {
    return clone(findMission(id));
  },

  async createMission(input) {
    const timestamp = nowIso();
    const newMission: Mission = {
      id: `mission-${Date.now()}`,
      objective: input.objective,
      state: "created",
      verification: "not_started",
      initiator: "operator-akarsh",
      missionType: input.missionType || "general",
      assignedAgentIds: [],
      workerTaskIds: [],
      createdAt: timestamp,
      updatedAt: timestamp,
      resourceBudget: {
        timeoutSeconds: 3600,
        maxContextTokens: 500000,
      },
    };
    missions.unshift(newMission);
    const evt = emit({
      missionId: newMission.id,
      type: "mission.created",
      producer: "autopilot-core",
      payload: {
        objective: newMission.objective,
        missionType: newMission.missionType,
        constraints: input.constraints,
        acceptanceCriteria: input.acceptanceCriteria,
      },
    });
    newMission.lastEventId = evt.id;
    return clone(newMission);
  },

  async transitionMission(id: string, to: MissionState): Promise<Mission> {
    const mission = findMission(id);
    if (!MISSION_STATES.includes(to)) {
      throw new Error(`Unknown mission state: ${to}`);
    }
    if (!canTransition(mission.state, to)) {
      throw new Error(
        `Illegal transition: ${mission.state} → ${to} (rejected by lifecycle state machine)`
      );
    }
    const from = mission.state;
    mission.state = to;
    mission.updatedAt = nowIso();
    if (to === "executing" && !mission.startedAt) mission.startedAt = nowIso();
    if (to === "completed" || to === "failed" || to === "cancelled" || to === "expired") {
      mission.completedAt = nowIso();
      if (to === "completed") mission.verification = "passed";
    }
    if (to === "cancelled") {
      for (const approval of approvals) {
        if (approval.missionId === id && approval.status === "pending") {
          approval.status = "expired";
        }
      }
    }
    const evt = emit({
      missionId: id,
      type: stateEventType(to),
      producer: "autopilot-core",
      payload: { from, to },
    });
    mission.lastEventId = evt.id;
    if (to === "completed") {
      const evidenceEvent: Evidence = {
        id: `ev-${Date.now()}`,
        missionId: id,
        evidenceType: "verification",
        description: "Mission completed and passed verification in mock runtime",
        source: "autopilot-core",
        createdAt: nowIso(),
        verification: "passed",
      };
      evidence.push(evidenceEvent);
      emit({
        missionId: id,
        type: "evidence.recorded",
        producer: "autopilot-core",
        payload: { evidenceId: evidenceEvent.id, evidenceType: evidenceEvent.evidenceType },
      });
    }
    return clone(mission);
  },

  async listAgents(): Promise<Agent[]> {
    return clone(agents);
  },

  async getAgent(id: string): Promise<Agent> {
    const a = agents.find((x) => x.id === id);
    if (!a) throw new Error(`Agent not found: ${id}`);
    return clone(a);
  },

  async listWorkers(): Promise<Worker[]> {
    return clone(workers);
  },

  async getWorker(id: string): Promise<Worker> {
    const w = workers.find((x) => x.id === id);
    if (!w) throw new Error(`Worker not found: ${id}`);
    return clone(w);
  },

  async listTools(): Promise<ToolDefinition[]> {
    return clone(tools);
  },

  async listMissionEvents(missionId: string): Promise<RuntimeEvent[]> {
    return clone(events.filter((e) => e.missionId === missionId));
  },

  async listEvidence(missionId: string): Promise<Evidence[]> {
    return clone(evidence.filter((e) => e.missionId === missionId));
  },

  async listApprovals(): Promise<ApprovalRequest[]> {
    return clone(approvals);
  },

  async decideApproval(
    id: string,
    decision: "approved" | "rejected",
    reason?: string
  ): Promise<ApprovalRequest> {
    const approval = approvals.find((a) => a.id === id);
    if (!approval) throw new Error(`Approval not found: ${id}`);
    if (approval.status !== "pending") {
      throw new Error(`Approval ${id} is already ${approval.status}`);
    }
    approval.status = decision;
    emit({
      missionId: approval.missionId,
      type: decision === "approved" ? "mission.approved" : "mission.rejected",
      producer: "operator-akarsh",
      payload: {
        approvalId: approval.id,
        action: approval.action,
        decision,
        reason: reason ?? null,
      },
    });
    const mission = missions.find((m) => m.id === approval.missionId);
    if (mission && mission.state === "waiting_approval") {
      if (decision === "approved" && canTransition(mission.state, "executing")) {
        mission.state = "executing";
        mission.updatedAt = nowIso();
        mission.startedAt ??= nowIso();
        emit({
          missionId: mission.id,
          type: "mission.execution.started",
          producer: "autopilot-core",
          payload: { from: "waiting_approval", to: "executing", approvalId: approval.id },
        });
      } else if (decision === "rejected" && canTransition(mission.state, "cancelled")) {
        mission.state = "cancelled";
        mission.updatedAt = nowIso();
        mission.completedAt = nowIso();
        emit({
          missionId: mission.id,
          type: "mission.cancelled",
          producer: "autopilot-core",
          payload: { from: "waiting_approval", to: "cancelled", approvalId: approval.id },
        });
      }
    }
    return clone(approval);
  },

  subscribeToEvents(
    onEvent: (event: RuntimeEvent) => void,
    onConnectionChange: (connected: boolean) => void
  ) {
    listeners.add(onEvent);
    onConnectionChange(true);
    return () => {
      listeners.delete(onEvent);
      onConnectionChange(false);
    };
  },
};

export function isMockMissionTerminal(state: MissionState): boolean {
  return isTerminalMissionState(state);
}
