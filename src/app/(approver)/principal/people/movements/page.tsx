"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        contextLabel="Executive Movement & Face-Time Rollup"
        purpose="Institutional movement and face-time rollup"
        why="Executive view across all five candidate groups."
        statusSummary="Quorum/StepUp-guarded policy overrides."
      />
    </div>
  );
}
