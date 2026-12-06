// src/components/profile/HierarchyPageClient.tsx
"use client";

import { useState } from "react";
import { HierarchyExplorer } from "@/components/profile/HierarchyExplorer";
import { HierarchySpatialTree } from "@/components/profile/HierarchySpatialTree";
import { Network, List } from "lucide-react";

export function HierarchyPageClient() {
  const [view, setView] = useState<"list" | "tree">("list");

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Hierarchy</h1>
          <p className="mt-1 text-xs text-text-muted">
            Reporting, supervision, delegation and escalation as independent relationship types.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              view === "list" ? "bg-action-primary text-white" : "bg-bg-sunken text-text-muted hover:text-text-primary"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setView("tree")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              view === "tree" ? "bg-action-primary text-white" : "bg-bg-sunken text-text-muted hover:text-text-primary"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Spatial tree
          </button>
        </div>
      </div>

      {view === "list" ? <HierarchyExplorer /> : <HierarchySpatialTree />}
    </>
  );
}
