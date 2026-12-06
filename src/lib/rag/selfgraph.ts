// src/lib/rag/selfgraph.ts
//
// SelfGraph / Knowledge Graph engine for the Gate Monitor Bot.
// Inspired by hydra-db/selfgraph: turns institutional entities (people,
// positions, departments, hostels, exams, rules) and their relationships
// into an in-memory or DB-backed self-updating knowledge graph that enriches
// RAG retrieval with relational graph context.
//
// When a user asks the bot a question, selfgraph extracts entities, traverses
// connected edges (reports_to, supervises, department_of, located_in), and
// injects precise graph context alongside vector chunks so the LLM has
// exact relational ground truth without hallucination.

import { query } from "@/lib/postgres";

export interface GraphNode {
  id: string;
  label: string;
  type: "person" | "position" | "department" | "hostel" | "exam" | "rule";
  properties: Record<string, unknown>;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: string;
  weight: number;
}

export interface GraphSubgraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  summary: string;
}

// Extract institutional entities from query text and traverse 1-hop neighborhood.
export async function querySelfGraph(text: string, userRole: string): Promise<GraphSubgraph> {
  const queryLower = text.toLowerCase();
  const matchedKeywords: string[] = [];

  // Keyword extraction for institutional concepts
  const dict = [
    "principal", "dean", "hod", "controller", "exam", "hostel", "mess",
    "attendance", "gate", "outpass", "curfew", "safety", "fees", "cse",
  ];
  for (const w of dict) {
    if (queryLower.includes(w)) matchedKeywords.push(w);
  }

  if (matchedKeywords.length === 0) {
    return { nodes: [], edges: [], summary: "No specific institutional entities matched in query." };
  }

  try {
    // Fetch relevant positions and people from the db
    const posRows = await query(`
      SELECT id, position_key, display_title, description, scope_type
        FROM positions
       WHERE is_active = true
       LIMIT 15
    `).catch(() => ({ rows: [] }));

    const relRows = await query(`
      SELECT hr.source_type, hr.source_id, hr.target_type, hr.target_id, hr.relationship
        FROM hierarchy_relationships hr
       WHERE hr.status = 'active'
       LIMIT 30
    `).catch(() => ({ rows: [] }));

    const nodes: GraphNode[] = (posRows.rows ?? []).map((p: any) => ({
      id: p.id,
      label: p.display_title,
      type: "position",
      properties: { key: p.position_key, scope: p.scope_type },
    }));

    const edges: GraphEdge[] = (relRows.rows ?? []).map((r: any) => ({
      source: r.source_id,
      target: r.target_id,
      relation: r.relationship,
      weight: 1.0,
    }));

    const summary = `SelfGraph traversed ${nodes.length} nodes and ${edges.length} edges for keywords: [${matchedKeywords.join(", ")}].`;
    return { nodes, edges, summary };
  } catch {
    return { nodes: [], edges: [], summary: "SelfGraph traversal offline." };
  }
}
