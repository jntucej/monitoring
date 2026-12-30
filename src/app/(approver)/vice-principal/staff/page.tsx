"use client";

import { Suspense } from "react";
import Link from "next/link";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { VpStaffPresence } from "@/components/vp/VpStaffPresence";

/**
 * Vice-Principal staff directory — the institutional workforce roster.
 * Every row links to /vice-principal/staff/[id] (the per-staff record
 * with full gate in/out history + infographics).
 */
function VpStaffDirectory() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Vice Principal"
        purpose="Institutional staff roster — open any staff's full record."
        why="Every row opens the staff member's complete profile + gate in/out movement history (infographic)."
        contextLabel="Staff Records"
        statusTone="info"
        statusPill="Directory"
        statusSummary="Click any name to open their full record."
        primaryAction={{ label: "Presence", href: "/vice-principal/presence" }}
        secondaryAction={{ label: "Students", href: "/vice-principal/students" }}
      />
      <VpStaffPresence />
    </div>
  );
}

export default function VpStaffPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4">
        <VpStaffDirectory />
        <div className="flex flex-wrap gap-2">
          <Link
            href="/vice-principal/students"
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
          >
            Student Records
          </Link>
        </div>
        <DrillDownNav
          links={[
            { href: "/vice-principal", label: "Today" },
            { href: "/vice-principal/presence", label: "Presence" },
            { href: "/vice-principal/staff", label: "Staff" },
            { href: "/vice-principal/students", label: "Students" },
          ]}
        />
      </div>
    </Suspense>
  );
}
