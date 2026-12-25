/**
 * src/lib/intelligence/detection/registry.ts
 *
 * Central, versioned detection registry for Phase 2.
 *
 * All detection rules live here — thresholds, invariants, sequences, and
 * anomaly baselines are NOT scattered across route handlers or middleware.
 *
 * Each rule has:
 * - id: stable identifier
 * - version: rule revision (bump when condition/threshold changes)
 * - category: security | reliability | data_protection | workflow | product
 * - severity: S1-S4
 * - confidence_policy: how evidence confidence is determined
 * - event_sources: required input sources
 * - condition: deterministic | threshold | sequence | anomaly
 * - time_window: evaluation period
 * - dedup_key: incident grouping key
 * - suppression_policy: safe suppression behavior
 * - response_policy_id: permitted response
 * - notification_policy_id: escalation destination
 * - enabled: activation state
 *
 * Rules are validated on load. The registry supports enable/disable with
 * audit history.
 */

import type { NormalizedEvent, RiskSignal } from "../events/schema";
import type { ValidationResult } from "../events/validate";

export type RuleCategory = "security" | "reliability" | "data_protection" | "workflow" | "product";
export type RuleSeverity = "S1" | "S2" | "S3" | "S4";
export type RuleCondition = "deterministic" | "threshold" | "sequence" | "anomaly";
export type RuleEnabled = boolean;

export interface DetectionRule {
  id: string;
  version: number;
  name: string;
  category: RuleCategory;
  severity: RuleSeverity;
  confidence_policy: "direct_evidence" | "multiple_indicators" | "weak_incomplete" | "anomaly_only";
  event_sources: string[];
  condition: RuleCondition;
  time_window_ms: number;
  dedup_key: string;
  suppression_policy: "none" | "dedup_window" | "silent";
  response_policy_id: string | null;
  notification_policy_id: string | null;
  enabled: boolean;
  /** Threshold value for threshold rules. */
  threshold?: number;
  /** Risk signals that trigger this rule. */
  risk_signals?: RiskSignal[];
  /** Status codes that trigger this rule. */
  status_codes?: number[];
  /** Roles required/denied. */
  required_roles?: string[];
  denied_roles?: string[];
  /** Minimum count within time_window to fire. */
  min_count?: number;
  /** Human description. */
  description: string;
}

export interface RuleLoadResult {
  valid: boolean;
  rules: DetectionRule[];
  errors: string[];
}

export interface RuleChangeAudit {
  rule_id: string;
  version: number;
  action: "created" | "updated" | "enabled" | "disabled";
  changed_by: string | null;
  changed_at: string;
}

/**
 * In-memory detection registry. Rules are registered at module load time and
 * can be enabled/disabled at runtime with audit history.
 */
export class DetectionRegistry {
  private rules = new Map<string, DetectionRule>();
  private changeHistory: RuleChangeAudit[] = [];
  private readonly maxHistory = 1000;

  register(rule: DetectionRule): void {
    this.validateRule(rule);
    this.rules.set(rule.id, { ...rule });
  }

  registerMany(rules: DetectionRule[]): void {
    for (const rule of rules) this.register(rule);
  }

  get(id: string): DetectionRule | undefined {
    return this.rules.get(id);
  }

  list(enabledOnly: boolean = false): DetectionRule[] {
    const rules = Array.from(this.rules.values());
    return enabledOnly ? rules.filter((r) => r.enabled) : rules;
  }

  listByCategory(category: RuleCategory): DetectionRule[] {
    return Array.from(this.rules.values()).filter((r) => r.category === category);
  }

  enable(id: string, changedBy: string | null): boolean {
    const rule = this.rules.get(id);
    if (!rule) return false;
    rule.enabled = true;
    this.audit(id, rule.version, "enabled", changedBy);
    return true;
  }

  disable(id: string, changedBy: string | null): boolean {
    const rule = this.rules.get(id);
    if (!rule) return false;
    rule.enabled = false;
    this.audit(id, rule.version, "disabled", changedBy);
    return true;
  }

  audit(ruleId: string, version: number, action: RuleChangeAudit["action"], changedBy: string | null): void {
    this.changeHistory.push({
      rule_id: ruleId,
      version,
      action,
      changed_by: changedBy,
      changed_at: new Date().toISOString(),
    });
    if (this.changeHistory.length > this.maxHistory) {
      this.changeHistory = this.changeHistory.slice(-this.maxHistory);
    }
  }

  getChangeHistory(ruleId?: string): RuleChangeAudit[] {
    if (!ruleId) return [...this.changeHistory];
    return this.changeHistory.filter((h) => h.rule_id === ruleId);
  }

  private validateRule(rule: DetectionRule): void {
    if (!rule.id || rule.id.length < 3) throw new Error(`Rule ${rule.id}: id must be >= 3 chars`);
    if (!rule.name) throw new Error(`Rule ${rule.id}: name required`);
    if (!rule.category) throw new Error(`Rule ${rule.id}: category required`);
    if (!rule.severity) throw new Error(`Rule ${rule.id}: severity required`);
    if (!rule.condition) throw new Error(`Rule ${rule.id}: condition required`);
    if (!rule.dedup_key) throw new Error(`Rule ${rule.id}: dedup_key required`);
    if (rule.time_window_ms <= 0) throw new Error(`Rule ${rule.id}: time_window_ms must be positive`);
    if (rule.condition === "threshold" && rule.threshold === undefined) {
      throw new Error(`Rule ${rule.id}: threshold required for threshold condition`);
    }
  }

  /** Validate all currently registered rules. Returns errors if any rule is invalid. */
  validateAll(): RuleLoadResult {
    const errors: string[] = [];
    for (const [id, rule] of this.rules) {
      try {
        this.validateRule(rule);
      } catch (err) {
        errors.push(`${id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { valid: errors.length === 0, rules: Array.from(this.rules.values()), errors };
  }

  /** Count of registered rules. */
  size(): number {
    return this.rules.size;
  }
}

/** Singleton registry instance. */
export const detectionRegistry = new DetectionRegistry();
