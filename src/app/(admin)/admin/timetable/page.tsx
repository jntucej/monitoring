"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { TimetableStudio } from "@/components/timetable/TimetableStudio";

/**
 * Admin timetable manager — the same role-aware TimetableStudio used by HOD,
 * faculty and students, wired to the live template / entries / allocate / lint
 * / publish APIs. Admin / sysadmin get the full manage surface: create the
 * DRAFT template, allocate subjects, schedule periods on the weekly grid, edit
 * or delete a slot (server clash-checked), lint and publish atomically.
 */
export default function AdminTimetablePage() {
  return (
    <div className="space-y-4 min-w-0">
      <Suspense fallback={<PageLoading />}>
        <TimetableStudio
          roleLabel="Admin"
          purpose="Own the campus timetable: create templates, allocate subjects to sections and faculty, slot periods on the weekly grid, resolve clashes and publish."
        />
      </Suspense>
    </div>
  );
}
