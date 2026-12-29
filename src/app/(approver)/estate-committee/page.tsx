"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function EstateCommitteePage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Estate Committee"
        subtitle="Buildings, utilities and procurement"
      />
      <ContextSituationBar
        roleLabel="Estate Committee Member"
        purpose="Campus infrastructure and procurement oversight"
        contextLabel="Estate Committee"
        summary="Monitor building operations and procurement activities"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Estate Committee Dashboard</h2>
        <p>Building operations and procurement data will load once backend API is connected.</p>
      </main>
    </div>
  );
}