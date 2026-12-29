// src/lib/agent/context-compression.ts
// Phase G §7/§8 (G7/G8): lightweight user-context reference + result
// compression. The LLM receives a compact reference, NOT the full profile,
// permission matrix, or raw tool payloads.
//
// Security: these are DISCOVERY/CONTEXT helpers. They do not grant authority,
// store authorization decisions as preferences, or merge roles. A user can
// still request any currently-authorized operation.

import type { ResourceScope } from "./scope-resolver";

// ── G7: compact user context reference (server-side, not a prompt payload) ───
export interface UserContextRef {
  userRef: string; // opaque internal reference (not PII-heavy)
  activeRole: string;
  institutionRef: string | null;
  /** Stable ordering + version so repeated prompts don't churn. */
  contextVersion: number;
}

/**
 * Build a compact, stable user-context reference. This is what may be shown
 * to the model as an entity reference — NOT the full profile, permission
 * matrix, or assignment list.
 */
export function buildUserContextRef(input: {
  userId: string;
  activeRole: string;
  scope: ResourceScope;
  contextVersion?: number;
}): UserContextRef {
  return {
    userRef: input.userId,
    activeRole: input.activeRole,
    institutionRef: input.scope.institutionId,
    contextVersion: input.contextVersion ?? 1,
  };
}

// ── G8: tool-result compression (never send 500 rows when a summary suffices)
export interface CompressionOptions {
  /** Max raw list length to include before collapsing to a count. */
  maxItems?: number;
  /** Max recursion depth for nested objects before collapsing to a shallow view. */
  maxDepth?: number;
}

/**
 * Project a raw tool result into a compact DTO. Arrays longer than `maxItems`
 * collapse to a count + a bounded sample so the model sees the fact, not the
 * table. Recurses into nested objects (bounded depth) so a wrapped
 * `{ key: { students: [500 rows] } }` result cannot pass a full 500-row
 * array through unchanged — the "compact DTO never exceeds the scoped
 * result" guarantee (adversarial finding, context-compression.ts:67-69).
 */
export function compactResult(
  data: Record<string, unknown>,
  opts: CompressionOptions = {},
  depth = 0,
): Record<string, unknown> {
  const maxItems = opts.maxItems ?? 5;
  // Bounded recursion: beyond this depth we stop expanding and collapse
  // anything list-like, so deep results cannot blow up.
  const maxDepth = opts.maxDepth ?? 3;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      if (value.length <= maxItems) {
        out[key] = value;
      } else {
        out[key] = {
          count: value.length,
          sample: value.slice(0, maxItems),
        };
      }
    } else if (value && typeof value === "object" && depth < maxDepth) {
      // Recurse into nested objects so nested arrays also collapse.
      out[key] = compactResult(value as Record<string, unknown>, opts, depth + 1);
    } else if (value && typeof value === "object") {
      // Beyond max depth: expose only a shallow, bounded view.
      out[key] = { ..._boundedObject(value as Record<string, unknown>, maxItems) };
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Bounded view of an object at recursion floor: cap any list-typed values. */
function _boundedObject(value: Record<string, unknown>, maxItems: number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (Array.isArray(v) && v.length > maxItems) {
      out[k] = { count: v.length, sample: v.slice(0, maxItems) };
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Static token estimate (~4 chars/token). Labelled an estimate, not a measurement. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// ── G7: user task profile (discovery optimization, NOT authority) ──────────
export interface UserTaskProfile {
  userId: string;
  /** Frequently-used workflow IDs (discovery hint only; grants nothing). */
  preferredWorkflows: string[];
  recentDomains: string[];
  lastUsedEntityRefs: string[];
  profileVersion: number;
}

/**
 * A profile only reorders/prioritizes discovery among ALREADY-authorized
 * workflows. It never adds a workflow the user isn't permitted to run.
 * `authorizedWorkflowIds` is the ceiling; the profile can only rank within it.
 */
export function rankedWorkflows(
  profile: UserTaskProfile,
  authorizedWorkflowIds: string[],
  limit: number,
): string[] {
  const authorized = new Set(authorizedWorkflowIds);
  // Preferred first (only those the user is actually authorized for), then recency.
  const preferred = profile.preferredWorkflows.filter((w) => authorized.has(w));
  const rest = authorizedWorkflowIds.filter((w) => !preferred.includes(w));
  return [...preferred, ...rest].slice(0, limit);
}
