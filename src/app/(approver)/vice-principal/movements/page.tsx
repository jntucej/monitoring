"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Vice Principal"
        contextLabel="Daily Movement & Anomaly Feed"
        purpose="Daily movement and anomaly feed"
        why="Chronological GATE_IN/GATE_OUT, passes, and unmatched punches."
        statusSummary="Drill into any event."
      />
    </div>
  );
}
