// src/app/api/sysadmin/memory-graph/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/sysadmin/memory-graph — the REAL institutional memory.
//
// Replaces the old Knowledge Graph page's 95+ hardcoded nodes with live data:
//   knowledge — confirmed_knowledge rows (confirmed Q&A agents actually use)
//   documents — published campus_knowledge_docs
//   gaps      — open agent_abstentions (what the system does NOT know yet)
//   activity  — recent agent_traces (7d, capped)
//
// Honesty contract: every section is a live query. A failing section degrades
// to [] with an error recorded in meta.errors — the UI shows "unavailable",
// never a fabricated node. Empty database → empty sections (honest empty).
// Gated sysadmin+admin (the memory graph is a sysadmin observability surface).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";
import { ok } from "@/server/http/response";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";
import {
  isRelationshipType,
  type KnowledgeEdge,
  type EntityKind,
  type EvidenceType,
} from "@/lib/studio/relationships";

const ACTIVITY_CAP = 200;
const KNOWLEDGE_CAP = 200;
const DOCS_CAP = 100;
const GAPS_CAP = 100;
const EDGES_CAP = 500;

type Section = "knowledge" | "documents" | "gaps" | "activity" | "edges";

/** Escape a string for safe inclusion in an SQL string-literal list. */
function escapeSql(s: string): string {
  return s.replace(/'/g, "''");
}

/** Map a `knowledge_edges` row to the canonical `KnowledgeEdge` contract. */
function toKnowledgeEdge(row: {
  id: string;
  source_kind: string;
  source_id: string;
  target_kind: string;
  target_id: string;
  relationship: string;
  evidence_type: string;
  provenance: string | null;
  confidence: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}): KnowledgeEdge {
  const evidence = row.evidence_type as EvidenceType;
  // Keyword / inferred relationships never carry a fabricated confidence:
  // if the column is null (the normal case) we keep it null; if a stale row
  // somehow has a value on an inferred edge we null it out so the UI does not
  // present an invented score as evidence.
  const confidence = evidence === "keyword" || evidence === "inferred" ? null : row.confidence;
  return {
    id: row.id,
    source: { kind: row.source_kind as EntityKind, id: row.source_id },
    target: { kind: row.target_kind as EntityKind, id: row.target_id },
    relationship: row.relationship as KnowledgeEdge["relationship"],
    evidence,
    provenance: row.provenance ?? "unspecified",
    confidence,
    verificationStatus:
      evidence === "verified"
        ? "verified"
        : evidence === "source-derived"
          ? "source-derived"
          : "inferred",
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function safeQuery<T extends QueryResultRow>(
  section: Section,
  errors: Partial<Record<Section, string>>,
  sql: string,
  params: unknown[],
  dbOpts: { currentUserId: string; currentRole: string },
): Promise<T[]> {
  try {
    const res = await query<T>(sql, params, dbOpts);
    return res.rows;
  } catch (err) {
    log.error({ msg: "sysadmin.memory_graph.section.failed", section, err: String(err) });
    errors[section] = err instanceof Error ? err.message : String(err);
    return [];
  }
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const errors: Partial<Record<Section, string>> = {};
  const dbOpts = { currentUserId: auth.userId, currentRole: auth.role };

  // Optional relationship filter: ?relationship=DEPENDS_ON[,USES,…]
  const relParam = req.nextUrl.searchParams.get("relationship");
  const relFilter = relParam
    ? relParam
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => isRelationshipType(s))
    : undefined;

  const edgeWhere =
    relFilter && relFilter.length > 0
      ? relFilter.map((r) => `'${escapeSql(r)}'`).join(",")
      : null;

  const [knowledge, documents, gaps, activity, edges] = await Promise.all([
    safeQuery<{
      id: string;
      topic: string;
      question_pattern: string;
      answer_text: string;
      persona: string;
      source_kind: string;
      created_at: string;
    }>(
      "knowledge",
      errors,
      `SELECT id, topic, question_pattern,
              LEFT(answer_text, 400) AS answer_text,
              persona, source_kind, created_at
         FROM public.confirmed_knowledge
        WHERE effective_to IS NULL OR effective_to > NOW()
        ORDER BY created_at DESC
        LIMIT ${KNOWLEDGE_CAP}`,
      [],
      dbOpts,
    ),
    safeQuery<{
      id: string;
      title: string;
      category: string;
      owner_role: string;
      version: number;
      updated_at: string;
    }>(
      "documents",
      errors,
      `SELECT id, title, category, owner_role, version, updated_at
         FROM public.campus_knowledge_docs
        WHERE is_published = TRUE
        ORDER BY updated_at DESC
        LIMIT ${DOCS_CAP}`,
      [],
      dbOpts,
    ),
    safeQuery<{
      id: string;
      normalized_query: string;
      abstention_reason: string | null;
      status: string;
      created_at: string;
    }>(
      "gaps",
      errors,
      `SELECT id, normalized_query, abstention_reason, status, created_at
         FROM public.agent_abstentions
        WHERE status IN ('OPEN', 'CLUSTERED')
        ORDER BY created_at DESC
        LIMIT ${GAPS_CAP}`,
      [],
      dbOpts,
    ),
    safeQuery<{
      lane: string;
      tool_name: string | null;
      tool_status: string | null;
      created_at: string;
    }>(
      "activity",
      errors,
      `SELECT lane, tool_name, tool_status, created_at
         FROM public.agent_traces
        WHERE created_at >= NOW() - INTERVAL '7 days'
        ORDER BY created_at DESC
        LIMIT ${ACTIVITY_CAP}`,
      [],
      dbOpts,
    ),
    safeQuery<{
      id: string;
      source_kind: EntityKind;
      source_id: string;
      target_kind: EntityKind;
      target_id: string;
      relationship: string;
      evidence_type: EvidenceType;
      provenance: string | null;
      confidence: number | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
    }>(
      "edges",
      errors,
      `SELECT id::text, source_kind, source_id, target_kind, target_id,
              relationship, evidence_type, provenance, confidence,
              created_by::text AS created_by,
              created_at::text AS created_at, updated_at::text AS updated_at
         FROM public.knowledge_edges
        ${edgeWhere ? `WHERE relationship IN (${edgeWhere})` : ""}
        ORDER BY updated_at DESC
        LIMIT ${EDGES_CAP}`,
      [],
      dbOpts,
    ),
  ]);

  return ok({
    knowledge: knowledge.slice(0, KNOWLEDGE_CAP),
    documents: documents.slice(0, DOCS_CAP),
    gaps: gaps.slice(0, GAPS_CAP).map((g) => ({
      ...g,
      query: (g.normalized_query ?? "").trim(),
    })),
    // Defence in depth: the SQL caps at ACTIVITY_CAP; slice again so a mock or
    // future query change can never return an unbounded activity payload.
    activity: activity.slice(0, ACTIVITY_CAP),
    // Typed, evidence-aware relationships (Workstream A). Durable, verified,
    // source-derived, keyword and inferred edges — each with provenance.
    // Empty array is an honest empty (no relationships recorded yet), never a
    // fabricated link. A failing section is recorded in meta.errors.
    edges: edges.slice(0, EDGES_CAP).map(toKnowledgeEdge),
    meta: {
      as_of: new Date().toISOString(),
      source:
        "confirmed_knowledge + campus_knowledge_docs + agent_abstentions + agent_traces + knowledge_edges",
      stale: false,
      relationshipFilter: relFilter && relFilter.length > 0 ? relFilter : undefined,
      errors: Object.keys(errors).length > 0 ? errors : undefined,
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin"],
});