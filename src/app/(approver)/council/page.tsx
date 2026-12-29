"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function CouncilPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Academic Council"
        subtitle="Academic council meeting and decisions"
      />
      <ContextSituationBar
        roleLabel="Academic Council Member"
        purpose="Council meeting oversight and resolution tracking"
        contextLabel="Academic Council"
        summary="Review council resolutions and academic decisions"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Academic Council Dashboard</h2>
        <p>Council resolutions and meeting agenda items will load once backend API is connected.</p>
      </main>
    </div>
  );
}