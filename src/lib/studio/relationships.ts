// src/lib/studio/relationships.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream A — Typed knowledge-graph relationship contracts.
//
// Canonical types shared by the /api/sysadmin/memory-graph route, the
// `knowledge_edges` table, and the MemoryGraph component.
//
// Honesty contract (audit §4 + brief §1):
//   · `EvidenceType` distinguishes VERIFIED relationships (created by a
//     confirmed system event), SOURCE-DERIVED ones (read from a live table),
//     KEYWORD (inferred from shared terms), and INFERRED (heuristic, not yet
//     backed by a concrete source).
//   · `confidence` is present ONLY when a real scoring mechanism produced it.
//     Keyword/inferred edges carry `confidence: null` — we never fabricate a
//     number.
//   · `provenance` is a human-readable reference to the concrete source
//     (table + row id, or "derived: shared keyword X").
//
// Entity kinds that can appear on either side of an edge.
// ─────────────────────────────────────────────────────────────────────────────

export type EntityKind = "knowledge" | "document" | "gap" | "agent";

export const RELATIONSHIP_TYPES = [
  "DEPENDS_ON",
  "USES",
  "OWNED_BY",
  "CREATED_BY",
  "RELATED_TO",
  "SUPERSEDES",
  "CONFLICTS_WITH",
] as const;

export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export type EvidenceType = "verified" | "source-derived" | "keyword" | "inferred";

/** Verification status exposed to the UI. */
export type VerificationStatus = "verified" | "source-derived" | "inferred" | "unavailable";

export interface KnowledgeEdge {
  /** Stable relationship id (row PK). */
  id: string;
  source: { kind: EntityKind; id: string };
  target: { kind: EntityKind; id: string };
  relationship: RelationshipType;
  /** How this relationship was established. */
  evidence: EvidenceType;
  /** Human-readable source reference (table+row or "derived: …"). */
  provenance: string;
  /**
   * 0..1 when a real scoring process produced a value; `null` otherwise.
   * Keyword / inferred edges are always `null`.
   */
  confidence: number | null;
  verificationStatus: VerificationStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrphanReport {
  /** Edges whose `source` id does not resolve to a node in the payload. */
  danglingSource: string[];
  /** Edges whose `target` id does not resolve to a node in the payload. */
  danglingTarget: string[];
  /** Node ids present in the graph with zero incident edges. */
  orphanNodes: string[];
}

export function isRelationshipType(value: string): value is RelationshipType {
  return (RELATIONSHIP_TYPES as readonly string[]).includes(value);
}

export function isEntityKind(value: string): value is EntityKind {
  return (["knowledge", "document", "gap", "agent"] as readonly string[]).includes(value);
}
