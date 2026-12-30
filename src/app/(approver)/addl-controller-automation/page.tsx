"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AddlControllerAutomationPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Additional Controller (Automation)"
        subtitle="Systems and automation oversight"
      />
      <ContextSituationBar
        roleLabel="Additional Controller (Automation)"
        purpose="Systems and automation oversight"
        contextLabel="Automation Controller"
        summary="Monitor automation, integrations, and system health"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Automation Controller Dashboard</h2>
        <p>Automation and systems views will load once backend API is connected.</p>
      </main>
    </div>
  );
}
