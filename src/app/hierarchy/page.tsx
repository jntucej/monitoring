// src/app/hierarchy/page.tsx
// /hierarchy — interactive hierarchy explorer
//
// Filter by relationship type and scope, search people/positions, expand
// branches, and open a profile preview from every node. Vacant positions
// and acting appointments are distinguished.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { HierarchyExplorer } from "@/components/profile/HierarchyExplorer";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Hierarchy" };

export default function HierarchyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <HierarchyExplorer />
    </div>
  );
}
