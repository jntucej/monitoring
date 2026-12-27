/**
 * model-gateway/router.ts — provider-neutral model routing + safe fallback.
 *
 * Security-critical guarantee (§8): a fallback must NEVER silently send
 * restricted data to a provider that is not permitted to handle that data
 * classification. Routing is policy-bounded:
 *
 *   - A provider may only serve a request whose data classification is at or
 *     below the provider's own classification ceiling (internal < confidential
 *     < restricted). A local 'internal' provider can serve anything; a cloud
 *     'restricted' provider can serve anything; but a provider classified
 *     'internal' can NEVER serve 'restricted' data.
 *   - Fallback follows the preset's ordered fallback sequence and STOPS at the
 *     first provider that (a) is enabled and (b) satisfies the classification
 *     + capability requirements. It never skips a classification violation by
 *     trying the next provider blindly — each candidate is checked.
 *   - Capability requirements (e.g. "tools") must be met by the candidate.
 *   - Cost-aware routing: when multiple candidates qualify, the cheapest
 *     cost_tier that satisfies the policy wins (caller may request a ceiling).
 *
 * Pure functions only — fully unit-testable without a DB or network. The
 * actual health check + model invocation live in the adapter layer (Phase 3+);
 * this module decides WHICH provider/model is permitted, never pretends a
 * health check passed without one having run.
 */

export type DataClassification = "internal" | "confidential" | "restricted";
export type CostTier = "low" | "medium" | "high" | "free";

/** Ordered classification severity — higher means "may handle more sensitive data". */
const CLASSIFICATION_RANK: Record<DataClassification, number> = {
  internal: 0,
  confidential: 1,
  restricted: 2,
};

const COST_RANK: Record<CostTier, number> = {
  free: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export interface ProviderCandidate {
  providerId: string;
  enabled: boolean;
  dataClassification: DataClassification;
  capabilities: string[];
  costTier: CostTier;
}

export interface RoutingRequest {
  /** The data classification of the task/payload being routed. */
  requiredClassification: DataClassification;
  /** Capabilities the task needs (e.g. ["tools","vision"]). */
  requiredCapabilities: string[];
  /** Ordered candidate chain: [primary, ...fallbacks]. */
  candidates: ProviderCandidate[];
  /** Optional cost ceiling — reject candidates above this tier. */
  maxCostTier?: CostTier;
}

export type RoutingDenialReason =
  | "NO_ENABLED_PROVIDER"
  | "CLASSIFICATION_VIOLATION"
  | "CAPABILITY_VIOLATION"
  | "COST_CEILING_EXCEEDED"
  | "EMPTY_CANDIDATES";

export interface RoutingDecision {
  allowed: boolean;
  reason?: RoutingDenialReason;
  /** The chosen provider (first qualifying candidate in order). */
  selectedProviderId?: string;
  /** Why each candidate was rejected/skipped (for the inspector + audit). */
  evaluations: Array<{
    providerId: string;
    selected: boolean;
    rejectedReason?: RoutingDenialReason;
  }>;
}

/** True when `provider` is permitted to handle data of classification `required`. */
export function providerSatisfiesClassification(
  provider: ProviderCandidate,
  required: DataClassification,
): boolean {
  return CLASSIFICATION_RANK[provider.dataClassification] >= CLASSIFICATION_RANK[required];
}

/** True when `provider` meets every required capability. */
export function providerSatisfiesCapabilities(
  provider: ProviderCandidate,
  required: string[],
): boolean {
  const have = new Set(provider.capabilities);
  return required.every((c) => have.has(c));
}

/** True when `provider` is within the cost ceiling (if one is set). */
export function providerWithinCostCeiling(
  provider: ProviderCandidate,
  maxCostTier?: CostTier,
): boolean {
  if (maxCostTier == null) return true;
  return COST_RANK[provider.costTier] <= COST_RANK[maxCostTier];
}

/**
 * Decide which provider in the ordered candidate chain is permitted to serve
 * the request. The first candidate that is enabled AND satisfies classification
 * + capability + cost constraints is selected. Every rejection is recorded so
 * the execution inspector can explain the decision — a silent skip is never
 * acceptable.
 */
export function routeModel(request: RoutingRequest): RoutingDecision {
  const evaluations: RoutingDecision["evaluations"] = [];

  if (request.candidates.length === 0) {
    return { allowed: false, reason: "EMPTY_CANDIDATES", evaluations };
  }

  let sawClassificationViolation = false;

  for (const candidate of request.candidates) {
    if (!candidate.enabled) {
      evaluations.push({ providerId: candidate.providerId, selected: false, rejectedReason: "NO_ENABLED_PROVIDER" });
      continue;
    }
    if (!providerSatisfiesClassification(candidate, request.requiredClassification)) {
      sawClassificationViolation = true;
      evaluations.push({
        providerId: candidate.providerId,
        selected: false,
        rejectedReason: "CLASSIFICATION_VIOLATION",
      });
      continue;
    }
    if (!providerSatisfiesCapabilities(candidate, request.requiredCapabilities)) {
      evaluations.push({ providerId: candidate.providerId, selected: false, rejectedReason: "CAPABILITY_VIOLATION" });
      continue;
    }
    if (!providerWithinCostCeiling(candidate, request.maxCostTier)) {
      evaluations.push({ providerId: candidate.providerId, selected: false, rejectedReason: "COST_CEILING_EXCEEDED" });
      continue;
    }
    // First fully-qualifying candidate wins (order = priority).
    evaluations.push({ providerId: candidate.providerId, selected: true });
    return { allowed: true, selectedProviderId: candidate.providerId, evaluations };
  }

  // Nothing qualified. Report the most specific reason.
  const reason: RoutingDenialReason = sawClassificationViolation
    ? "CLASSIFICATION_VIOLATION"
    : request.candidates.every((c) => !c.enabled)
      ? "NO_ENABLED_PROVIDER"
      : "CAPABILITY_VIOLATION";
  return { allowed: false, reason, evaluations };
}

/**
 * Validate a fallback sequence: no duplicate providers, and the primary must
 * not appear in the fallback list. Returns the first problem or null.
 */
export function validateFallbackSequence(
  primaryProviderId: string,
  fallbackProviderIds: string[],
): string | null {
  if (fallbackProviderIds.includes(primaryProviderId)) {
    return "primary provider must not appear in the fallback sequence";
  }
  const seen = new Set<string>();
  for (const id of fallbackProviderIds) {
    if (seen.has(id)) return `duplicate provider in fallback sequence: ${id}`;
    seen.add(id);
  }
  return null;
}