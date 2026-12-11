"use client";
import { RoleFaceTimeSunburst, GateVelocityHeatmap } from "@/components/presence/infographics/RoleFaceTimeSunburst";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminMovementsPage() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Movement & Face-Time Ledger"
        purpose="Unified 5-role movement and in-college face-time ledger"
        why="Every GATE_IN/GATE_OUT punch, pass, and unmatched anomaly across all candidate groups."
        statusSummary="Click any ring or heatmap cell to drill into a person or gate-hour."
      />
      <RoleFaceTimeSunburst rings={[]} />
      <GateVelocityHeatmap data={[]} />
    </div>
  );
}
