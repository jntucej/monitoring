// src/components/profile/HierarchyExplorer.tsx
"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Search, ChevronDown, ChevronRight, User, FolderOpen,
  ArrowUpRight, Clock,
} from "lucide-react";

interface Rel {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  relationship: string;
  scope_type: string;
  status: string;
  source_name?: string | null;
  source_position?: string | null;
  target_name?: string | null;
  target_position?: string | null;
  effective_from: string;
  effective_to: string | null;
  description?: string | null;
}

const REL_TYPES = [
  "reports_to", "supervises", "delegates_to", "escalates_to",
  "coordinates_with", "collaborates_with", "acts_on_behalf_of", "associated_with",
] as const;

function label(r: string) {
  return r.replace(/_/g, " ");
}

export function HierarchyExplorer() {
  const [rels, setRels] = useState<Rel[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetch("/api/hierarchy", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => setRels(j?.data?.relationships ?? []))
      .catch(() => setRels([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () =>
      rels.filter((r) => {
        if (filter !== "all" && r.relationship !== filter) return false;
        if (search) {
          const hay = `${r.source_name ?? ""} ${r.source_position ?? ""} ${r.target_name ?? ""} ${r.target_position ?? ""}`.toLowerCase();
          if (!hay.includes(search.toLowerCase())) return false;
        }
        return true;
      }),
    [rels, filter, search],
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Hierarchy Explorer</h1>
        <p className="mt-1 text-xs text-text-muted">
          Reporting, supervision, delegation and escalation as independent relationship types —
          not a single org tree.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search people or positions…"
          className="w-full rounded-xl border border-border bg-bg-elevated py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-action-primary/50 focus:outline-none"
        />
      </div>

      {/* Relationship type filter */}
      <div className="flex flex-wrap gap-1.5">
        <TypeChip active={filter === "all"} onClick={() => setFilter("all")}>All</TypeChip>
        {REL_TYPES.map((t) => (
          <TypeChip key={t} active={filter === t} onClick={() => setFilter(t)}>
            {label(t)}
          </TypeChip>
        ))}
      </div>

      {/* Relationship list */}
      {loading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-bg-elevated p-6 text-center">
          <Clock className="mx-auto h-5 w-5 text-text-muted" />
          <p className="mt-2 text-sm text-text-muted">No relationships match.</p>
          <p className="mt-1 text-[11px] text-text-muted/70">
            Add relationships via the admin configuration center.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((r) => (
            <li key={r.id} className="rounded-xl border border-border bg-bg-elevated p-3.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <EntityChip type={r.source_type} id={r.source_id} name={r.source_name} position={r.source_position} />
                <span className="rounded-full bg-action-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-action-primary">
                  {label(r.relationship)}
                </span>
                <EntityChip type={r.target_type} id={r.target_id} name={r.target_name} position={r.target_position} />
              </div>
              {r.description && (
                <p className="mt-1.5 text-[11px] text-text-muted">{r.description}</p>
              )}
              <div className="mt-1.5 flex items-center gap-3 text-[10px] text-text-muted/70">
                <span>since {r.effective_from}</span>
                {r.effective_to && <span>to {r.effective_to}</span>}
                <span className={r.status === "active" ? "text-emerald-500" : "text-amber-500"}>
                  {r.status}
                </span>
                {r.scope_type !== "institutional" && <span>scope: {r.scope_type}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TypeChip({
  active, onClick, children,
}: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
        active
          ? "bg-action-primary text-white"
          : "bg-bg-sunken text-text-muted hover:text-text-primary"
      }`}
    >
      {children}
    </button>
  );
}

function EntityChip({
  type, id, name, position,
}: {
  type: string;
  id: string;
  name?: string | null;
  position?: string | null;
}) {
  const display = type === "position" ? (position ?? "Position") : (name ?? "Person");
  const href =
    type === "position" ? `/positions/${id}` : `/profile/${id}`;
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg bg-bg-sunken px-2 py-1 text-xs font-medium text-text-primary hover:bg-action-primary/10"
    >
      {type === "position" ? (
        <FolderOpen className="h-3 w-3 text-text-muted" />
      ) : (
        <User className="h-3 w-3 text-text-muted" />
      )}
      {display}
      <ArrowUpRight className="h-2.5 w-2.5 text-text-muted/50" />
    </Link>
  );
}
