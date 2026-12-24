"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { ShiftHistoryView } from "../../_shared/ShiftHistoryView";
import { ShiftHistoryCentre } from "@/components/supervisor/ShiftHistoryCentre";

export default function ShiftHistoryPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Shift", href: "/supervisor/shift/history" }, { label: "Shift history" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Audit previous shift logs, guard attendance fidelity, and historical incident resolutions"
        contextLabel="Shift Archival History"
        statusSummary="Historical ledger of completed supervisory shifts, guard attendance logs, and handover notes."
        why="Historical shift ledgers provide verifiable records for attendance auditing, disciplinary investigations, and regulatory compliance."
        primaryAction={{ label: "Active Shift", href: "/supervisor/shift/live" }}
        secondaryAction={{ label: "Shift Handover", href: "/supervisor/shift/handover" }}
      />
      <ShiftHistoryView />
      {/* Part 10 — filtered shift history + CSV report centre. */}
      <ShiftHistoryCentre />
      <DrillDownNav links={ [
  { href: "/supervisor/shift/live", label: "Live" },
  { href: "/supervisor/shift/handover", label: "Handover" },
] } />
</div>
  );
}
