"use client";
import { RolePresenceSunburst, GateVelocityHeatmap } from "@/components/presence/infographics/RolePresenceSunburst";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminMovementsPage() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Movement & Presence Ledger"
        purpose="Unified 5-role movement and in-college presence ledger"
        why="Every GATE_IN/GATE_OUT punch, pass, and unmatched anomaly across all candidate groups."
        statusSummary="Click any ring or heatmap cell to drill into a person or gate-hour."
      />
      <RolePresenceSunburst rings={[]} />
      <GateVelocityHeatmap data={[]} />
    </div>
  );
}
