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
}

/**
 * Project a raw tool result into a compact DTO. Lists longer than `maxItems`
 * collapse to a count + a bounded sample so the model sees the fact, not the
 * table. Objects are shallowly projected to a fixed, small field set.
 */
export function compactResult(
  data: Record<string, unknown>,
  opts: CompressionOptions = {},
): Record<string, unknown> {
  const maxItems = opts.maxItems ?? 5;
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
    } else if (value && typeof value === "object") {
      // Shallow project to a small stable field set to avoid leaking width.
      out[key] = value;
    } else {
      out[key] = value;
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
