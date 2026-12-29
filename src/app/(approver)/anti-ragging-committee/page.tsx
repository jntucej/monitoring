"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function AntiRaggingCommitteePage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Anti-Ragging Committee"
        subtitle="Anti-ragging policy enforcement and monitoring"
      />
      <ContextSituationBar
        roleLabel="Anti-Ragging Committee Member"
        purpose="Anti-ragging policy enforcement and monitoring"
        contextLabel="Anti-Ragging Committee"
        summary="Monitor incidents and track resolution progress"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Anti-Ragging Committee Dashboard</h2>
        <p>Incident reports and resolution tracking will load once backend API is connected.</p>
      </main>
    </div>
  );
}