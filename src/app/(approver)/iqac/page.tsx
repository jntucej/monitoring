"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function IqacPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="IQAC"
        subtitle="Internal Quality Assurance Committee"
      />
      <ContextSituationBar
        roleLabel="IQAC Member"
        purpose="Internal quality assurance and accreditation"
        contextLabel="IQAC"
        summary="Review quality audits and accreditation activities"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">IQAC Dashboard</h2>
        <p>Quality audit and accreditation data will load once backend API is connected.</p>
      </main>
    </div>
  );
}