"use client";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { TimetableStudio } from "@/components/timetable/TimetableStudio";

/**
 * Faculty read-only view of the class timetable + workload. Faculty are a
 * VIEW role: they can see the grid + lint scoped to their assignment but
 * cannot allocate/publish (that's the HOD's job).
 */
export default function FacultyTimetablePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <TimetableStudio
        roleLabel="Faculty"
        purpose="Your assigned periods across the week, room by room. Read-only — slot and publication changes are made by your HOD."
      />
    </Suspense>
  );
}
