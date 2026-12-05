"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ReactiveAssignmentTree } from "@/components/governance/ReactiveAssignmentTree";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";


export default function PrincipalAssignmentTreePage() {
  return (
    <AuthGuard allowedRoles={["hod", "vice_principal", "principal", "admin", "sysadmin"]}>
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-text-primary">
              Hierarchy &amp; Student Assignment Tree
            </h1>
            <p className="text-xs text-text-muted">
              Live institutional tree connecting governance roles, departments, hostel blocks, and assigned students
            </p>
          </div>
          <Link
            href="/principal/people"
            className="rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-action-primary hover:bg-bg-elevated"
          >
            People Register &rarr;
          </Link>
        </header>
        <ContextSituationBar
          roleLabel="Principal"
          purpose="Visualize and manage institutional reporting hierarchy, academic departments, and hostel allocations"
          why="Visualizing reporting structures ensures clear leadership hierarchy, mentor assignments, and departmental accountability."
          contextLabel="Institutional Hierarchy Tree"
          statusSummary="Interactive hierarchy connecting governance roles, academic departments, hostel wings, and students."
          primaryAction={{ label: "People Directory", href: "/principal/people" }}
          secondaryAction={{ label: "Departments Roster", href: "/principal/people/departments" }}
        />

        <ReactiveAssignmentTree />

        {/* Institutional domain map — locked to the institutional area (no
            5-tab switcher). Live data via GET /api/org-map?area=institutional.
            UUID redaction + PII rules are enforced inside the component. */}

      </div>
    <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</AuthGuard>
  );
}
