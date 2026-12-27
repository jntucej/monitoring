/**
 * tests/unit/model-gateway-router.test.ts — safe model routing + fallback (§8).
 *
 * Locks the security-critical guarantees:
 *   - a provider can only serve data at or below its classification ceiling,
 *   - fallback NEVER silently routes restricted data to an under-classified
 *     provider (each candidate is checked, rejections are recorded),
 *   - capability requirements are enforced,
 *   - cost ceilings are respected,
 *   - fallback sequences are validated (no duplicates / no primary in fallback).
 */
import { describe, it, expect } from "vitest";
import {
  routeModel,
  providerSatisfiesClassification,
  providerSatisfiesCapabilities,
  providerWithinCostCeiling,
  validateFallbackSequence,
  type ProviderCandidate,
  type DataClassification,
} from "@/lib/model-gateway/router";

const provider = (over: Partial<ProviderCandidate> = {}): ProviderCandidate => ({
  providerId: "p1",
  enabled: true,
  dataClassification: "internal",
  capabilities: ["chat"],
  costTier: "low",
  ...over,
});

describe("providerSatisfiesClassification", () => {
  it("an internal provider cannot serve restricted data", () => {
    expect(providerSatisfiesClassification(provider({ dataClassification: "internal" }), "restricted")).toBe(false);
  });

  it("a restricted provider can serve internal data", () => {
    expect(providerSatisfiesClassification(provider({ dataClassification: "restricted" }), "internal")).toBe(true);
  });

  it("exact classification match is allowed", () => {
    expect(providerSatisfiesClassification(provider({ dataClassification: "confidential" }), "confidential")).toBe(true);
  });
});

describe("providerSatisfiesCapabilities", () => {
  it("requires every capability", () => {
    expect(providerSatisfiesCapabilities(provider({ capabilities: ["chat", "tools"] }), ["tools"])).toBe(true);
    expect(providerSatisfiesCapabilities(provider({ capabilities: ["chat"] }), ["tools"])).toBe(false);
  });

  it("an empty requirement is always satisfied", () => {
    expect(providerSatisfiesCapabilities(provider({ capabilities: [] }), [])).toBe(true);
  });
});

describe("providerWithinCostCeiling", () => {
  it("respects the ceiling", () => {
    expect(providerWithinCostCeiling(provider({ costTier: "low" }), "medium")).toBe(true);
    expect(providerWithinCostCeiling(provider({ costTier: "high" }), "medium")).toBe(false);
  });

  it("no ceiling allows everything", () => {
    expect(providerWithinCostCeiling(provider({ costTier: "high" }), undefined)).toBe(true);
  });
});

describe("routeModel — classification safety (the critical guarantee)", () => {
  it("selects the first qualifying provider", () => {
    const d = routeModel({
      requiredClassification: "internal",
      requiredCapabilities: [],
      candidates: [
        provider({ providerId: "local", dataClassification: "internal" }),
        provider({ providerId: "cloud", dataClassification: "restricted" }),
      ],
    });
    expect(d.allowed).toBe(true);
    expect(d.selectedProviderId).toBe("local");
  });

  it("NEVER routes restricted data to an internal provider", () => {
    const d = routeModel({
      requiredClassification: "restricted",
      requiredCapabilities: [],
      candidates: [provider({ providerId: "internal-only", dataClassification: "internal" })],
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("CLASSIFICATION_VIOLATION");
    expect(d.selectedProviderId).toBeUndefined();
  });

  it("falls back to a higher-classification provider when the first violates classification", () => {
    // Restricted data: internal provider is skipped, restricted provider serves.
    const d = routeModel({
      requiredClassification: "restricted",
      requiredCapabilities: [],
      candidates: [
        provider({ providerId: "internal", dataClassification: "internal" }),
        provider({ providerId: "restricted-cloud", dataClassification: "restricted" }),
      ],
    });
    expect(d.allowed).toBe(true);
    expect(d.selectedProviderId).toBe("restricted-cloud");
    // The violation is RECORDED, not silently skipped.
    const internalEval = d.evaluations.find((e) => e.providerId === "internal");
    expect(internalEval?.selected).toBe(false);
    expect(internalEval?.rejectedReason).toBe("CLASSIFICATION_VIOLATION");
  });

  it("records every rejection so the inspector can explain the decision", () => {
    const d = routeModel({
      requiredClassification: "restricted",
      requiredCapabilities: ["tools"],
      candidates: [
        provider({ providerId: "a", dataClassification: "internal", capabilities: ["chat"] }),
        provider({ providerId: "b", dataClassification: "restricted", capabilities: ["chat"] }),
      ],
    });
    expect(d.allowed).toBe(false);
    expect(d.evaluations).toHaveLength(2);
    expect(d.evaluations[0].rejectedReason).toBe("CLASSIFICATION_VIOLATION");
    expect(d.evaluations[1].rejectedReason).toBe("CAPABILITY_VIOLATION");
  });
});

describe("routeModel — capability + cost + enabled", () => {
  it("skips a disabled provider", () => {
    const d = routeModel({
      requiredClassification: "internal",
      requiredCapabilities: [],
      candidates: [
        provider({ providerId: "down", enabled: false }),
        provider({ providerId: "up", enabled: true }),
      ],
    });
    expect(d.allowed).toBe(true);
    expect(d.selectedProviderId).toBe("up");
    expect(d.evaluations[0].rejectedReason).toBe("NO_ENABLED_PROVIDER");
  });

  it("respects a cost ceiling", () => {
    const d = routeModel({
      requiredClassification: "internal",
      requiredCapabilities: [],
      maxCostTier: "low",
      candidates: [
        provider({ providerId: "expensive", costTier: "high" }),
        provider({ providerId: "cheap", costTier: "low" }),
      ],
    });
    expect(d.allowed).toBe(true);
    expect(d.selectedProviderId).toBe("cheap");
  });

  it("denies an empty candidate list", () => {
    const d = routeModel({ requiredClassification: "internal", requiredCapabilities: [], candidates: [] });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("EMPTY_CANDIDATES");
  });

  it("denies when no provider is enabled", () => {
    const d = routeModel({
      requiredClassification: "internal",
      requiredCapabilities: [],
      candidates: [provider({ enabled: false }), provider({ providerId: "p2", enabled: false })],
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("NO_ENABLED_PROVIDER");
  });
});

describe("validateFallbackSequence", () => {
  it("accepts a clean sequence", () => {
    expect(validateFallbackSequence("primary", ["fb1", "fb2"])).toBeNull();
  });

  it("rejects the primary appearing in the fallback", () => {
    expect(validateFallbackSequence("primary", ["primary", "fb1"])).toMatch(/primary/);
  });

  it("rejects duplicates", () => {
    expect(validateFallbackSequence("primary", ["fb1", "fb1"])).toMatch(/duplicate/);
  });
});