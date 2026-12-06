// src/app/admin/hierarchy/page.tsx
// /admin/hierarchy — hierarchy relationship management (admin/sysadmin)
//
// Administer the multi-type relationship graph: create, revoke, and review
// reporting / supervision / delegation / escalation relationships and
// position occupant assignments. Read-only for anyone without the
// admin/sysadmin role (enforced by the API, surfaced in the UI).

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { HierarchyAdminClient } from "@/components/profile/HierarchyAdminClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Hierarchy Admin" };

export default function HierarchyAdminPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <HierarchyAdminClient />
    </div>
  );
}
