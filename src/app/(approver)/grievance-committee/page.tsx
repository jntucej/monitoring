"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function GrievanceCommitteePage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Grievance Committee"
        subtitle="Student grievance redressal and resolution"
      />
      <ContextSituationBar
        roleLabel="Grievance Committee Member"
        purpose="Student grievance redressal and resolution"
        contextLabel="Grievance Committee"
        summary="Monitor grievance incidents and track resolution progress"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Grievance Committee Dashboard</h2>
        <p>Grievance reports and resolution tracking will load once backend API is connected.</p>
      </main>
    </div>
  );
}