"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { HodFlexibleClass } from "@/components/hod/HodFlexibleClass";

export default function FlexibleClassPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Approve or reject flexible class requests (reschedule/substitute)."
          why="Extra classes auto-approve; reschedule and substitute need HOD sign-off."
          contextLabel="Flexible Class Requests"
          statusTone="info"
          statusSummary="Look up a request by ID to approve or reject."
          primaryAction={{ label: "Today Overview", href: "/hod/home" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        <HodFlexibleClass />
      </div>
    </Suspense>
  );
}
