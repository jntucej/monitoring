import {
  HUES,
  type AreaAdapter,
  type NodeStatus,
  type SpatialNode,
} from "@/lib/org-map-adapters";

export const SVG_W = 960;
export const SVG_H = 620;
export const MORPH_MS = 1150;
export const INTRO_MS = 1150;
export const FLASH_MS = 1600;

export type LayoutMode = "constellation" | "tree";
export type Position = { x: number; y: number };
export type PositionMap = Record<string, Position>;

export const NODE_STATUS_COLOR: Record<NodeStatus, string> = {
  online: "var(--color-action-success)",
  alert: "var(--color-action-danger)",
  delegated: "var(--color-action-warning)",
  leave: "var(--color-action-warning)",
  offline: "var(--color-border-strong)",
};

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

export const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function getClusterHue(adapter: AreaAdapter, clusterId: string) {
  const cluster = adapter.clusters.find((c) => c.id === clusterId);
  return HUES[cluster?.hue ?? "navy"] || HUES.navy;
}

export function isNodeVisible(node: SpatialNode, clusterFilter: string): boolean {
  if (clusterFilter === "all") return true;
  return node.parentId === null || node.clusterId === clusterFilter;
}

export function constellationRingRadii(clusterCount: number): { inner: number; outer: number } {
  const count = Math.max(clusterCount, 1);
  const inner = clamp(104 + count * 14, 128, 220);
  return { inner, outer: inner + 96 };
}

export function treeRowY(tier: number, maxTier: number): number {
  if (maxTier <= 0) return SVG_H / 2 - 20;
  const top = 82;
  const bottom = SVG_H - 78;
  return top + (tier / maxTier) * (bottom - top);
}

/** Compute SVG-space target positions for every node in either layout. */
export function computeSpatialTargets(
  nodes: SpatialNode[],
  layoutMode: LayoutMode,
  clusterFilter: string,
): PositionMap {
  const targets: PositionMap = {};
  if (nodes.length === 0) return targets;

  const cx = SVG_W / 2;
  const cy = SVG_H / 2 + 8;
  const rootNode =
    nodes.find((n) => n.parentId === null && n.tier === 0) ??
    nodes.find((n) => n.parentId === null) ??
    nodes.find((n) => n.tier === 0) ??
    nodes[0];

  if (layoutMode === "constellation") {
    if (rootNode) targets[rootNode.id] = { x: cx, y: cy };

    const clusterIds = Array.from(
      new Set(
        nodes
          .filter((n) => n.id !== rootNode?.id)
          .filter((n) => isNodeVisible(n, clusterFilter))
          .map((n) => n.clusterId),
      ),
    );

    const clusterCount = Math.max(clusterIds.length, 1);
    const step = (Math.PI * 2) / clusterCount;
    const { inner: innerRadius, outer: outerRadius } = constellationRingRadii(clusterCount);
    const fanLimit = clusterFilter === "all" ? step * 0.72 : Math.PI * 1.15;

    const placeRing = (list: SpatialNode[], baseScale: number, baseRadius: number) => {
      if (list.length === 0) return;
      const fan = list.length === 1 ? 0 : Math.min(fanLimit, 1.15) * baseScale;
      const start = baseScale - fan / 2;
      list.forEach((node, idx) => {
        const angle = list.length === 1 ? baseScale : start + (idx / (list.length - 1)) * fan;
        const extraTier = Math.max(0, node.tier - 2) * 34;
        const px = cx + Math.cos(angle) * (baseRadius + extraTier);
        const py = cy + Math.sin(angle) * (baseRadius + extraTier);
        targets[node.id] = {
          x: clamp(px, 46, SVG_W - 46),
          y: clamp(py, 48, SVG_H - 50),
        };
      });
    };

    clusterIds.forEach((clusterId, cIdx) => {
      const baseAngle = -Math.PI / 2 + cIdx * step;
      const clusterNodes = nodes.filter(
        (n) => n.clusterId === clusterId && n.id !== rootNode?.id && isNodeVisible(n, clusterFilter),
      );
      if (clusterNodes.length === 0) return;

      const innerNodes = clusterNodes.filter((n) => n.tier <= 1);
      const outerNodes = clusterNodes.filter((n) => n.tier > 1);
      placeRing(innerNodes, baseAngle, innerRadius);
      placeRing(outerNodes, baseAngle, outerRadius);
    });

    nodes.forEach((node) => {
      if (!targets[node.id]) targets[node.id] = { x: cx, y: cy };
    });
    return targets;
  }

  const visibleNodes = nodes.filter((n) => isNodeVisible(n, clusterFilter));
  const maxTier = Math.max(0, ...visibleNodes.map((n) => n.tier));
  const tiers = Array.from(new Set(visibleNodes.map((n) => n.tier))).sort((a, b) => a - b);

  tiers.forEach((tier) => {
    const rowNodes = visibleNodes.filter((n) => n.tier === tier);
    const count = rowNodes.length;
    if (count === 0) return;
    const padX = count === 1 ? SVG_W / 2 : clamp(44 + Math.floor(count / 2) * 16, 72, 150);
    const usableW = SVG_W - padX * 2;
    const y = treeRowY(tier, maxTier);

    rowNodes.forEach((node, idx) => {
      const x = count === 1 ? SVG_W / 2 : padX + (idx / (count - 1)) * usableW;
      const stagger = count >= 7 && idx % 2 === 1 ? -22 : 0;
      targets[node.id] = {
        x: clamp(x, 40, SVG_W - 40),
        y: clamp(y + stagger, 44, SVG_H - 46),
      };
    });
  });

  nodes.forEach((node) => {
    if (!targets[node.id]) targets[node.id] = { x: cx, y: SVG_H / 2 };
  });
  return targets;
}

/** Selected node + ancestors + direct reports, cycle-guarded on `nodes`. */
export function computeLineageSet(nodes: SpatialNode[], selectedNodeId: string): Set<string> {
  const set = new Set<string>();
  if (!selectedNodeId) return set;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (!byId.has(selectedNodeId)) return set;

  set.add(selectedNodeId);
  let current = byId.get(selectedNodeId);
  const guard = new Set<string>();
  while (current && current.parentId && !guard.has(current.id)) {
    guard.add(current.id);
    set.add(current.parentId);
    current = byId.get(current.parentId);
  }
  nodes.forEach((node) => {
    if (node.parentId === selectedNodeId) set.add(node.id);
  });
  return set;
}

/** Ancestor chain from top-level root down to the target node. */
export function getLineageList(nodes: SpatialNode[], targetId: string): SpatialNode[] {
  const chain: SpatialNode[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let current = byId.get(targetId);
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain;
}

export function nodeDisplayLabel(
  node: SpatialNode,
  privacyMasked: boolean,
): string {
  if (privacyMasked) return node.code;
  if (node.isAggregatedClass) return node.code;
  return node.name.split(" ")[0] || node.name;
}

/** True when the backend-authored privacy boundary masks this node. */
export function isVpPrivacyMasked(
  adapter: AreaAdapter,
  areaId: string,
  node: SpatialNode,
  vpPrivacyMode: boolean,
): boolean {
  if (!vpPrivacyMode) return false;
  const boundary = adapter.vpPrivacyBoundary;
  if (!boundary) return false;
  return boundary.areaId === areaId && node.tier >= boundary.minTier;
}

/** Backend-provided tone for a weekly roster slot. */
export function weekRosterTone(
  node: SpatialNode,
  index: number,
): "neutral" | "success" | "warning" {
  return node.weekRosterTones?.[index] ?? "neutral";
}
