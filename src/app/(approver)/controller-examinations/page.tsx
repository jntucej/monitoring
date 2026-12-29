"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function ControllerExaminationsPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Controller Examinations"
        subtitle="Exam scheduling and controller oversight"
      />
      <ContextSituationBar
        roleLabel="Controller Examinations Officer"
        purpose="Exam scheduling and controller oversight"
        contextLabel="Controller Examinations"
        summary="Monitor exam schedules and controller activities"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Controller Examinations Dashboard</h2>
        <p>Exam scheduling and controller data will load once backend API is connected.</p>
      </main>
    </div>
  );
}