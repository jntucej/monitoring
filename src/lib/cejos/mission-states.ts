import type { MissionState } from "./contracts";

/**
 * Mirror of the deterministic AUTOPILOT mission state machine in
 * `autopilot/crates/autopilot-core/src/state/lifecycle.rs`.
 * The Rust crate remains the authoritative enforcement point; this table is
 * used by the mock adapter and the UI to present valid lifecycle actions.
 */
export const MISSION_STATES: MissionState[] = [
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
];

export const TERMINAL_MISSION_STATES: MissionState[] = [
  "completed",
  "failed",
  "cancelled",
  "expired",
];

export const MISSION_STATE_LABELS: Record<MissionState, string> = {
  created: "Created",
  queued: "Queued",
  context_assembly: "Context Assembly",
  planning: "Planning",
  policy_check: "Policy Check",
  executing: "Executing",
  waiting_approval: "Waiting Approval",
  retrying: "Retrying",
  retry_scheduled: "Retry Scheduled",
  validating: "Validating",
  paused: "Paused",
  suspended: "Suspended",
  cancel_requested: "Cancel Requested",
  blocked: "Blocked",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  expired: "Expired",
};

/** Outgoing transitions allowed from each state (mirrors Rust). */
export const MISSION_TRANSITIONS: Record<MissionState, MissionState[]> = {
  created: ["queued"],
  queued: ["context_assembly", "paused", "cancel_requested", "suspended"],
  context_assembly: ["planning", "paused", "cancel_requested"],
  planning: ["policy_check", "paused", "cancel_requested"],
  policy_check: ["executing", "waiting_approval", "paused", "cancel_requested"],
  waiting_approval: [
    "executing",
    "cancelled",
    "failed",
    "paused",
    "cancel_requested",
    "suspended",
  ],
  executing: [
    "retrying",
    "retry_scheduled",
    "validating",
    "failed",
    "blocked",
    "paused",
    "cancel_requested",
    "suspended",
  ],
  retrying: [
    "executing",
    "retry_scheduled",
    "failed",
    "paused",
    "cancel_requested",
    "suspended",
  ],
  retry_scheduled: [
    "executing",
    "retrying",
    "failed",
    "paused",
    "cancel_requested",
  ],
  validating: ["completed", "failed", "paused", "cancel_requested"],
  paused: ["queued", "executing", "cancelled", "cancel_requested", "suspended", "failed"],
  suspended: ["paused", "queued", "cancelled", "cancel_requested", "failed", "executing"],
  cancel_requested: ["cancelled", "failed"],
  blocked: ["queued", "paused", "cancel_requested", "cancelled", "failed"],
  completed: [],
  failed: [],
  cancelled: [],
  expired: [],
};

export function canTransition(from: MissionState, to: MissionState): boolean {
  return MISSION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isTerminalMissionState(state: MissionState): boolean {
  return TERMINAL_MISSION_STATES.includes(state);
}

/** Primary operator controls surfaced in the mission detail UI. */
export const MISSION_ACTIONS: Array<{
  id: string;
  label: string;
  to: MissionState;
  tone: "default" | "warning" | "danger" | "success";
}> = [
  { id: "queue", label: "Queue", to: "queued", tone: "default" },
  { id: "pause", label: "Pause", to: "paused", tone: "warning" },
  { id: "resume", label: "Resume", to: "executing", tone: "success" },
  { id: "retry", label: "Schedule Retry", to: "retry_scheduled", tone: "default" },
  { id: "suspend", label: "Suspend", to: "suspended", tone: "danger" },
  { id: "request-cancel", label: "Request Cancel", to: "cancel_requested", tone: "danger" },
  { id: "cancel", label: "Cancel", to: "cancelled", tone: "danger" },
  { id: "block", label: "Block", to: "blocked", tone: "warning" },
];

export function stateEventType(to: MissionState): string {
  switch (to) {
    case "paused":
      return "mission.paused";
    case "suspended":
      return "mission.suspended";
    case "cancel_requested":
      return "mission.cancel_requested";
    case "retry_scheduled":
      return "mission.retry_scheduled";
    case "executing":
      return "mission.execution.started";
    case "completed":
      return "mission.completed";
    case "failed":
      return "mission.failed";
    case "cancelled":
      return "mission.cancelled";
    case "expired":
      return "mission.expired";
    case "validating":
      return "mission.validating";
    case "queued":
      return "mission.queued";
    default:
      return `mission.${to}`;
  }
}
