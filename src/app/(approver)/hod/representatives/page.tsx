"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import Link from "next/link";
import ClassRepresentativesGrid from "@/components/hod/ClassRepresentativesGrid";

export default function HodRepresentativesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Manage Class Representatives (CR) and In-Charge Representatives (ICR) for each class."
          why="HODs appoint one CR and one ICR per gender (Boys/Girls) per class for balanced representation. Click Configure on any class to assign."
          contextLabel="Class Representatives"
          statusTone="info"
          statusSummary="4 rep slots per class: CR/ICR × Boys/Girls"
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[
            { label: "Create Class", href: "/hod/classes/create" },
            { label: "Schedule", href: "/hod/schedule" },
          ]}
        />
        <ClassRepresentativesGrid />
      </div>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
