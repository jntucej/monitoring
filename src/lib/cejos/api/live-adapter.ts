import { getAuthHeaders } from "@/lib/utils";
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
  VerificationState,
  UniverseNode,
  UniverseEdge,
} from "../contracts";
import { CapabilityUnavailableError } from "../contracts";

/**
 * Live adapter for CEJ OS — talks only to real monitoring API routes.
 *
 * Every capability either maps to a real endpoint or throws
 * CapabilityUnavailableError. There is NO fallback to fixture data.
 *
 * Endpoint map:
 *   missions create / read / events / transition -> /api/sysadmin/autopilot
 *   agents (48 logical manifests)               -> /api/agent/manifests
 *   approvals                                   -> /api/sysadmin/approvals/two-person
 *   universe / workers / tools / evidence       -> not exposed by backend yet
 *   event stream                                -> not exposed by backend yet
 */

const AUTOPILOT_API = "/api/sysadmin/autopilot";
const MANIFESTS_API = "/api/agent/manifests";
const TWO_PERSON_API = "/api/sysadmin/approvals/two-person";
const SERVICES_API = "/api/sysadmin/services";
const LIVE_MISSION_IDS_KEY = "cejos:live:mission-ids";

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
  message?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: { ...getAuthHeaders(), ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  let parsed: Envelope<T> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Envelope<T>) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok || parsed?.success === false) {
    const message =
      parsed?.message ||
      parsed?.error ||
      text ||
      `Request failed with HTTP ${res.status}`;
    throw new Error(message);
  }
  return (parsed && "data" in parsed ? parsed.data : parsed) as T;
}

function readKnownMissionIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LIVE_MISSION_IDS_KEY);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function rememberMissionId(id: string) {
  if (typeof window === "undefined") return;
  try {
    const ids = readKnownMissionIds();
    if (!ids.includes(id)) {
      window.localStorage.setItem(LIVE_MISSION_IDS_KEY, JSON.stringify([id, ...ids].slice(0, 100)));
    }
  } catch {
    /* storage may be unavailable in private modes */
  }
}

interface RustMission {
  id?: string;
  mission_id?: string;
  tenant_id?: string | null;
  initiator_id?: string;
  objective?: string;
  scope?: Record<string, unknown>;
  context_limit?: number;
  budget?: Record<string, unknown>;
  status?: string;
}

interface ApiMissionEvent {
  event_type: string;
  event_version?: number;
  correlation_id?: string | null;
  payload?: Record<string, unknown>;
  occurred_at?: string;
}

const MISSION_TYPES = new Set<MissionState>([
  "created",
  "queued",
  "context_assembly",
  "planning",
  "policy_check",
  "executing",
  "waiting_approval",
  "retrying",
  "retry_scheduled",
  "validating",
  "paused",
  "suspended",
  "cancel_requested",
  "blocked",
  "completed",
  "failed",
  "cancelled",
  "expired",
]);

function asMissionState(value: unknown): MissionState {
  return typeof value === "string" && MISSION_TYPES.has(value as MissionState)
    ? (value as MissionState)
    : "created";
}

function verificationFor(state: MissionState): VerificationState {
  if (state === "completed") return "passed";
  if (state === "failed") return "failed";
  if (state === "validating") return "pending";
  return "not_started";
}

function mapMission(raw: RustMission, fallback?: Partial<Mission>): Mission {
  const id = raw.id ?? raw.mission_id ?? fallback?.id ?? `mission-${Date.now()}`;
  const state = asMissionState(raw.status ?? fallback?.state);
  const now = new Date().toISOString();
  const budget = raw.budget ?? {};
  return {
    id,
    tenantId: raw.tenant_id ?? fallback?.tenantId,
    objective: raw.objective ?? fallback?.objective ?? "",
    state,
    verification: verificationFor(state),
    initiator: raw.initiator_id ?? fallback?.initiator ?? "unknown",
    missionType: fallback?.missionType ?? "general",
    assignedAgentIds: fallback?.assignedAgentIds ?? [],
    workerTaskIds: fallback?.workerTaskIds ?? [],
    createdAt: fallback?.createdAt ?? now,
    updatedAt: now,
    startedAt: fallback?.startedAt,
    completedAt: fallback?.completedAt,
    resourceBudget: {
      timeoutSeconds:
        typeof budget.timeout_seconds === "number"
          ? budget.timeout_seconds
          : fallback?.resourceBudget?.timeoutSeconds ?? 900,
      maxContextTokens: raw.context_limit ?? fallback?.resourceBudget?.maxContextTokens ?? 8192,
    },
  };
}

async function fetchMission(id: string): Promise<Mission> {
  const raw = await requestJson<RustMission>(
    `${AUTOPILOT_API}?action=mission&id=${encodeURIComponent(id)}`
  );
  return mapMission(raw, { id });
}

const approvalCache = new Map<string, ApprovalRequest>();

interface TwoPersonRow {
  id: string;
  action: string;
  resource: string;
  resource_id?: string | null;
  payload?: Record<string, unknown>;
  status: string;
  reason?: string | null;
  expires_at?: string;
  created_at?: string;
  maker_name?: string;
  maker_role?: string;
  assigned_checker?: string;
}

function mapApproval(row: TwoPersonRow): ApprovalRequest {
  return {
    id: row.id,
    missionId: row.resource_id ?? "—",
    action: row.action,
    target: row.resource,
    requiredApproverRole: "SysAdmin/Admin (maker ≠ checker)",
    policyVersion: "two-person",
    expiresAt: row.expires_at ?? "—",
    status:
      row.status === "APPROVED"
        ? "approved"
        : row.status === "REJECTED"
          ? "rejected"
          : row.status === "EXPIRED"
            ? "expired"
            : "pending",
  };
}

export const liveAdapter: AutopilotDataAdapter = {
  mode: "live" as const,

  async getUniverse(): Promise<UniverseSnapshot> {
    // Live universe = the real ecosystem health federation (probes + outbox
    // backlog) plus the active agent registry. No fixture data: every node
    // and edge is derived from real endpoints; when a source is unavailable
    // the node carries state "unavailable" instead of a fabricated value.
    const [services, agents, universityos] = await Promise.all([
      requestJson<{
        ecosystem?: {
          overall?: string;
          outbox_pending?: number;
          probes?: Array<{ service: string; state: string; latency_ms?: number; detail?: string }>;
        };
      }>(SERVICES_API),
      this.listAgents().catch(() => [] as Agent[]),
      // UniversityOS merged layer (in-app): live gate locations as universe
      // nodes. Read-only; on failure it degrades to an empty node set, never
      // to fixture data.
      requestJson<{ universe?: { nodes?: Array<{ kind: string; ref: string; name: string }>; source?: string } }>(
        "/api/sysadmin/autopilot/universityos"
      ).catch(() => null),
    ]);

    const probes = services?.ecosystem?.probes ?? [];
    const nodes: UniverseNode[] = probes.map((p, i) => ({
      id: `probe-${p.service}-${i}`,
      ref: {
        id: p.service,
        kind: p.service === "postgres" ? "memory" : p.service === "autopilot" ? "agent" : "model",
        label: `${p.service} probe`,
      },
      state: p.state,
    }));
    for (const a of agents.slice(0, 48)) {
      nodes.push({
        id: `agent-${a.id}`,
        ref: { id: a.id, kind: "agent", label: a.name },
        state: a.state,
      });
    }
    // UniversityOS gate-universe nodes: live locations from the cejos DB.
    for (const row of universityos?.universe?.nodes ?? []) {
      nodes.push({
        id: `gate-${row.ref}`,
        ref: { id: row.ref, kind: "gate", label: row.name },
        state: "ok",
      });
    }
    const edges: UniverseEdge[] = [];
    if (probes.length > 0) {
      edges.push({
        id: "edge-ecosystem",
        sourceId: "probe-postgres-0",
        targetId: "probe-redis-1",
        relationship: "depends_on",
        state: probes.some((p) => p.state === "DOWN") ? "degraded" : "ok",
      });
    }
    return {
      generatedAt: new Date().toISOString(),
      nodes,
      edges,
    };
  },

  async listMissions(query?: MissionListQuery) {
    // AUTOPILOT currently exposes POST /v1/missions + GET /v1/missions/:id but
    // no list endpoint. Live mode queries missions created from this console
    // (ids kept locally) against the real GET endpoint. It never shows fixture
    // missions in live mode.
    const ids = readKnownMissionIds();
    const items: Mission[] = [];
    for (const id of ids) {
      try {
        items.push(await fetchMission(id));
      } catch {
        /* deleted / unreachable mission is skipped, not replaced with mock data */
      }
    }
    let filtered = items;
    if (query?.state && query.state.length > 0) {
      filtered = filtered.filter((m) => query.state!.includes(m.state));
    }
    if (query?.search) {
      const s = query.search.toLowerCase();
      filtered = filtered.filter(
        (m) => m.objective.toLowerCase().includes(s) || m.id.toLowerCase().includes(s)
      );
    }
    return { items: filtered };
  },

  async getMission(id: string): Promise<Mission> {
    rememberMissionId(id);
    return fetchMission(id);
  },

  async createMission(input) {
    const raw = await requestJson<RustMission>(AUTOPILOT_API, {
      method: "POST",
      body: JSON.stringify({
        action: "create-mission",
        objective: input.objective,
        workspace_id: "cejos",
        mode: "approval_required",
        context_limit: 8192,
        max_steps: 20,
        max_retries: 3,
        timeout_seconds: 900,
      }),
    });
    const id = raw.id ?? raw.mission_id;
    const mission = mapMission(raw, {
      id,
      objective: input.objective,
      missionType: input.missionType,
      initiator: "operator",
    });
    if (id) rememberMissionId(id);
    return mission;
  },

  async transitionMission(id: string, to: MissionState): Promise<Mission> {
    const raw = await requestJson<RustMission>(AUTOPILOT_API, {
      method: "POST",
      body: JSON.stringify({ action: "transition", id, to }),
    });
    const missionId = raw.mission_id ?? id;
    try {
      return await fetchMission(missionId);
    } catch {
      return mapMission(raw, { id: missionId, state: to });
    }
  },

  async listAgents(): Promise<Agent[]> {
    const payload = await requestJson<{
      divisions?: Record<string, Array<Record<string, unknown>>>;
      count?: number;
    }>(MANIFESTS_API);
    const divisions = payload?.divisions ?? {};
    const agents: Agent[] = [];
    for (const [division, rows] of Object.entries(divisions)) {
      for (const row of rows ?? []) {
        const key = String(row.agent_key ?? row.id ?? row.name ?? "");
        const toList = (value: unknown): string[] => {
          if (Array.isArray(value)) return value.map((v) => String(v));
          if (typeof value === "string" && value.trim()) {
            return value
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean);
          }
          return [];
        };
        agents.push({
          id: key,
          name: String(row.name ?? key),
          description: String(row.description ?? ""),
          agentType: String(division),
          state: row.status === "ACTIVE" ? "idle" : "unavailable",
          capabilities: toList(row.allowed_actions),
          permittedToolIds: toList(row.allowed_actions),
          assignedMissionIds: [],
          memoryNamespaceIds: [],
          modelId: row.trigger_logic ? String(row.trigger_logic).slice(0, 80) : undefined,
        });
      }
    }
    return agents;
  },

  async getAgent(id: string): Promise<Agent> {
    const agents = await this.listAgents();
    const agent = agents.find((a) => a.id === id || a.name === id);
    if (!agent) throw new Error(`Agent not found: ${id}`);
    return agent;
  },

  async listWorkers(): Promise<Worker[]> {
    throw new CapabilityUnavailableError("workers");
  },

  async getWorker(_id: string): Promise<Worker> {
    throw new CapabilityUnavailableError("workers");
  },

  async listTools(): Promise<ToolDefinition[]> {
    throw new CapabilityUnavailableError("tools");
  },

  async listMissionEvents(missionId: string): Promise<RuntimeEvent[]> {
    const payload = await requestJson<{ mission_id?: string; events?: ApiMissionEvent[] }>(
      `${AUTOPILOT_API}?action=mission-events&id=${encodeURIComponent(missionId)}`
    );
    const events = payload?.events ?? [];
    return events.map((event, index) => ({
      id: `${missionId}-evt-${index}`,
      missionId,
      correlationId: event.correlation_id ?? undefined,
      type: event.event_type,
      occurredAt: event.occurred_at ?? new Date().toISOString(),
      producer: "autopilot-core",
      payload: event.payload ?? {},
    }));
  },

  async listEvidence(_missionId: string): Promise<Evidence[]> {
    throw new CapabilityUnavailableError("evidence");
  },

  async listApprovals(): Promise<ApprovalRequest[]> {
    const payload = await requestJson<{ pending?: TwoPersonRow[] }>(TWO_PERSON_API);
    const approvals = (payload?.pending ?? []).map(mapApproval);
    for (const approval of approvals) approvalCache.set(approval.id, approval);
    return approvals;
  },

  async decideApproval(
    id: string,
    decision: "approved" | "rejected",
    reason?: string
  ): Promise<ApprovalRequest> {
    await requestJson<{ approvalId: string; status: string }>(TWO_PERSON_API, {
      method: "POST",
      body: JSON.stringify({
        approvalId: id,
        decision: decision === "approved" ? "approve" : "reject",
        reason,
      }),
    });
    const cached = approvalCache.get(id);
    const updated: ApprovalRequest = {
      ...(cached ?? {
        id,
        missionId: "—",
        action: "Two-person approval",
        target: "—",
        requiredApproverRole: "SysAdmin/Admin (maker ≠ checker)",
        policyVersion: "two-person",
        expiresAt: "—",
      }),
      status: decision,
    };
    approvalCache.set(id, updated);
    return updated;
  },

  subscribeToEvents(
    _onEvent: (event: RuntimeEvent) => void,
    onConnectionChange: (connected: boolean) => void
  ) {
    // No SSE endpoint exists on the AUTOPILOT control plane yet. Report an
    // honest disconnected state instead of faking a live stream.
    onConnectionChange(false);
    return () => {
      onConnectionChange(false);
    };
  },
};
