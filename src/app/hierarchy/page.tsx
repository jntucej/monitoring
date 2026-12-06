// src/app/hierarchy/page.tsx
// /hierarchy — interactive hierarchy explorer (List view + Spatial tree view)
//
// The Spatial tree view renders the live position + relationship engine in
// the spatial people map's tier-driven org-chart structure, with every node
// deep-linking to its /profile/:id or /positions/:id preview.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { HierarchyPageClient } from "@/components/profile/HierarchyPageClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Hierarchy" };

export default function HierarchyPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <HierarchyPageClient />
    </div>
  );
}
