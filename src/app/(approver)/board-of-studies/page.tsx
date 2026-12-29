"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function BoardOfStudiesPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Board of Studies"
        subtitle="Academic program governance"
      />
      <ContextSituationBar
        roleLabel="Board of Studies Member"
        purpose="Program curriculum oversight and policy review"
        contextLabel="Board of Studies Dashboard"
        summary="Review proposed programs and curriculum changes"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Board of Studies Dashboard</h2>
        <p>Proposed programs and curriculum changes will load once backend API is connected.</p>
      </main>
    </div>
  );
}