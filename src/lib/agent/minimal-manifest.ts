// src/lib/agent/minimal-manifest.ts
// Phase H §4: MINIMAL TOOL MANIFEST.
//
// Builds the ONLY tool definitions a request may expose to the shared LLM:
// the request-relevant subset of the user's ALREADY-ELIGIBLE capabilities,
// projected to a minimal shape (id + one-line description + strict param
// schema). It is a discoverability mechanism, never an authorization grant.
//
// Exclusions (hard): the full registry, the permission matrix, the role list,
// the user's assignments, other users' tools, internal URLs, DB details, and
// any tool that is not in the exact request-specific eligible set.

import type { ToolSpec } from "../../../model-runtime/schemas/m1";
import type { EligibleTool } from "./eligibility";

/**
 * The minimal, request-specific manifest: only the eligible tools that are
 * relevant to this request, in a stable order, capped at `maxTools`.
 *
 * `eligible` is the authorization-filtered set (Phase F `computeEligibleTools`);
 * `relevant` is the request-relevance-filtered subset (Phase G router). The
 * manifest can never contain a tool that is not in `eligible`.
 */
export function buildMinimalManifest(
  eligible: EligibleTool[],
  relevant: Set<string>,
  maxTools: number,
): { manifest: ToolSpec[]; exposureCount: number } {
  const manifest: ToolSpec[] = [];
  for (const item of eligible) {
    // A tool only appears if it is both eligible AND request-relevant.
    if (!relevant.has(item.capability.id)) continue;
    manifest.push({
      name: item.capability.id,
      description: item.capability.description,
      parameters: item.capability.argumentSchema,
    });
    if (manifest.length >= maxTools) break;
  }
  return { manifest, exposureCount: manifest.length };
}

/**
 * Validate a model-proposed tool call against the exact request-specific
 * manifest. A fabricated or out-of-manifest tool ID is rejected. The gateway
 * STILL revalidates authorization + scope independently (the manifest is not
 * trusted at execution).
 */
export function isToolInManifest(manifest: ToolSpec[], proposed: string): boolean {
  return manifest.some((t) => t.name === proposed);
}
