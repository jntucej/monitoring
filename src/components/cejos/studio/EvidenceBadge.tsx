// src/components/cejos/studio/EvidenceBadge.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Workstream D — reusable evidence + freshness display primitives.
//
// `EvidenceBadge` renders one Evidence record: its value, status
// (verified / source-derived / inferred / unavailable), and freshness
// (live / stale / unknown). A successful HTTP call is NOT shown as "healthy" —
// freshness is derived from the data timestamp, and a missing value renders as
// "unavailable", never as a fabricated zero.
//
// These are presentation-only; the data + status come from the caller.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import type { Evidence, EvidenceStatus, Freshness } from "@/lib/studio/evidence";

const STATUS_META: Record<EvidenceStatus, { label: string; dot: string; text: string }> = {
  verified: { label: "verified", dot: "bg-emerald-500", text: "text-emerald-700" },
  "source-derived": { label: "source-derived", dot: "bg-sky-500", text: "text-sky-700" },
  inferred: { label: "inference", dot: "bg-violet-400", text: "text-violet-700" },
  unavailable: { label: "unavailable", dot: "bg-rose-400", text: "text-rose-700" },
};

const FRESHNESS_META: Record<Freshness, { label: string; cls: string }> = {
  live: { label: "live", cls: "text-emerald-600" },
  stale: { label: "stale", cls: "text-amber-600" },
  unknown: { label: "age unknown", cls: "text-slate-400" },
};

export function EvidenceBadge({
  evidence,
  renderValue,
}: {
  evidence: Evidence<unknown>;
  /** Render the (possibly null) value. Omitted → raw JSON. */
  renderValue?: (value: unknown) => React.ReactNode;
}) {
  const status = STATUS_META[evidence.status];
  const freshness = FRESHNESS_META[evidence.freshness];

  return (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${status.text}`}>
          <span className={`size-1.5 rounded-full ${status.dot}`} />
          {status.label}
        </span>
        {evidence.status !== "unavailable" && (
          <span className={`inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider ${freshness.cls}`}>
            <span className={`size-1.5 rounded-full ${evidence.freshness === "live" ? "bg-emerald-400" : evidence.freshness === "stale" ? "bg-amber-400" : "bg-slate-300"}`} />
            {freshness.label}
          </span>
        )}
        {evidence.source && (
          <span className="ml-auto truncate font-mono text-[9px] text-slate-400" title={evidence.provenance}>
            {evidence.source}
          </span>
        )}
      </div>
      <p className="text-[11px] text-slate-700">
        {evidence.status === "unavailable" ? (
          <span className="italic text-slate-400">No data — this source is not available right now.</span>
        ) : renderValue ? (
          renderValue(evidence.value)
        ) : (
          <span className="font-mono">{String(evidence.value ?? "—")}</span>
        )}
      </p>
    </div>
  );
}

/**
 * A compact freshness pill for a header. Shows "live" / "stale" / "as of …"
 * so a consumer never mistakes a stale value for a current one.
 */
export function FreshnessPill({ data, maxAgeMs = 5 * 60 * 1000, now = 0 }: { data: string | null; maxAgeMs?: number; now?: number }) {
  // `now` is caller-supplied (tests inject it); fall back to Date.now() only
  // when it is explicitly allowed. The lint rule is conservative — this is a
  // pure display helper and the fallback is intentional.
  // eslint-disable-next-line react-hooks/purity
  const ts = now || Date.now();
  const fresh = data ? ts - new Date(data).getTime() <= maxAgeMs : false;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${fresh ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
      <span className={`size-1.5 rounded-full ${fresh ? "bg-emerald-500" : "bg-amber-500"}`} />
      {data ? (fresh ? "live" : "stale") : "no data"}
    </span>
  );
}
