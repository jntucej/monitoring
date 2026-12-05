"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { FacultyDashboardShell } from "@/components/faculty/FacultyDashboardShell";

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
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-secondary">
          Loading faculty workbench…
        </div>
      }
    >
      <DrillDownNav links={ [
  { href: "/faculty/academics", label: "Academics" },
  { href: "/faculty/attendance", label: "Attendance" },
  { href: "/faculty/marks", label: "Marks" },
  { href: "/faculty/assignments", label: "Assignments" },
  { href: "/faculty/materials", label: "Materials" },
] } />
      <FacultyDashboardShell />
    </Suspense>
  );
}
