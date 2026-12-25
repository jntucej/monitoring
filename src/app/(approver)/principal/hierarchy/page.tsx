"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ReactFlow, Background, Controls, MiniMap, type Node, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useApiResource } from "@/hooks/useApiResource";
import { useIsMobile } from "@/hooks/useBreakpoint";
import { PageLoading } from "@/components/shared/LoadingStates";

interface OrgNode { id: string; name: string; role: string; department_label?: string | null; parentId?: string | null; tier?: number }

export default function PrincipalHierarchyPage() {
  const router = useRouter();
  const { isMobile } = useIsMobile();
  const { data, loading } = useApiResource<{ adapter: { nodes: OrgNode[] } }>("/api/org-map?area=institutional", { ttlMs: 60000 });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  if (loading) return <PageLoading />;
  const nodes = (data?.adapter?.nodes ?? []) as OrgNode[];
  const byParent = useMemo(() => {
    const m = new Map<string | null, OrgNode[]>();
    for (const n of nodes) {
      const key = n.parentId ?? null;
      const arr = m.get(key) ?? [];
      arr.push(n);
      m.set(key, arr);
    }
    return m;
  }, [nodes]);

  const renderTree = (parentId: string | null, depth = 0): React.ReactNode => (
    <ul className={depth === 0 ? "space-y-1" : "ml-4 space-y-1 border-l pl-3"}>
      {(byParent.get(parentId) ?? []).map((n) => (
        <li key={n.id}>
          <button onClick={() => router.push(`/principal/hierarchy/${n.id}`)} className="text-sm hover:underline" title={`${n.name} · ${n.role}`}>
            {n.name} <span className="text-muted-foreground">({n.role})</span>
          </button>
          {(byParent.get(n.id) ?? []).length > 0 && (
            <button className="ml-2 text-xs text-muted-foreground" onClick={() => setExpanded((e) => ({ ...e, [n.id]: !e[n.id] }))}>
              {expanded[n.id] ? "collapse" : "expand"}
            </button>
          )}
          {expanded[n.id] && renderTree(n.id, depth + 1)}
        </li>
      ))}
    </ul>
  );

  if (isMobile) {
    return <div className="p-4">{renderTree(null)}</div>;
  }

  const rfNodes: Node[] = nodes.map((n) => ({
    id: n.id,
    position: { x: (n.tier ?? 0) * 220, y: 0 },
    data: { label: `${n.name} (${n.role})` },
  }));
  const rfEdges: Edge[] = nodes.filter((n) => n.parentId).map((n) => ({ id: `${n.parentId}-${n.id}`, source: n.parentId!, target: n.id }));
  return (
    <div style={{ height: 600, width: "100%" }}>
      <ReactFlow nodes={rfNodes} edges={rfEdges} onNodeClick={(_, node) => router.push(`/principal/hierarchy/${node.id}`)} fitView>
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
}
