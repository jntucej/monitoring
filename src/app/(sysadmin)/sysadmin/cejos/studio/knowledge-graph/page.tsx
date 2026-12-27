"use client";

import MemoryGraph from "@/components/cejos/studio/MemoryGraph";

/**
 * /sysadmin/cejos/studio/knowledge-graph — the Institutional Memory Graph.
 *
 * Bound to GET /api/sysadmin/memory-graph (real confirmed_knowledge,
 * campus_knowledge_docs, agent_abstentions, agent_traces). The old hardcoded
 * 95-node demo (KnowledgeGraphStudio.jsx) is retired — see the deprecation
 * note in that file. This page never shows sample data.
 */
export default function StudioKnowledgeGraphPage() {
  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <MemoryGraph />
    </div>
  );
}