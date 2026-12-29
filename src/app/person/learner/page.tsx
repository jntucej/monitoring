"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function LearnerPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Learner"
        subtitle="Student learning dashboard"
      />
      <ContextSituationBar
        roleLabel="Learner"
        purpose="Student learning activities"
        contextLabel="Learner Dashboard"
        summary="View enrolled courses and learning progress"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Learner Dashboard</h2>
        <p>Enrolled courses and learning progress will load once backend API is connected.</p>
      </main>
    </div>
  );
}