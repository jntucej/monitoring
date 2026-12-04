"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { HodPulse } from "@/components/hod/HodPulse";

export default function PulsePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Monitor your department's attendance pulse vs the college average."
          why="A quick pulse check helps HODs spot attendance dips early."
          contextLabel="Department Pulse"
          statusTone="info"
          statusSummary="Daily attendance rate across the department."
          primaryAction={{ label: "Today Overview", href: "/hod/home" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        <HodPulse />
      </div>
    </Suspense>
  );
}
