"use client";

/**
 * Shared Learning Center / workbench UI kit — catalog-driven, zero hardcoded
 * domain values.
 *
 * Contract: callers pass normalized view models (FieldProvenance,
 * GuideNavItem, CanonicalPresenceRow). No regulation numbers, SLA values,
 * permission strings, or role keys are written into JSX here — everything
 * domain-specific arrives as data from GET /api/config/catalog + spec
 * loaders.
 *
 * Uses the app's Tailwind design tokens (bg-bg-base, text-text-secondary,
 * border-border, text-action-primary, bg-bg-subtle) for light/dark parity
 * with the rest of the app.
 */
import { useState } from "react";
import Link from "next/link";

export type AuthorityTone = "steward" | "quorum" | "meta_lock" | "custodian" | "scoped";
export type LifecycleTone =
  | "ACTIVE"
  | "DRY_RUN_VERIFIED"
  | "SUPERSEDED"
  | "DUPLICATE_IGNORED"
  | "BREACHED"
  | "DEAD_LETTER"
  | "ROLLED_BACK";

export interface FieldProvenance {
  label: string;
  value: string | number | null | undefined;
  source?: "live_db" | "catalog_policy" | "retention_archive" | "degraded_fallback";
  tone?: AuthorityTone;
  chain?: string; // e.g. "Steward: OIE -> Owner: Principal -> Custodian: Sysadmin"
  lockReason?: string;
  policyVersion?: string;
  outboxRef?: string;
}

export interface GuideNavItem {
  slug: string;
  title: string;
  sourceRef?: string;
}

// ---------------------------------------------------------------------------
// 1. Guide navigation rail (learning-center /learning-center/<role>)
// ---------------------------------------------------------------------------

export function GuideNavRail({
  prefix,
  items,
  activeSlug,
  completedSlugs,
  onToggleComplete,
}: {
  prefix: string;
  items: GuideNavItem[];
  activeSlug?: string;
  completedSlugs?: string[];
  onToggleComplete?: (slug: string) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = items.filter(
    (i) =>
      i.title.toLowerCase().includes(query.toLowerCase()) ||
      i.slug.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <aside className="w-full md:w-72 shrink-0 space-y-2.5" aria-label="Guide chapters">
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter chapters…"
        aria-label="Filter guide chapters"
        className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary outline-none focus:border-action-primary"
      />
      <nav className="space-y-1">
        {filtered.map((item) => {
          const isActive = item.slug === activeSlug;
          const isDone = completedSlugs?.includes(item.slug);
          return (
            <div
              key={item.slug}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                isActive
                  ? "border-action-primary bg-bg-subtle font-semibold text-text-primary"
                  : "border-border bg-bg-base text-text-secondary"
              }`}
            >
              <Link href={`${prefix}/${item.slug}`} className="truncate pr-2">
                {item.title}
              </Link>
              {onToggleComplete ? (
                <button
                  type="button"
                  onClick={() => onToggleComplete(item.slug)}
                  className="shrink-0 rounded bg-bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-text-secondary hover:text-text-primary"
                >
                  {isDone ? "Done" : "Mark"}
                </button>
              ) : null}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// 2. Catalog-backed value renderer (never hardcodes policy numbers)
// ---------------------------------------------------------------------------

export function LiveCatalogValue({
  value,
  unit = "",
  fallback = "not configured",
}: {
  value: string | number | null | undefined;
  unit?: string;
  fallback?: string;
}) {
  if (value === null || value === undefined || value === "") {
    return (
      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
        {fallback}
      </span>
    );
  }
  return (
    <span className="font-semibold tabular-nums text-text-primary">
      {String(value)}
      {unit ? ` ${unit}` : ""}
    </span>
  );
}

// ---------------------------------------------------------------------------
// 3. High-context badge (authority + lifecycle + source)
// ---------------------------------------------------------------------------

const AUTHORITY_STYLES: Record<AuthorityTone, string> = {
  steward: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  quorum: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  meta_lock: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  custodian: "border-border bg-bg-subtle text-text-secondary",
  scoped: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
};

export function ContextToneBadge({
  authority,
  lifecycle,
  source,
}: {
  authority?: AuthorityTone;
  lifecycle?: LifecycleTone;
  source?: FieldProvenance["source"];
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      {authority ? (
        <span
          className={`rounded-full border px-2 py-0.5 font-semibold ${AUTHORITY_STYLES[authority]}`}
        >
          {authority.replace("_", " ").toUpperCase()}
        </span>
      ) : null}
      {lifecycle ? (
        <span className="rounded-full border border-border bg-bg-base px-2 py-0.5 font-mono text-text-secondary">
          {lifecycle}
        </span>
      ) : null}
      {source ? (
        <span className="rounded-full border border-border bg-bg-subtle px-2 py-0.5 text-text-muted">
          {source.replace("_", " ")}
        </span>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Press-for-details field + drawer for locked / read-only values
// ---------------------------------------------------------------------------

export function PressableProvenanceField({ field }: { field: FieldProvenance }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-border bg-bg-base p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-xs"
      >
        <span className="text-text-muted">{field.label}</span>
        <LiveCatalogValue value={field.value} />
      </button>
      {open ? (
        <div className="mt-2.5 space-y-1.5 border-t border-border pt-2 text-[11px] text-text-secondary">
          {(field.tone || field.source) && (
            <ContextToneBadge authority={field.tone} source={field.source} />
          )}
          {field.chain ? <p>Chain: {field.chain}</p> : null}
          {field.lockReason ? <p>Lock reason: {field.lockReason}</p> : null}
          {field.policyVersion ? <p>Policy: {field.policyVersion}</p> : null}
          {field.outboxRef ? <p className="font-mono">Outbox: {field.outboxRef}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Canonical presence + uncategorized side-bucket row mapper
// ---------------------------------------------------------------------------

export interface CanonicalPresenceRow {
  userId: string;
  uniqueId: string;
  name: string;
  role: string;
  isCategorized: boolean;
  uncategorizedReason?: string;
  presenceBadge: "IN_CAMPUS" | "OFF_CAMPUS" | "ON_PASS" | "UNMATCHED_STATE" | "UNVERIFIED";
  anomalies?: string[];
}

export function PresenceBucketList({
  rows,
  onInspect,
}: {
  rows: CanonicalPresenceRow[];
  onInspect: (row: CanonicalPresenceRow) => void;
}) {
  const [bucket, setBucket] = useState<"ALL" | "UNCATEGORIZED" | "ANOMALY">("ALL");
  const visible = rows.filter((r) => {
    if (bucket === "UNCATEGORIZED") return !r.isCategorized;
    if (bucket === "ANOMALY")
      return Boolean(r.anomalies?.length) || r.presenceBadge === "UNMATCHED_STATE";
    return true;
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 text-xs">
        {(["ALL", "ANOMALY", "UNCATEGORIZED"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setBucket(tab)}
            className={`rounded-lg px-2.5 py-1 font-semibold ${
              bucket === tab
                ? "bg-text-primary text-bg-base"
                : "bg-bg-subtle text-text-secondary hover:text-text-primary"
            }`}
          >
            {tab === "UNCATEGORIZED"
              ? `Uncategorized (${rows.filter((r) => !r.isCategorized).length})`
              : tab}
          </button>
        ))}
      </div>
      <div className="divide-y divide-border rounded-lg border border-border bg-bg-base">
        {visible.length === 0 ? (
          <p className="p-3 text-xs text-text-muted">No rows in this bucket.</p>
        ) : (
          visible.map((row) => (
            <button
              key={row.userId}
              type="button"
              onClick={() => onInspect(row)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-xs hover:bg-bg-subtle"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-text-primary">
                  {row.name} <span className="font-mono text-text-muted">({row.uniqueId})</span>
                </p>
                <p className="text-[11px] text-text-muted">
                  {row.isCategorized
                    ? row.role
                    : `Uncategorized: ${row.uncategorizedReason ?? "missing scope join"}`}
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-bg-subtle px-2 py-0.5 font-mono text-[11px] text-text-secondary">
                {row.presenceBadge}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
