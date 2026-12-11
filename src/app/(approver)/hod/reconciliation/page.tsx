"use client";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="HOD"
        contextLabel="Dept Reconciliation"
        purpose="Department-scoped bunking/proxy + staff presence"
        why="Own department only: student bunking/proxy and technical/lab staff presence."
        statusSummary="Scoped to your department."
      />
    </div>
  );
}
