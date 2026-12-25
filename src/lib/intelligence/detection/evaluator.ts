/**
 * src/lib/intelligence/detection/evaluator.ts
 *
 * Detection evaluator: receives normalized events and evaluates them against
 * the registered detection registry. Produces detection results that feed the
 * incident engine.
 *
 * Supports four condition types:
 *   - deterministic: a single event matching rule criteria fires immediately
 *   - threshold: N+ matching events within time_window fire
 *   - sequence: ordered sequence of event types within time_window fires
 *   - anomaly: statistical deviation from baseline (flagged, low confidence)
 *
 * Processing is idempotent (dedup by event_id), bounded, and resilient to
 * duplicate/delayed events.
 */

import type { NormalizedEvent, RiskSignal } from "../events/schema";
import { DetectionRule, RuleCategory, RuleCondition, RuleSeverity, detectionRegistry } from "./registry";

export interface DetectionResult {
  rule_id: string;
  rule_version: number;
  rule_name: string;
  category: RuleCategory;
  severity: RuleSeverity;
  confidence: "LOW" | "MEDIUM" | "HIGH" | "CONFIRMED";
  triggered_at: string;
  matching_events: NormalizedEvent[];
  evidence: Record<string, unknown>;
  dedup_key: string;
  risk_signals: RiskSignal[];
}

interface WindowEntry {
  event: NormalizedEvent;
  received_at: number;
}

/** In-memory sliding window of recent events per dedup key. Bounded to prevent unbounded growth. */
class EventWindow {
  private entries: WindowEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 10_000) {
    this.maxEntries = maxEntries;
  }

  add(event: NormalizedEvent): void {
    this.entries.push({ event, received_at: Date.now() });
    this.prune();
  }

  /** Get events within the last windowMs. */
  within(windowMs: number): NormalizedEvent[] {
    const cutoff = Date.now() - windowMs;
    return this.entries
      .filter((e) => e.received_at >= cutoff)
      .map((e) => e.event);
  }

  /** All events matching a filter within windowMs. */
  matching(windowMs: number, predicate: (e: NormalizedEvent) => boolean): NormalizedEvent[] {
    return this.within(windowMs).filter(predicate);
  }

  /** Count of events matching predicate within windowMs. */
  count(windowMs: number, predicate: (e: NormalizedEvent) => boolean): number {
    return this.matching(windowMs, predicate).length;
  }

  private prune(): void {
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(-this.maxEntries);
    }
  }
}

/** Global event windows keyed by dedup key. Bounded total size. */
const windows = new Map<string, EventWindow>();
const MAX_WINDOWS = 500;

function getWindow(dedupKey: string): EventWindow {
  let win = windows.get(dedupKey);
  if (!win) {
    if (windows.size >= MAX_WINDOWS) {
      // Evict the oldest window by first key
      const firstKey = windows.keys().next().value;
      if (firstKey !== undefined) windows.delete(firstKey);
    }
    win = new EventWindow();
    windows.set(dedupKey, win);
  }
  return win;
}

/** Dedup set of recently processed event_ids (bounded). */
const processedEventIds = new Set<string>();
const MAX_PROCESSED_IDS = 50_000;

/** Check if an event_id was already processed (idempotent). Returns true if duplicate. */
export function isDuplicateEvent(eventId: string): boolean {
  if (processedEventIds.has(eventId)) return true;
  processedEventIds.add(eventId);
  if (processedEventIds.size > MAX_PROCESSED_IDS) {
    // Evict oldest ~10%
    const toDelete = Array.from(processedEventIds.keys()).slice(0, 5_000);
    for (const id of toDelete) processedEventIds.delete(id);
  }
  return false;
}

/** Reset all state (tests only). */
export function __resetEvaluatorState(): void {
  windows.clear();
  processedEventIds.clear();
}

/** Evaluate a single normalized event against all enabled rules. Returns detection results. */
export function evaluateEvent(event: NormalizedEvent): DetectionResult[] {
  if (isDuplicateEvent(event.event_id)) return [];

  const results: DetectionResult[] = [];
  const rules = detectionRegistry.list(true); // enabled only

  for (const rule of rules) {
    const result = evaluateRule(rule, event);
    if (result) results.push(result);
  }

  return results;
}

/** Evaluate a rule against the current event + sliding window. */
function evaluateRule(rule: DetectionRule, event: NormalizedEvent): DetectionResult | null {
  const window = getWindow(rule.dedup_key);

  // Add the current event to the window first (so threshold/sequence include it).
  window.add(event);

  switch (rule.condition) {
    case "deterministic":
      return evaluateDeterministic(rule, event, window);
    case "threshold":
      return evaluateThreshold(rule, event, window);
    case "sequence":
      return evaluateSequence(rule, event, window);
    case "anomaly":
      return evaluateAnomaly(rule, event, window);
    default:
      return null;
  }
}

function matchesEventCriteria(rule: DetectionRule, event: NormalizedEvent): boolean {
  // Status code filter (from metadata)
  if (rule.status_codes && rule.status_codes.length > 0) {
    const sc = event.metadata.status_code;
    if (typeof sc === "number" && !rule.status_codes.includes(sc)) return false;
  }
  // Risk signal filter
  if (rule.risk_signals && rule.risk_signals.length > 0) {
    if (!rule.risk_signals.some((s) => event.risk_signals.includes(s))) return false;
  }
  // Event source filter
  if (rule.event_sources && rule.event_sources.length > 0) {
    if (!rule.event_sources.includes(event.service)) return false;
  }
  // Role filter (denied roles)
  if (rule.denied_roles && rule.denied_roles.length > 0 && event.role) {
    if (rule.denied_roles.includes(event.role)) return false;
  }
  return true;
}

function evaluateDeterministic(
  rule: DetectionRule,
  event: NormalizedEvent,
  _window: EventWindow,
): DetectionResult | null {
  if (!matchesEventCriteria(rule, event)) return null;

  const confidence = confidenceFromPolicy(rule.confidence_policy, 1);
  return buildResult(rule, [event], {
    trigger: "deterministic",
    matched_event_id: event.event_id,
  });
}

function evaluateThreshold(
  rule: DetectionRule,
  event: NormalizedEvent,
  window: EventWindow,
): DetectionResult | null {
  if (!matchesEventCriteria(rule, event)) return null;

  const threshold = rule.threshold ?? rule.min_count ?? 1;
  const count = window.count(rule.time_window_ms, (e) => matchesEventCriteria(rule, e));
  if (count < threshold) return null;

  const matching = window.matching(rule.time_window_ms, (e) => matchesEventCriteria(rule, e));
  const confidence = count >= threshold * 2 ? "HIGH" : "MEDIUM";
  return buildResult(rule, matching, {
    trigger: "threshold",
    threshold,
    count,
    window_ms: rule.time_window_ms,
  }, confidence);
}

function evaluateSequence(
  rule: DetectionRule,
  event: NormalizedEvent,
  window: EventWindow,
): DetectionResult | null {
  // Sequence detection: look for ordered risk_signals within the window.
  // We use the rule's risk_signals as the expected sequence pattern.
  const expected = rule.risk_signals ?? [];
  if (expected.length === 0) return null;

  const matching = window.matching(rule.time_window_ms, (e) => matchesEventCriteria(rule, e));
  if (matching.length === 0) return null;

  // Check if the sequence pattern appears in order within matching events.
  const signalsInOrder = matching.flatMap((e) => e.risk_signals);
  let seqIndex = 0;
  for (const sig of signalsInOrder) {
    if (sig === expected[seqIndex]) {
      seqIndex++;
      if (seqIndex === expected.length) break;
    }
  }

  if (seqIndex < expected.length) return null;

  const confidence = "HIGH";
  return buildResult(rule, matching, {
    trigger: "sequence",
    pattern: expected,
    matched_count: matching.length,
  }, confidence);
}

function evaluateAnomaly(
  rule: DetectionRule,
  event: NormalizedEvent,
  window: EventWindow,
): DetectionResult | null {
  if (!matchesEventCriteria(rule, event)) return null;

  const count = window.count(rule.time_window_ms, (e) => matchesEventCriteria(rule, e));
  const threshold = rule.threshold ?? rule.min_count ?? 1;
  if (count < threshold) return null;

  // Anomaly = statistical deviation, low confidence without baseline validation.
  const confidence = "LOW";
  return buildResult(rule, [event], {
    trigger: "anomaly",
    threshold,
    count,
    window_ms: rule.time_window_ms,
    note: "anomaly_only — requires validated baseline before HIGH confidence",
  }, confidence);
}

function confidenceFromPolicy(
  policy: DetectionRule["confidence_policy"],
  signalCount: number,
): "LOW" | "MEDIUM" | "HIGH" | "CONFIRMED" {
  switch (policy) {
    case "direct_evidence":
      return "CONFIRMED";
    case "multiple_indicators":
      return signalCount >= 2 ? "HIGH" : "MEDIUM";
    case "weak_incomplete":
      return "LOW";
    case "anomaly_only":
      return "LOW";
    default:
      return "LOW";
  }
}

function buildResult(
  rule: DetectionRule,
  matchingEvents: NormalizedEvent[],
  evidence: Record<string, unknown>,
  confidenceOverride?: "LOW" | "MEDIUM" | "HIGH" | "CONFIRMED",
): DetectionResult {
  const confidence = confidenceOverride ?? confidenceFromPolicy(rule.confidence_policy, matchingEvents.length);
  return {
    rule_id: rule.id,
    rule_version: rule.version,
    rule_name: rule.name,
    category: rule.category,
    severity: rule.severity,
    confidence,
    triggered_at: new Date().toISOString(),
    matching_events: matchingEvents,
    evidence,
    dedup_key: rule.dedup_key,
    risk_signals: [...new Set(matchingEvents.flatMap((e) => e.risk_signals))],
  };
}
