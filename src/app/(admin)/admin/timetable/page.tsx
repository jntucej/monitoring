"use client";

import { Suspense } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageLoading } from "@/components/shared/LoadingStates";
import { TimetableStudio } from "@/components/timetable/TimetableStudio";

/**
 * Admin/console entry to the Zero-Hardcoded Timetable & Workload Studio.
 * The admin layout gates this segment to admin/sysadmin via AuthGuard; the
 * shared studio resolves the caller's authority through the governance tiers.
 */
export default function AdminTimetablePage() {
  return (
    <div className="space-y-4 min-w-0">
      <Suspense fallback={<PageLoading />}>
        <TimetableStudio
          roleLabel="Campus Admin"
          purpose="Inspect and steward the institution's timetable templates, subject allocations, weekly grid, kernel linter and publish pipeline — fully DB-driven."
        />
      </Suspense>
      <DrillDownNav
        links={[
          { href: "/admin/academic", label: "Academic Hub" },
          { href: "/admin/classes", label: "Classes" },
          { href: "/admin/faculty", label: "Faculty" },
          { href: "/admin/dashboard", label: "Dashboard" },
        ]}
      />
    </div>
  );
}
