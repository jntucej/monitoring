"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function SenatePage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Senate Committee"
        subtitle="Student governance and policy oversight"
      />
      <ContextSituationBar
        roleLabel="Senate Member"
        purpose="Student governance and policy oversight"
        contextLabel="Senate Committee"
        summary="Review and approve student policy proposals"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Senate Committee Dashboard</h2>
        <p>Policy proposals and governance activities will load once backend API is connected.</p>
      </main>
    </div>
  );
}