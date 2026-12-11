"use client";
import { ReconciliationDivergingBar } from "@/components/presence/infographics/RolePresenceSunburst";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminReconciliationPage() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Presence vs. Attendance Reconciliation"
        purpose="Anomaly center: bunking, proxy risk, short shifts, uncovered posts"
        why="Click any segment to open the filtered anomaly queue."
        statusSummary="Resolve, dismiss, or forward with full context."
      />
      <ReconciliationDivergingBar segments={[]} />
    </div>
  );
}
