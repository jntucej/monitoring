import type {
  KnowledgeGraphSnapshot,
  KnowledgeDocument,
  KnowledgeChunk,
  MemoryEntry,
  AgentSession,
  GraphEdge,
  GapCluster,
} from "@/lib/cejos/knowledge-contracts";
import { knowledgeFixture } from "@/lib/cejos/fixtures/knowledge";

/**
 * Simulates GET /api/v1/knowledge/graph with year-based filtering.
 * In production this would query PostgreSQL with RLS + pgvector.
 */
export function getKnowledgeGraph(year: number): KnowledgeGraphSnapshot {
  const snap = knowledgeFixture;

  // Temporal filtering: compute status from effective_window
  const documents: KnowledgeDocument[] = snap.documents.map((doc) => {
    const fromYear = parseInt(doc.effectiveFrom.split("-")[0]);
    const toYear = doc.effectiveTo ? parseInt(doc.effectiveTo.split("-")[0]) : null;

    let status = doc.status;
    if (year < fromYear) status = "HISTORICAL";
    else if (toYear !== null && year > toYear) status = "HISTORICAL";
    else status = doc.status;

    return { ...doc, status };
  });

  return {
    ...snap,
    documents,
    chunks: snap.chunks,
    memory: snap.memory,
    sessions: snap.sessions,
    edges: snap.edges,
    gaps: snap.gaps,
    catalog: snap.catalog,
    generatedAt: snap.generatedAt,
  };
}

/**
 * Simulates GET /api/v1/knowledge/nodes/[id]
 */
export function getNodeDetail(
  id: string,
  year: number
) {
  const snap = getKnowledgeGraph(year);

  if (id.startsWith("doc-")) {
    const doc = snap.documents.find((d) => d.id === id);
    const chunks = snap.chunks.filter((c) => c.documentId === id);
    const edges = snap.edges.filter((e) => e.sourceId === id || e.targetId === id);
    return { document: doc, chunks, edges };
  }
  if (id.startsWith("sess-")) {
    const session = snap.sessions.find((s) => s.id === id);
    const edges = snap.edges.filter((e) => e.sourceId === id || e.targetId === id);
    return { session, edges };
  }
  if (id.startsWith("mem-") || id.startsWith("gap-")) {
    const mem = snap.memory.find((m) => m.id === id);
    const edges = snap.edges.filter((e) => e.sourceId === id || e.targetId === id);
    return { memory: mem, edges };
  }
  return null;
}
