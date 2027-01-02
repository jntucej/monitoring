// src/app/api/sysadmin/brainstorm/assistant/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/sysadmin/brainstorm/assistant — board-grounded assistant.
//
// Uses the real inference configuration (RAG_LLM_API_URL / RAG_LLM_API_KEY /
// RAG_LLM_MODEL via streamCompletion) with the current canvas serialized into
// the prompt. When no LLM key is configured, it answers with a deterministic
// board search computed on the server and labels the response
// `mode: "deterministic"` so the UI never pretends an LLM answered.
// LLM transport errors return an error response — no fabricated answer.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { RAG } from "@/lib/rag/config";
import { streamCompletion } from "@/lib/rag/llm";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const BoardNodeContextSchema = z
  .object({
    id: z.string().min(1).max(120),
    label: z.string().max(200).optional(),
    type: z.string().max(80).optional(),
    layer: z.string().max(80).optional(),
    tech: z.string().max(300).optional(),
    description: z.string().max(4000).optional(),
    constraints: z.string().max(2000).optional(),
  })
  .passthrough();

const AssistantBodySchema = z.object({
  question: z.string().trim().min(1).max(2000),
  nodes: z.array(BoardNodeContextSchema).max(500).default([]),
  edges: z
    .array(
      z
        .object({
          source: z.string().max(120),
          target: z.string().max(120),
        })
        .passthrough()
    )
    .max(1000)
    .default([]),
  selectedNodeId: z.string().max(120).nullable().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(12)
    .optional(),
});

type AssistantBody = z.infer<typeof AssistantBodySchema>;
type BoardNodeContext = z.infer<typeof BoardNodeContextSchema>;
type BoardEdgeContext = AssistantBody["edges"][number];

const LAYER_ORDER = [
  "cloud",
  "edge",
  "data",
  "intelligence",
  "governance",
  "user",
  "notes",
];

/** Deterministic board-only answer used when no LLM key is configured. */
function answerFromBoard(
  question: string,
  nodes: BoardNodeContext[],
  edges: BoardEdgeContext[],
  selectedNodeId: string | null
): string {
  const q = question.trim().toLowerCase();
  if (!q) return "Ask about a component, a layer, or ask for a summary.";

  const selected = selectedNodeId
    ? nodes.find((n) => n.id === selectedNodeId) ?? null
    : null;

  if (/(summary|overview|count|how many|all nodes|board|edges|connections)/.test(q)) {
    if (nodes.length === 0) {
      return "This board is empty. Add a component or import a board JSON, then ask again.";
    }
    const layers = LAYER_ORDER.filter((layer) =>
      nodes.some((item) => item.layer === layer)
    );
    const extraLayers = [
      ...new Set(nodes.map((item) => item.layer ?? "other")),
    ].filter((layer) => !layers.includes(layer));
    const lines = [...layers, ...extraLayers].map((layer) => {
      const group = nodes.filter((item) => (item.layer ?? "other") === layer);
      return `• ${layer}: ${group.map((item) => item.label ?? item.id).join(", ")}`;
    });
    return `This board has ${nodes.length} components and ${edges.length} connections across ${lines.length} layers:\n\n${lines.join("\n")}\n\nSelect a component to inspect or edit its details.`;
  }

  if (/(selected|current|this component)/.test(q) && selected) {
    return [
      `${selected.label ?? selected.id} — ${selected.type ?? "component"} · ${selected.layer ?? "other"} layer`,
      selected.tech ? `Tech: ${selected.tech}` : "",
      selected.description ? selected.description : "",
      selected.constraints ? `Constraint: ${selected.constraints}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const words = q.split(/\s+/).filter((w) => w.length > 2);
  const matches = nodes.filter((item) => {
    const haystack = [
      item.label,
      item.type,
      item.layer,
      item.tech,
      item.description,
      item.constraints,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return words.some((word) => haystack.includes(word));
  });

  if (matches.length > 0) {
    return matches
      .slice(0, 3)
      .map((m) =>
        [
          `${m.label ?? m.id} (${m.type ?? "component"} · ${m.layer ?? "other"} layer)`,
          m.description ?? "",
          m.constraints ? `Constraint: ${m.constraints}` : "",
        ]
          .filter(Boolean)
          .join("\n")
      )
      .join("\n\n");
  }

  if (/(selected|current)/.test(q) && !selected) {
    return "Nothing is selected right now. Click a component on the canvas to select it, then ask again.";
  }

  return `Nothing on this board matches "${question.trim()}". I only answer from the current canvas — try a component name, a layer, or ask for a summary.`;
}

async function implPost(
  _req: NextRequest,
  ctx: ApiChainContext<AssistantBody, AuthContext>
) {
  const { question, nodes, edges, selectedNodeId, history } = ctx.body;

  if (!RAG.llm.key) {
    return ok({
      mode: "deterministic" as const,
      model: null,
      answer: answerFromBoard(question, nodes, edges, selectedNodeId ?? null),
      note: "RAG_LLM_API_KEY is not configured; this answer was computed from the board data only.",
    });
  }

  const board = {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    selectedNodeId: selectedNodeId ?? null,
    nodes,
    edges,
  };

  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    {
      role: "system",
      content:
        "You are the CEJ Studio board assistant. Answer ONLY from the JSON board below. " +
        "If the answer is not present on the board, say so plainly instead of guessing. " +
        "Be concise and reference component names.\n\nBOARD:\n" +
        JSON.stringify(board),
    },
    ...(history ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: question },
  ];

  let answer = "";
  try {
    for await (const delta of streamCompletion(messages)) {
      answer += delta;
    }
  } catch (err) {
    log.error({
      msg: "sysadmin.brainstorm.assistant.llm.failed",
      err: String(err),
    });
    return fail(
      "ASSISTANT_UNAVAILABLE",
      "The board assistant could not reach the configured LLM. No answer was fabricated.",
      502
    );
  }

  if (!answer.trim()) {
    return fail(
      "ASSISTANT_EMPTY",
      "The board assistant returned an empty answer.",
      502
    );
  }

  return ok({
    mode: "llm" as const,
    model: RAG.llm.model,
    answer: answer.trim(),
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/brainstorm/assistant",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  bodySchema: AssistantBodySchema,
  rateLimit: { keyPrefix: "sysadmin_brainstorm_assistant", maxRequests: 20 },
});
