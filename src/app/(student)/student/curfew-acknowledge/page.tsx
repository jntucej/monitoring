"use client";

/**
 * /student/curfew-acknowledge — acknowledge curfew status and request extension.
 * Consumes POST /api/student/curfew-acknowledge.
 */
import { CurfewAcknowledgeCard } from "@/components/student/CurfewAcknowledgeCard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function CurfewAcknowledgePage() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Curfew</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Acknowledge curfew status and request an extension when available"
        contextLabel="Curfew Status"
        statusSummary="Shows curfew window, acknowledgement state, and whether an extension is available."
        why="Acknowledging curfew confirms you are aware of the nightly return deadline."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <CurfewAcknowledgeCard />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
