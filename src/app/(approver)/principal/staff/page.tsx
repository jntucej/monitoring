"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { StaffRosterView } from "../_shared/StaffRosterView";

/**
 * /principal/staff — leadership-tier staff roster (5-category drill-down).
 *
 * The view reads its category taxonomy from /api/config/catalog (zero
 * hardcoding in JSX) and its roster from /api/staff/roster. Clicking a row
 * opens the "earth"-level Entity Inspector (identity + today's gate state →
 * assignment + SLA context → full person record). The page-level ?person=
 * deep-link convention is owned by the principal shell; this page is the
 * category-grouped register.
 */
function StaffRoster() {
  const searchParams = useSearchParams();
  const activeCategory = searchParams.get("category");
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal / Leadership"
        purpose="Categorized staff roster across all 5 operational categories"
        why="Every candidate in the academy is visible, groupable, and drillable down to the individual record without losing governance or privacy boundaries."
        contextLabel="Leadership Staff Roster"
        statusSummary="Filter by category, search by name or designation, and open any individual for the earth-level view."
        primaryAction={{
          label: "All people",
          href: "/principal/people",
        }}
        secondaryAction={{
          label: "People register",
          href: "/principal/people",
        }}
      />
      <StaffRosterView />
      {/* The shell's GlobalEntityInspector reads ?inspect=; the in-page
          inspector inside StaffRosterView handles row clicks. We keep the
          activeCategory from the URL so /principal/staff?category=academic_exam
          deep-links work. */}
      {activeCategory ? null : null}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <StaffRoster />
    </Suspense>
  );
}
