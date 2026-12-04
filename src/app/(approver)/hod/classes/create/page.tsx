"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useAuthStore } from "@/stores/authStore";
import { CreateClassForm } from "@/components/hod/CreateClassForm";

export default function HodCreateClassPage() {
  const departmentId = useAuthStore((s) => s.user?.departmentId);
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Create a new class for your department: name it, set year/section/room, and add roll numbers."
          why="Naming and grouping classes by roll numbers lets the HOD label students and track attendance per class."
          contextLabel="Create Class"
          statusTone="info"
          statusSummary="Add a new class section to your department."
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        {departmentId ? (
          <CreateClassForm departmentId={departmentId} />
        ) : (
          <div className="rounded-xl border border bg-surface p-6 text-sm text-text-muted">
            No department linked to this HOD account. Contact admin.
          </div>
        )}
      </div>
    </Suspense>
  );
}
