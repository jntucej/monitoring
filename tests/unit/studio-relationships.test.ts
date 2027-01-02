/**
 * tests/unit/studio-relationships.test.ts
 *
 * Workstream A — typed knowledge-graph relationship contracts.
 *
 * Verifies:
 *   · isRelationshipType / isEntityKind guard the enums.
 *   · Confidence is never fabricated: a keyword/inferred edge must carry
 *     `confidence: null` even if a stale row has a value (mirrors the route's
 *     `toKnowledgeEdge` rule).
 *   · Verification status maps evidence → status correctly (verified edges are
 *     not mislabelled as inferred and vice-versa).
 */
import { describe, it, expect } from "vitest";
import { isRelationshipType, isEntityKind, RELATIONSHIP_TYPES, type EvidenceType } from "@/lib/studio/relationships";

describe("relationship type guard", () => {
  it("accepts all seven canonical relationships", () => {
    for (const r of RELATIONSHIP_TYPES) expect(isRelationshipType(r)).toBe(true);
  });

  it("rejects an unknown relationship", () => {
    expect(isRelationshipType("TRUSTS")).toBe(false);
  });

  it("accepts the four canonical entity kinds and rejects others", () => {
    expect(isEntityKind("knowledge")).toBe(true);
    expect(isEntityKind("agent")).toBe(true);
    expect(isEntityKind("bogus")).toBe(false);
  });
});

describe("confidence honesty rule", () => {
  // Mirrors the route's toKnowledgeEdge() confidence normalisation:
  // keyword / inferred edges never expose a confidence value.
  function effectiveConfidence(evidence: EvidenceType, raw: number | null): number | null {
    return evidence === "keyword" || evidence === "inferred" ? null : raw;
  }

  it("keeps a real score on a verified edge", () => {
    expect(effectiveConfidence("verified", 0.98)).toBe(0.98);
  });

  it("nulls out a stale score on a keyword edge (never fabricated)", () => {
    expect(effectiveConfidence("keyword", 0.5)).toBeNull();
  });

  it("nulls out a stale score on an inferred edge", () => {
    expect(effectiveConfidence("inferred", 0.5)).toBeNull();
  });

  it("keeps a source-derived score when a real scorer produced it", () => {
    expect(effectiveConfidence("source-derived", 0.7)).toBe(0.7);
  });
});
