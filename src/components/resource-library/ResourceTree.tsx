"use client";
import { useState } from "react";
import { ChevronRight, ChevronDown, BookOpen, Folder, FolderOpen, FileText } from "lucide-react";

export interface TreeNode {
  id: string;
  type: "space" | "unit" | "topic";
  label: string;
  count?: number;
  children?: TreeNode[];
  spaceId?: string;
  unitId?: string | null;
  topicId?: string | null;
}

interface Props {
  nodes: TreeNode[];
  selectedId: string | null;
  onSelect: (node: TreeNode) => void;
  className?: string;
}

function NodeRow({ node, selectedId, onSelect, depth }: { node: TreeNode; selectedId: string | null; onSelect: (n: TreeNode) => void; depth: number }) {
  const [open, setOpen] = useState(true);
  const hasChildren = (node.children?.length ?? 0) > 0;
  const isSelected = selectedId === node.id;

  const Icon =
    node.type === "space" ? BookOpen :
    node.type === "unit" ? (open ? FolderOpen : Folder) :
    FileText;

  return (
    <div role="treeitem" aria-expanded={hasChildren ? open : undefined} aria-selected={isSelected}>
      <button
        type="button"
        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-bg-elevated focus:outline-none focus:ring-2 focus:ring-focus-ring ${
          isSelected ? "bg-action-primary/10 text-action-primary font-medium" : "text-text-primary"
        }`}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
        onClick={() => { onSelect(node); if (hasChildren) setOpen((o) => !o); }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(node); }
          if (e.key === "ArrowRight" && hasChildren) setOpen(true);
          if (e.key === "ArrowLeft" && hasChildren) setOpen(false);
        }}
      >
        {hasChildren ? (
          open ? <ChevronDown className="size-3.5 shrink-0 text-text-muted" aria-hidden="true" /> : <ChevronRight className="size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        ) : (
          <span className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate text-left">{node.label}</span>
        {typeof node.count === "number" && (
          <span className="text-xs tabular-nums text-text-muted">{node.count}</span>
        )}
      </button>
      {hasChildren && open && (
        <div role="group">
          {node.children!.map((c) => (
            <NodeRow key={c.id} node={c} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ResourceTree({ nodes, selectedId, onSelect, className }: Props) {
  return (
    <nav aria-label="Resource navigation" className={className ?? ""} role="tree">
      {nodes.length === 0 ? (
        <p className="px-2 py-3 text-xs text-text-muted">No subjects available.</p>
      ) : (
        nodes.map((n) => (
          <NodeRow key={n.id} node={n} selectedId={selectedId} onSelect={onSelect} depth={0} />
        ))
      )}
    </nav>
  );
}
