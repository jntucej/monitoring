"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Users } from "lucide-react";

export default function ChiefWardenPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <PageHeader
        title="Chief Warden"
        subtitle="Hostel discipline and gate pass oversight"
      />
      <ContextSituationBar
        roleLabel="Chief Warden"
        purpose="Hostel discipline, gate pass oversight, curfew monitoring"
        contextLabel="Chief Warden"
        summary="Monitor gate passes, curfew violations, and hostel activity"
      />
      <main className="p-4">
        <h2 className="text-xl font-semibold mb-4">Chief Warden Dashboard</h2>
        <p>Gate pass queue, curfew watches, and biometric feed will load once backend API is connected.</p>
      </main>
    </div>
  );
}