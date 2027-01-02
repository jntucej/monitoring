"use client";

import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/cejos/studio/primitives";

// Phase 4 Workstream B — code-split the knowledge graph (1.2k+ lines, SVG node
// layout) so it is not part of the studio's initial route load.
const MemoryGraph = dynamic(
  () => import("@/components/cejos/studio/MemoryGraph").then((m) => m.MemoryGraph),
  {
    ssr: false,
    loading: () => <LoadingSkeleton rows={3} className="h-40" />,
  }
);

/**
 * /sysadmin/cejos/studio/knowledge-graph — the Institutional Memory Graph.
 *
 * Bound to GET /api/sysadmin/memory-graph (real confirmed_knowledge,
 * campus_knowledge_docs, agent_abstentions, agent_traces). The old hardcoded
 * 95-node demo (KnowledgeGraphStudio.jsx) is retired — see the deprecation
 * note in that file. This page never shows sample data.
 */
export default function StudioKnowledgeGraphPage() {
  return <MemoryGraph />;
}
