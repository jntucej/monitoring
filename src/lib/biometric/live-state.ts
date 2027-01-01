/**
 * Pure client-side reducer for the biometric live monitor.
 *
 * The SSE wire is at-least-once across reconnects and may be replayed from the
 * ring buffer. This reducer enforces monotonic ordering by event id, suppresses
 * duplicate ids, keeps a bounded newest-first event feed, and applies
 * `resubscribe` baselines without discarding durable snapshot data.
 */

import type {
  BiometricControllerCommand,
  BiometricDecision,
  BiometricEvent,
} from "./contracts/types";

export interface BiometricStreamMessage {
  id: number;
  type: string;
  data: unknown;
  emitted_at?: string;
}

export interface LiveEventRecord {
  id: number;
  event_id: string;
  event: BiometricEvent;
  decision: BiometricDecision | null;
  emitted_at: string;
}

export interface LiveHealthPing {
  id: number;
  device_id: string;
  device_code?: string;
  status: string;
  queue_depth: number | null;
  reported_at: string;
  emitted_at: string;
}

export interface BiometricLiveState {
  lastEventId: number;
  seenIds: Record<string, true>;
  events: LiveEventRecord[];
  decisions: Record<string, BiometricDecision>;
  commands: Record<string, BiometricControllerCommand>;
  health: Record<string, LiveHealthPing>;
  resubscribeBaseline: number | null;
  framesApplied: number;
  duplicatesIgnored: number;
}

export const LIVE_FEED_CAP = 200;
const SEEN_ID_CAP = 1000;

export function createInitialBiometricLiveState(): BiometricLiveState {
  return {
    lastEventId: 0,
    seenIds: {},
    events: [],
    decisions: {},
    commands: {},
    health: {},
    resubscribeBaseline: null,
    framesApplied: 0,
    duplicatesIgnored: 0,
  };
}

function recordSeen(state: BiometricLiveState, id: number): Record<string, true> {
  const next: Record<string, true> = { ...state.seenIds, [String(id)]: true };
  const keys = Object.keys(next);
  if (keys.length > SEEN_ID_CAP) {
    const sorted = keys.map(Number).sort((a, b) => a - b);
    const drop = sorted.slice(0, sorted.length - SEEN_ID_CAP);
    for (const old of drop) delete next[String(old)];
  }
  return next;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Apply one decoded SSE frame. Returns the same state object when the frame
 * is a duplicate/stale/already-covered id; callers can use referential
 * equality to skip re-renders.
 */
export function applyBiometricStreamMessage(
  state: BiometricLiveState,
  message: BiometricStreamMessage,
): BiometricLiveState {
  const type = message.type;
  const data = asRecord(message.data) ?? {};
  const id = Number.isFinite(message.id) ? Math.floor(message.id) : 0;

  // `ready` carries the current highest ring id but precedes any replay on the
  // same connection, so it must never advance lastEventId.
  if (type === "ready") return state;

  if (type === "resubscribe") {
    const highest = Number(data.highestId ?? id);
    if (!Number.isFinite(highest) || highest < 0) return state;
    const baseline = Math.max(state.lastEventId, Math.floor(highest));
    return {
      ...state,
      lastEventId: baseline,
      resubscribeBaseline: baseline,
      seenIds: recordSeen(state, baseline),
    };
  }

  if (id <= 0) return state;
  if (state.seenIds[String(id)] || id <= state.lastEventId) {
    return { ...state, duplicatesIgnored: state.duplicatesIgnored + 1 };
  }

  const seenIds = recordSeen(state, id);
  const base: BiometricLiveState = {
    ...state,
    lastEventId: id,
    seenIds,
    framesApplied: state.framesApplied + 1,
  };

  if (type === "event") {
    const event = asRecord(data.event) as unknown as BiometricEvent | null;
    if (!event || typeof event.event_id !== "string") return base;
    const decision = asRecord(data.decision) as unknown as BiometricDecision | null;
    const record: LiveEventRecord = {
      id,
      event_id: event.event_id,
      event,
      decision,
      emitted_at: message.emitted_at ?? new Date().toISOString(),
    };
    const events = [
      record,
      ...base.events.filter((existing) => existing.event_id !== event.event_id),
    ]
      .sort((a, b) => b.id - a.id)
      .slice(0, LIVE_FEED_CAP);
    const decisions = decision
      ? { ...base.decisions, [decision.id]: decision }
      : base.decisions;
    return { ...base, events, decisions };
  }

  if (type === "decision") {
    const decision = asRecord(data.decision) as unknown as BiometricDecision | null;
    if (!decision || typeof decision.id !== "string") return base;
    const eventId = typeof data.event_id === "string" ? data.event_id : null;
    return {
      ...base,
      decisions: { ...base.decisions, [decision.id]: decision },
      events: base.events.map((record) =>
        eventId && record.event_id === eventId ? { ...record, decision } : record,
      ),
    };
  }

  if (type === "command") {
    const command = asRecord(data.command) as unknown as BiometricControllerCommand | null;
    if (!command || typeof command.id !== "string") return base;
    return {
      ...base,
      commands: { ...base.commands, [command.id]: command },
      events: base.events.map((record) =>
        record.decision && record.decision.id === command.decision_id
          ? { ...record, decision: record.decision }
          : record,
      ),
    };
  }

  if (type === "health") {
    const deviceId = typeof data.device_id === "string" ? data.device_id : null;
    if (!deviceId) return base;
    const ping: LiveHealthPing = {
      id,
      device_id: deviceId,
      device_code: typeof data.device_code === "string" ? data.device_code : undefined,
      status: typeof data.status === "string" ? data.status : "OFFLINE",
      queue_depth: typeof data.queue_depth === "number" ? data.queue_depth : null,
      reported_at:
        typeof data.reported_at === "string" ? data.reported_at : new Date().toISOString(),
      emitted_at: message.emitted_at ?? new Date().toISOString(),
    };
    return { ...base, health: { ...base.health, [deviceId]: ping } };
  }

  return base;
}

export interface DecodedSseFrame {
  id: number;
  event: string;
  payload: Record<string, unknown> | null;
}

/** Convert an EventSource MessageEvent into the reducer's message shape. */
export function decodeBiometricSseFrame(
  eventName: string,
  rawData: string,
  lastEventId: string,
): BiometricStreamMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  const payload = asRecord(parsed);
  if (!payload) return null;
  const type = typeof payload.type === "string" ? payload.type : eventName;
  const nested = "data" in payload ? payload.data : payload;
  const id = Number(lastEventId);
  return {
    id: Number.isFinite(id) ? id : 0,
    type,
    data: nested,
    emitted_at: typeof payload.emitted_at === "string" ? payload.emitted_at : undefined,
  };
}
