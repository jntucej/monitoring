"use client";

import React from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { SpatialPeopleMapWorkspace } from "@/components/dashboard/SpatialPeopleMap";
import type { AreaId } from "@/lib/org-map-adapters";
import type { Role } from "@/lib/types";

export interface ScopedHierarchyPageProps {
  allowedRoles: Role[];
  roleLabel: string;
  homeHref: string;
  area: AreaId;
  enforceVpPrivacy?: boolean;
  purpose?: string;
}

export function ScopedHierarchyPage({
  allowedRoles,
  roleLabel,
  homeHref,
  area,
  enforceVpPrivacy = false,
  purpose,
}: ScopedHierarchyPageProps) {
  return (
    <AuthGuard allowedRoles={allowedRoles}>
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel={roleLabel}
          purpose={
            purpose ??
            `Inspect the live ${area} hierarchy, active personnel, and downstream units under your ${roleLabel} scope.`
          }
          contextLabel={`${roleLabel} · Scoped Hierarchy`}
          statusTone="info"
          statusSummary="Showing only units and roles within your authorized hierarchy."
          primaryAction={{ label: "Back to Console", href: homeHref }}
        />
        {/* P22: responsive vertical layout on mobile, full spatial map on desktop */}
        <div className="hidden md:block">
          <SpatialPeopleMapWorkspace
            defaultArea={area}
            lockedArea
            enforceVpPrivacy={enforceVpPrivacy}
            compact
          />
        </div>
        {/* Mobile fallback: compact vertical tree */}
        <div className="md:hidden">
          <MobileHierarchyTree area={area} roleLabel={roleLabel} />
        </div>
      </div>
    </AuthGuard>
  );
}

// ── Mobile vertical tree (P22) ────────────────────────────────────────────────
import { useApiResource } from "@/hooks/useApiResource";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ChevronDown, ChevronRight, Building2, Users } from "lucide-react";
import { useState } from "react";

interface OrgNode {
  id: string;
  label: string;
  type: string;
  children?: OrgNode[];
  meta?: Record<string, unknown>;
}

function MobileHierarchyTree({ area, roleLabel }: { area: string; roleLabel: string }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ __root: true });
  const { data, loading } = useApiResource<{ nodes: OrgNode[]; clusters?: Array<{ id: string; label: string }> }>(
    `/api/org-map?area=${encodeURIComponent(area)}`,
    { ttlMs: 60_000 }
  );

  if (loading) return <PageLoading />;

  const nodes: OrgNode[] = (data as { nodes?: OrgNode[] })?.nodes ?? [];
  const clusters = ((data as { clusters?: Array<{ id: string; label: string }> })?.clusters ?? []) as Array<{ id: string; label: string }>;

  // Build a simple parent-child tree from flat nodes with parentId
  const nodeMap = new Map<string, OrgNode & { children: OrgNode[] }>();
  for (const n of nodes) {
    nodeMap.set(n.id, { ...n, children: [] });
  }
  const roots: (OrgNode & { children: OrgNode[] })[] = [];
  for (const n of nodes) {
    const nn = nodeMap.get(n.id)!;
    const parent = (n as { parentId?: string }).parentId;
    if (parent && nodeMap.has(parent)) {
      nodeMap.get(parent)!.children.push(nn);
    } else {
      roots.push(nn);
    }
  }

  const renderNode = (node: OrgNode & { children: OrgNode[] }, depth: number): React.ReactNode => {
    const isExpanded = expanded[node.id] ?? depth === 0;
    const hasChildren = node.children.length > 0;
    const Icon = node.type === "department" || node.type === "block" ? Building2 : Users;
    return (
      <div key={node.id} className={depth > 0 ? "ml-4 border-l border-border pl-3" : ""}>
        <button
          type="button"
          onClick={() => setExpanded((p) => ({ ...p, [node.id]: !isExpanded }))}
          className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-bg-elevated transition-colors"
        >
          {hasChildren ? (
            isExpanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-text-muted" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-text-muted" />
            )
          ) : (
            <span className="size-3.5" />
          )}
          <Icon className="size-4 shrink-0 text-action-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-text-primary">{node.label}</p>
            <p className="text-[10px] text-text-muted capitalize">{node.type}</p>
          </div>
          {hasChildren && (
            <span className="rounded-full bg-bg-elevated px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-text-muted">
              {node.children.length}
            </span>
          )}
        </button>
        {isExpanded && hasChildren && (
          <div className="space-y-0.5 py-0.5">
            {node.children.map((child) => renderNode(child as OrgNode & { children: OrgNode[] }, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {clusters.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {clusters.map((c) => (
            <span key={c.id} className="rounded-full bg-bg-elevated px-2.5 py-1 text-[11px] font-medium text-text-secondary">
              {c.label}
            </span>
          ))}
        </div>
      )}
      {roots.length === 0 ? (
        <p className="py-6 text-center text-xs text-text-muted">
          No hierarchy data available for this scope.
        </p>
      ) : (
        <div className="space-y-1">
          {roots.map((r) => renderNode(r, 0))}
        </div>
      )}
      <p className="mt-3 text-[10px] text-text-muted">
        Use the desktop view for the full spatial map. This is a compact vertical tree for mobile.
      </p>
    </div>
  );
}
