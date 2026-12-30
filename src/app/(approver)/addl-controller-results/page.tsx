"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AddlControllerResultsPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Additional Controller (Results)"
        subtitle="Results and examination oversight"
      />
      <ContextSituationBar
        roleLabel="Additional Controller (Results)"
        purpose="Results and examination oversight"
        contextLabel="Results Controller"
        summary="Monitor results, examinations, and outcome tracking"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Results Controller Dashboard</h2>
        <p>Results and examination views will load once backend API is connected.</p>
      </main>
    </div>
  );
}
