"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function AddlControllerAcademicPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Additional Controller (Academic)"
        subtitle="Academic administration oversight"
      />
      <ContextSituationBar
        roleLabel="Additional Controller (Academic)"
        purpose="Academic administration oversight"
        contextLabel="Academic Controller"
        summary="Monitor academic affairs and coordinate with departments"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Academic Controller Dashboard</h2>
        <p>Academic administration views will load once backend API is connected.</p>
      </main>
    </div>
  );
}
