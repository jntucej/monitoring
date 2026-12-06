// src/components/profile/HierarchySpatialTree.tsx
//
// Renders the live position + hierarchy engine using the SAME top-down
// org-chart tree structure the spatial people map uses (tier-driven rows,
// parentId edges, node deep-links) — but sourced from /api/positions and
// /api/hierarchy instead of the hardcoded spatial adapters.
//
// Nodes:
//   tier 0 — the institutional root (Principal) position
//   tier 1 — top positions (Vice Principal, Dean, Controller of Examinations,
//             Chief Warden)
//   tier 2 — subordinate positions / people
//   tier 3 — people / occupants
//
// Edges come from active hierarchy relationships (reports_to, supervises,
// delegates_to, escalates_to, …), so the tree reflects the real relationship
// graph rather than invented reporting lines. Every node deep-links to its
// /profile/:id or /positions/:id preview.

"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { FolderOpen, User, ArrowUpRight, Network, GitBranch } from "lucide-react";

interface HRel {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  relationship: string;
  source_name?: string | null;
  source_position?: string | null;
  target_name?: string | null;
  target_position?: string | null;
  status: string;
}

interface PosSummary {
  id: string;
  position_key: string;
  display_title: string;
  occupant_name: string | null;
  occupant_id: string | null;
  is_active: boolean;
}

interface TreeEntity {
  key: string;              // unique node key
  label: string;
  sub: string;
  kind: "position" | "person";
  href: string;            // profile or position preview
  tier: number;
  parentKey: string | null;
  relationships: string[]; // labels of relationships that tie it to its parent
}

// Build the tree entities from positions + relationships.
// The root is the institutional position; everything else hangs off
// supervises / reports_to / delegates_to / escalates_to edges.
function buildTree(positions: PosSummary[], rels: HRel[]): TreeEntity[] {
  // Position nodes: occupant becomes a person child of the position when
  // present (distinguishing people from positions visually, per spec).
  const entities: TreeEntity[] = [];
  const posByKey = new Map<string, PosSummary>();

  positions.forEach((p) => {
    posByKey.set(p.id, p);
    entities.push({
      key: `pos:${p.id}`,
      label: p.display_title,
      sub: p.position_key,
      kind: "position",
      href: `/positions/${p.id}`,
      tier: 1,
      parentKey: null,
      relationships: [],
    });
    if (p.occupant_id && p.occupant_name) {
      entities.push({
        key: `person:${p.occupant_id}`,
        label: p.occupant_name,
        sub: "occupant",
        kind: "person",
        href: `/profile/${p.occupant_id}`,
        tier: 2,
        parentKey: `pos:${p.id}`,
        relationships: ["occupant"],
      });
    }
  });

  // Root institutional position (Principal) sits at tier 0.
  const rootPos = positions.find((p) => p.position_key === "principal");
  if (rootPos) {
    const root = entities.find((e) => e.key === `pos:${rootPos.id}`);
    if (root) root.tier = 0;
  }

  // Wire relationship edges: a person/position that supervises / reports_to /
  // delegates_to / escalates_to another becomes its child (if not already
  // attached). We prefer the target's key as the child.
  const keySet = new Set(entities.map((e) => e.key));
  const findKey = (type: string, id: string): string | null =>
    (type === "position" ? `pos:${id}` : `person:${id}`) &&
    keySet.has(type === "position" ? `pos:${id}` : `person:${id}`)
      ? (type === "position" ? `pos:${id}` : `person:${id}`)
      : null;

  rels
    .filter((r) => r.status === "active")
    .forEach((r) => {
      const parentKey = findKey(r.source_type, r.source_id);
      const childKey = findKey(r.target_type, r.target_id);
      if (!parentKey || !childKey) return;
      const parent = entities.find((e) => e.key === parentKey);
      const child = entities.find((e) => e.key === childKey);
      if (!parent || !child) return;
      // The child hangs under the source (supervisor → supervised, etc.).
      child.parentKey = parentKey;
      child.tier = Math.max(parent.tier + 1, 2);
      if (!child.relationships.includes(r.relationship)) {
        child.relationships.push(r.relationship);
      }
    });

  // Anything still unattached (no incoming edge) becomes a tier-1 root.
  entities.forEach((e) => {
    if (!e.parentKey && e.kind === "position" && e.tier !== 0) e.tier = 1;
  });

  return entities;
}

const TIER_Y: Record<number, number> = { 0: 70, 1: 210, 2: 350, 3: 470 };
const SVG_W = 900;
const SVG_H = 560;

export function HierarchySpatialTree() {
  const [positions, setPositions] = useState<PosSummary[]>([]);
  const [rels, setRels] = useState<HRel[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/positions", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/hierarchy", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([p, h]) => {
      if (cancelled) return;
      setPositions(p?.data?.positions ?? []);
      setRels(h?.data?.relationships ?? []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const allTypes = useMemo(() => {
    const s = new Set(rels.map((r) => r.relationship));
    return Array.from(s).sort();
  }, [rels]);

  const entities = useMemo(() => buildTree(positions, rels), [positions, rels]);

  const visibleRels = typeFilter === "all"
    ? rels
    : rels.filter((r) => r.relationship === typeFilter);

  // Position + place nodes by tier, mirroring the spatial tree's top-down rows.
  const posMap = new Map(entities.map((e) => [e.key, e]));
  const [nodePos, setNodePos] = useState<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    const targets: Record<string, { x: number; y: number }> = {};
    [0, 1, 2, 3].forEach((tier) => {
      const row = entities.filter((n) => n.tier === tier);
      if (row.length === 0) return;
      const padX = row.length === 1 ? SVG_W / 2 : 90;
      const usable = SVG_W - padX * 2;
      row.forEach((n, i) => {
        const x = row.length === 1 ? SVG_W / 2 : padX + (i / (row.length - 1)) * usable;
        const stagger = row.length >= 6 && i % 2 === 1 ? 40 : 0;
        targets[n.key] = { x, y: (TIER_Y[tier] ?? 350) + stagger };
      });
    });
    entities.forEach((n) => {
      if (!targets[n.key]) targets[n.key] = { x: SVG_W / 2, y: 210 };
    });
    setNodePos(targets);
  }, [entities]);

  // Edges: for each visible relationship, source → target.
  const edges = visibleRels
    .map((r) => {
      const srcKey = r.source_type === "position" ? `pos:${r.source_id}` : `person:${r.source_id}`;
      const tgtKey = r.target_type === "position" ? `pos:${r.target_id}` : `person:${r.target_id}`;
      const s = posMap.get(srcKey);
      const t = posMap.get(tgtKey);
      if (!s || !t) return null;
      return { id: r.id, from: s, to: t, relationship: r.relationship };
    })
    .filter(Boolean) as Array<{ id: string; from: TreeEntity; to: TreeEntity; relationship: string }>;

  if (loading) {
    return (
      <div className="flex items-center gap-3 text-sm text-text-muted py-10">
        <Network className="h-4 w-4 animate-pulse" />
        Loading hierarchy map…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Type filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">Filter edges</span>
        <button
          type="button"
          onClick={() => setTypeFilter("all")}
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${typeFilter === "all" ? "bg-action-primary text-white" : "bg-bg-sunken text-text-muted"}`}
        >
          All
        </button>
        {allTypes.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${typeFilter === t ? "bg-action-primary text-white" : "bg-bg-sunken text-text-muted"}`}
          >
            {t.replace(/_/g, " ")}
          </button>
        ))}
      </div>

      {entities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-bg-elevated p-8 text-center text-sm text-text-muted">
          No positions or relationships configured yet. Seed them via the admin configuration center.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-bg-elevated">
          <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="min-w-[720px] w-full h-auto" role="img" aria-label="Institutional hierarchy tree">
            {/* Edges */}
            <g>
              {edges.map((e) => {
                const p1 = nodePos[e.from.key];
                const p2 = nodePos[e.to.key];
                if (!p1 || !p2) return null;
                const midY = (p1.y + p2.y) / 2;
                const d = `M ${p1.x} ${p1.y + 22} V ${midY} H ${p2.x} V ${p2.y - 22}`;
                return (
                  <g key={e.id}>
                    <path d={d} fill="none" stroke="var(--border, #e5e7eb)" strokeWidth={1.5} />
                    <text
                      x={(p1.x + p2.x) / 2}
                      y={midY - 4}
                      textAnchor="middle"
                      className="fill-[var(--text-muted)] text-[8px] font-medium uppercase"
                    >
                      {e.relationship.replace(/_/g, " ")}
                    </text>
                  </g>
                );
              })}
            </g>
            {/* Nodes */}
            <g>
              {entities.map((e) => {
                const p = nodePos[e.key];
                if (!p) return null;
                const isPos = e.kind === "position";
                return (
                  <g key={e.key}>
                    <line
                      x1={p.x} y1={p.y - 18} x2={p.x} y2={p.y + 18}
                      stroke="transparent" strokeWidth={44}
                    />
                    <foreignObject x={p.x - 90} y={p.y - 22} width={180} height={44}>
                      <Link
                        href={e.href}
                        className={`group flex h-full w-full items-center gap-2 rounded-lg border px-2.5 ${isPos ? "bg-bg-sunken border-border" : "bg-bg-base border-action-primary/40"} hover:border-action-primary`}
                      >
                        {isPos ? (
                          <FolderOpen className="h-4 w-4 shrink-0 text-action-primary" />
                        ) : (
                          <User className="h-4 w-4 shrink-0 text-text-muted" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-text-primary">{e.label}</span>
                          <span className="block truncate text-[10px] text-text-muted">{e.sub}</span>
                        </span>
                        <ArrowUpRight className="h-3 w-3 shrink-0 text-text-muted/50 group-hover:text-action-primary" />
                      </Link>
                    </foreignObject>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}

      <p className="text-[11px] text-text-muted">
        <GitBranch className="mr-1 inline h-3 w-3" />
        Tree structure mirrors the spatial people map (tier-driven rows + relationship edges).
        Positions show a folder glyph, people a user glyph. Click any node to open its preview.
      </p>
    </div>
  );
}
