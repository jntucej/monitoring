"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function CurricularAdvisoryPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Curricular Advisory"
        subtitle="Program curriculum advisory input"
      />
      <ContextSituationBar
        roleLabel="Curricular Advisor"
        purpose="Program curriculum advisory"
        contextLabel="Curricular Advisory Dashboard"
        summary="Review and approve program proposals"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Curricular Advisory Dashboard</h2>
        <p>Program proposals and advisory input will load once backend API is connected.</p>
      </main>
    </div>
  );
}