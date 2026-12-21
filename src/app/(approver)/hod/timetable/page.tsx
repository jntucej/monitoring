"use client";
import { Suspense } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageLoading } from "@/components/shared/LoadingStates";
import { TimetableStudio } from "@/components/timetable/TimetableStudio";

export default function HodTimetablePage() {
  return (
    <div className="space-y-4 min-w-0">
      <Suspense fallback={<PageLoading />}>
        <TimetableStudio
          roleLabel="Head of Department"
          purpose="Own the department class & workload timetable: allocate subjects, slot them day-by-day, run the linter, and publish — scoped to your department."
        />
      </Suspense>
      <DrillDownNav
        links={[
          { href: "/hod/home", label: "Home" },
          { href: "/hod/schedule", label: "Schedule" },
          { href: "/hod/classes", label: "Classes" },
          { href: "/hod/faculty/directory", label: "Faculty" },
        ]}
      />
    </div>
  );
}
