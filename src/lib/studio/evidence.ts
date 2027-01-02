// src/lib/studio/evidence.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream D — Consistent evidence + freshness model for the Studio.
//
// A single `Evidence` record describes one system-derived fact and how much we
// trust it right now. It is used by every workspace that displays a
// data-derived value so the UI can:
//
//   · label a value as verified / source-derived / inferred / unavailable
//   · mark a value STALE (older than its maxFreshness) instead of hiding it
//   · never present a successful HTTP call as proof of overall health
//
// `classifyStaleness` is the single source of truth for the "is this live?"
// decision. Missing data is NEVER coerced to a zero or a live value — it is
// classified `unavailable`.
// ─────────────────────────────────────────────────────────────────────────────

export type EvidenceStatus = "verified" | "source-derived" | "inferred" | "unavailable";
export type Freshness = "live" | "stale" | "unknown";

export interface Evidence<T> {
  /** The fact value. `null` when the source is unavailable. */
  value: T | null;
  /** Where it came from (table, route, or source name). */
  source: string;
  /** The concrete entity this fact is about, when known. */
  entity?: string;
  /** ISO timestamp of the data itself. */
  timestamp: string | null;
  /** ISO timestamp of when this client fetched it. */
  retrievedAt: string | null;
  /** How trustworthy the value is. */
  status: EvidenceStatus;
  /** Whether the value is stale *right now*. */
  freshness: Freshness;
  /** Provenance / citation string for the UI ("GET /api/… @ 10:32"). */
  provenance: string;
}

export interface FreshnessOptions {
  /** Data is stale when older than this many milliseconds. */
  maxAgeMs?: number;
  /** "Now" — injected in tests so staleness is deterministic. */
  now?: number;
}

export function classifyFreshness(
  value: unknown,
  dataTimestamp: string | null,
  retrievedAt: string | null,
  opts: FreshnessOptions = {}
): Freshness {
  // No value → we cannot say it is live or stale.
  if (value === null || value === undefined) return "unknown";
  if (!dataTimestamp || !retrievedAt) return "unknown";
  const maxAgeMs = opts.maxAgeMs ?? 5 * 60 * 1000;
  const now = opts.now ?? Date.now();
  const ageMs = now - new Date(dataTimestamp).getTime();
  return ageMs <= maxAgeMs ? "live" : "stale";
}

/**
 * Build an `Evidence` for a value. When `value` is null/undefined the result is
 * classified `unavailable` — the UI must show a "no data" affordance, not a
 * fabricated zero.
 */
export function makeEvidence<T>(args: {
  value: T | null;
  source: string;
  entity?: string;
  dataTimestamp?: string | null;
  retrievedAt?: string | null;
  status?: EvidenceStatus;
  provenance?: string;
  maxAgeMs?: number;
  now?: number;
}): Evidence<T> {
  const hasValue = args.value !== null && args.value !== undefined;
  const status: EvidenceStatus = hasValue
    ? (args.status ?? "source-derived")
    : "unavailable";
  return {
    value: hasValue ? (args.value as T) : null,
    source: args.source,
    entity: args.entity,
    timestamp: hasValue ? args.dataTimestamp ?? null : null,
    retrievedAt: args.retrievedAt ?? null,
    status,
    freshness: classifyFreshness(
      hasValue ? args.value : null,
      args.dataTimestamp ?? null,
      args.retrievedAt ?? null,
      { maxAgeMs: args.maxAgeMs, now: args.now }
    ),
    provenance: args.provenance ?? `source:${args.source}`,
  };
}
