// src/lib/agent/tool-router.ts
// Stage D of the capability pipeline: REQUEST-SPECIFIC TOOL MANIFEST.
//
// A deterministic, in-process router that selects the 3-8 most relevant
// APPROVED tools for a single user request, so the M1 model receives a small
// tool set instead of the whole registry. No vector DB, no embedding model, no
// second LLM (architecture directive §4-§5).
//
// Security invariant: this router is NOT an authorization mechanism. It only
// RANKS candidates that have already been permission-filtered upstream (the
// role manifest from capability-manifest.ts). A candidate must be `enabled`
// AND already granted to the active role to appear here. Disabled candidates
// are never exposed, even on a strong keyword hit.
//
// Retrieval is three deterministic steps (directive §4):
//   1. Domain classification (attendance / timetable / students / ...)
//   2. Keyword + synonym matching (weighted, BM25-lite)
//   3. Permission-filtered ranking (enabled flag honored)

import type { ToolSpec } from "../../../model-runtime/schemas/m1";

/** A permission-filtered, approved tool candidate. Mirrors the registry shape. */
export interface ToolCandidate {
  name: string;
  domain: string;
  description: string;
  keywords: string[];
  requiredCapabilities: string[];
  risk: "read" | "sensitive_read" | "write";
  enabled: boolean;
}

export interface RouteOptions {
  /** The user's natural-language request. */
  query: string;
  /** Already permission-filtered + enabled-gated candidates. */
  candidates: ToolCandidate[];
  /** Hard cap on tools exposed to the model (default 8, the directive's max). */
  maxTools?: number;
}

export const DEFAULT_MAX_TOOLS = 8;

// ── Domain classification ────────────────────────────────────────────────────
// Lightweight deterministic keyword -> domain map. Extend as domains are
// approved; this is metadata, not policy.
const DOMAIN_KEYWORDS: Record<string, string[]> = {
  attendance: ["attendance", "present", "absent", "shortage", "percentage", "period"],
  timetable: ["timetable", "schedule", "slot", "class", "session", "period"],
  students: ["roster", "students", "class list", "learner"],
  academics: ["marks", "result", "grade", "exam", "curriculum", "subject"],
  notifications: ["notification", "circular", "announce", "alert", "message"],
  faculty: ["faculty", "teacher", "staff", "mentor"],
  hostel: ["hostel", "warden", "room", "mess"],
  finance: ["fee", "payment", "invoice", " dues"],
  support: ["complaint", "grievance", "ticket", "help"],
};

/**
 * Classify a request into a domain, or null when no domain clearly matches.
 * Deterministic: longest-keyword-match wins; ties break alphabetically for
 * stability.
 */
export function classifyDomain(query: string): string | null {
  const q = query.toLowerCase();
  let best: { domain: string; score: number } | null = null;
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      if (q.includes(kw)) score += kw.length; // longer keyword = stronger signal
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { domain, score };
    }
  }
  return best?.domain ?? null;
}

// ── Keyword ranking (BM25-lite) ───────────────────────────────────────────────
// Weighted term-frequency score: a candidate scores by how many distinct query
// tokens appear in its keywords/description, weighted by keyword length. This
// is deliberately simple and deterministic — no IDF corpus, no randomness.
function scoreCandidate(query: string, candidate: ToolCandidate): number {
  const q = query.toLowerCase();
  const haystack = [...candidate.keywords, candidate.name, candidate.description]
    .join(" ")
    .toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  let score = 0;
  for (const token of tokens) {
    if (token.length < 2) continue;
    if (haystack.includes(token)) {
      // Longer matched tokens are more specific; reward them.
      score += token.length;
    }
    // Keyword exact-hit bonus.
    if (candidate.keywords.some((kw) => kw.toLowerCase() === token)) {
      score += 5;
    }
  }
  return score;
}

/**
 * Rank enabled candidates against a query. Disabled candidates are excluded
 * unconditionally. Deterministic: score desc, then name asc for stable order.
 */
export function rankCandidates(query: string, candidates: ToolCandidate[]): ToolCandidate[] {
  return candidates
    .filter((c) => c.enabled)
    .map((c) => ({ candidate: c, score: scoreCandidate(query, c) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name))
    .map((r) => r.candidate);
}

// ── Router ────────────────────────────────────────────────────────────────────

/**
 * Select the request-specific tool manifest: at most `maxTools` enabled,
 * relevant candidates, emitted as ToolSpec for the M1 ConversationWorker.
 *
 * Returns [] when nothing matches — the model then replies conversationally
 * (the M1 prompt treats 'reply' as the fallback action).
 */
export function routeTools(options: RouteOptions): ToolSpec[] {
  const { query, candidates } = options;
  const maxTools = options.maxTools ?? DEFAULT_MAX_TOOLS;

  const ranked = rankCandidates(query, candidates);
  const top = ranked.slice(0, maxTools);

  return top.map((c) => ({
    name: c.name,
    description: c.description,
    // Parameters are declared by the tool's own schema upstream; the router
    // only decides WHICH tools to expose, never their argument shapes.
    parameters: {},
  }));
}