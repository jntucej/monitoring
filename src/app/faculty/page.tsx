"use client";

import { Suspense } from "react";
import { FacultyDashboardShell } from "@/components/faculty/FacultyDashboardShell";
import { FacultyInlineLoading } from "@/components/faculty/shared/FacultyUI";

/**
 * /faculty — Faculty Ops Workbench entry.
 *
 * Renders the catalog-driven FacultyDashboardShell. All data flows from
 * /api/config/catalog + /api/faculty/state — zero hardcoded values.
 */
export default function FacultyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center">
          <FacultyInlineLoading label="Loading faculty workbench…" />
        </div>
      }
    >
      <FacultyDashboardShell />
    </Suspense>
  );
}
