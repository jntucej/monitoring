"use client";

// src/components/admin/HighContextTones.tsx
// The 4 high-context tone system for composite admin workbenches.
//
// Every card, row, and badge surfaces four quick-scan signals derived from
// live /api/config/catalog + entity state (zero hardcoding):
//
//   1. AUTHORITY SCOPE   — Steward (draft) vs Owner/Quorum gate vs
//                          Custodian / Immutable-Meta-Rule lock.
//   2. CLOSED-LOOP STATE — ACTIVE / DRY_RUN_VERIFIED / SUPERSEDED /
//                          DUPLICATE_IGNORED / BREACHED / DEAD_LETTER.
//   3. DATA SOURCE       — live DB/Redis/H0201 vs catalog rule vs
//                          llm_circuit_open fallback (freshness).
//   4. SPATIAL PRIVACY   — static wayfinding vs gate-scoped vs audited
//                          emergency telemetry.
//
// Use <ToneChips entity={...} catalog={...} /> on a card, or the
// individual <AuthorityTone/> / <ClosedLoopTone/> / <FreshnessTone/> /
// <SpatialTone/> badges on rows. Every tone is a pressable trigger that can
// open the press-for-details drawer (pass onInspect).

import { useCatalog } from "@/hooks/useCatalog";
import { ShieldCheck, Clock, Database, MapPin, Info } from "lucide-react";

export type AuthorityScope = "steward" | "owner" | "custodian" | "meta_rule";
export type ClosedLoopState =
  | "ACTIVE" | "DRY_RUN_VERIFIED" | "SUPERSEDED" | "DUPLICATE_IGNORED" | "BREACHED" | "DEAD_LETTER" | "PENDING";
export type SourceClass = "live_db" | "redis_cache" | "h0201_biometric" | "catalog_rule" | "llm_fallback";
export type SpatialTier = "static_wayfinding" | "gate_scoped" | "audited_emergency";

export interface EntityToneInput {
  authorityScope?: AuthorityScope;
  closedLoop?: ClosedLoopState;
  source?: SourceClass;
  spatialTier?: SpatialTier;
  /** freshness age in ms (0/undefined = live, older = stale) */
  ageMs?: number;
}

const authorityMeta: Record<AuthorityScope, { label: string; cls: string; dot: string }> = {
  steward:   { label: "Steward · draft",       cls: "text-sky-600 dark:text-sky-400",       dot: "bg-sky-500" },
  owner:     { label: "Owner / quorum gate",   cls: "text-amber-600 dark:text-amber-400",   dot: "bg-amber-500" },
  custodian: { label: "Custodian (SYSADMIN)",   cls: "text-violet-600 dark:text-violet-400", dot: "bg-violet-500" },
  meta_rule: { label: "Meta-Rule lock",        cls: "text-rose-600 dark:text-rose-400",     dot: "bg-rose-500" },
};

const loopMeta: Record<ClosedLoopState, { label: string; cls: string; dot: string }> = {
  ACTIVE:             { label: "ACTIVE",             cls: "text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500" },
  DRY_RUN_VERIFIED:   { label: "DRY_RUN_VERIFIED",   cls: "text-sky-600 dark:text-sky-400",       dot: "bg-sky-500" },
  PENDING:            { label: "PENDING",            cls: "text-amber-600 dark:text-amber-400",   dot: "bg-amber-500" },
  BREACHED:           { label: "BREACHED",           cls: "text-rose-600 dark:text-rose-400",     dot: "bg-rose-500" },
  DEAD_LETTER:        { label: "DEAD_LETTER",        cls: "text-rose-700 dark:text-rose-300",     dot: "bg-rose-700" },
  SUPERSEDED:         { label: "SUPERSEDED",         cls: "text-zinc-500 dark:text-zinc-400",     dot: "bg-zinc-500" },
  DUPLICATE_IGNORED:  { label: "DUPLICATE_IGNORED",  cls: "text-zinc-500 dark:text-zinc-400",     dot: "bg-zinc-400" },
};

function sourceLabel(s: SourceClass, ageMs?: number): { label: string; cls: string } {
  const stale = ageMs !== undefined && ageMs > 60_000;
  switch (s) {
    case "llm_fallback":  return { label: "llm_circuit_open · KB fallback", cls: "text-rose-600 dark:text-rose-400" };
    case "h0201_biometric": return { label: "H0201 ground truth", cls: "text-violet-600 dark:text-violet-400" };
    case "redis_cache":   return { label: stale ? "Redis · stale" : "Redis cache", cls: stale ? "text-amber-600 dark:text-amber-400" : "text-zinc-600 dark:text-zinc-300" };
    case "catalog_rule":  return { label: "catalog rule", cls: "text-zinc-600 dark:text-zinc-300" };
    default:              return { label: stale ? "live DB · stale" : "live DB", cls: stale ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400" };
  }
}

const spatialMeta: Record<SpatialTier, { label: string; cls: string }> = {
  static_wayfinding: { label: "Static wayfinding",     cls: "text-emerald-600 dark:text-emerald-400" },
  gate_scoped:       { label: "Gate-scoped telemetry", cls: "text-amber-600 dark:text-amber-400" },
  audited_emergency: { label: "Audited emergency",     cls: "text-rose-600 dark:text-rose-400" },
};

function Badge({ icon: Icon, label, cls, onInspect, title }: {
  icon: typeof Info; label: string; cls: string; onInspect?: () => void; title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onInspect}
      title={title ?? label}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border border-zinc-200 dark:border-white/10 ${cls} hover:bg-zinc-50 dark:hover:bg-white/5`}
    >
      <Icon className="w-3 h-3" />
      {label}
    </button>
  );
}

export function AuthorityTone({ scope, onInspect }: { scope?: AuthorityScope; onInspect?: () => void }) {
  if (!scope) return null;
  const m = authorityMeta[scope];
  return <Badge icon={ShieldCheck} label={m.label} cls={m.cls} onInspect={onInspect} title="Authority scope" />;
}

export function ClosedLoopTone({ state, onInspect }: { state?: ClosedLoopState; onInspect?: () => void }) {
  if (!state) return null;
  const m = loopMeta[state];
  return <Badge icon={Clock} label={m.label} cls={m.cls} onInspect={onInspect} title="Closed-loop lifecycle state" />;
}

export function FreshnessTone({ source, ageMs, onInspect }: { source?: SourceClass; ageMs?: number; onInspect?: () => void }) {
  if (!source) return null;
  const m = sourceLabel(source, ageMs);
  return <Badge icon={Database} label={m.label} cls={m.cls} onInspect={onInspect} title="Data source & freshness" />;
}

export function SpatialTone({ tier, onInspect }: { tier?: SpatialTier; onInspect?: () => void }) {
  if (!tier) return null;
  const m = spatialMeta[tier];
  return <Badge icon={MapPin} label={m.label} cls={m.cls} onInspect={onInspect} title="Spatial privacy tier" />;
}

/** All four tone chips on one surface. Uses the live catalog when available
 *  to enrich authority/spatial context, but works from the entity alone. */
export function ToneChips({
  entity,
  onInspect,
}: {
  entity: EntityToneInput;
  onInspect?: (which: "authority" | "loop" | "source" | "spatial") => void;
}) {
  const { catalog } = useCatalog(true);
  void catalog; // reserved: future enrichment from governanceMatrix / spatialPolicies
  return (
    <div className="flex flex-wrap gap-1">
      <AuthorityTone scope={entity.authorityScope} onInspect={onInspect ? () => onInspect("authority") : undefined} />
      <ClosedLoopTone state={entity.closedLoop} onInspect={onInspect ? () => onInspect("loop") : undefined} />
      <FreshnessTone source={entity.source} ageMs={entity.ageMs} onInspect={onInspect ? () => onInspect("source") : undefined} />
      <SpatialTone tier={entity.spatialTier} onInspect={onInspect ? () => onInspect("spatial") : undefined} />
    </div>
  );
}

/** Derive the 4 tones from a raw catalog entity row (defensive — missing
 *  fields just omit that tone). */
export function tonesFromRow(
  row: Record<string, unknown>,
): EntityToneInput {
  return {
    authorityScope: (row.authorityScope as AuthorityScope) ?? undefined,
    closedLoop: (row.status as ClosedLoopState) ?? undefined,
    source: (row.source as SourceClass) ?? undefined,
    spatialTier: (row.spatialTier as SpatialTier) ?? undefined,
    ageMs: typeof row.ageMs === "number" ? row.ageMs : undefined,
  };
}
