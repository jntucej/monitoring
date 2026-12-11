"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="HOD"
        contextLabel="Dept Reconciliation"
        purpose="Department-scoped bunking/proxy + staff face time"
        why="Own department only: student bunking/proxy and technical/lab staff face time."
        statusSummary="Scoped to your department."
      />
    </div>
  );
}
