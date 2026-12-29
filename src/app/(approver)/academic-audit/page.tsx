"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function AcademicAuditPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Academic Audit"
        subtitle="Quality assurance and compliance audit"
      />
      <ContextSituationBar
        roleLabel="Academic Audit Officer"
        purpose="Quality assurance and compliance audit"
        contextLabel="Academic Audit"
        summary="Monitor compliance audits and quality metrics"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Academic Audit Dashboard</h2>
        <p>Compliance audit data and quality metrics will load once backend API is connected.</p>
      </main>
    </div>
  );
}