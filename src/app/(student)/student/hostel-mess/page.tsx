"use client";

/**
 * /student/hostel-mess — the reference's Hostel & Mess module: offline-cached
 * outing pass QR + live curfew watch + 5-step authorization chain +
 * non-blocking gate reconciliation notice (left), monthly mess ledger +
 * catalog-gated Mess Rebate CTA (right).
 *
 * Everything institutional (mess rate, rebate floor, approval flow) comes
 * from /api/config/catalog (facilitiesConfig + passTypes) — zero hardcoded
 * rates, day-counts, or curfew times in this screen.
 */
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { StudentHostelMess } from "@/components/student/StudentHostelMess";

export default function StudentHostelMessPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4">
        <StudentHostelMess />
        <DrillDownNav
          links={[
            { href: "/student/passes", label: "Gate passes", desc: "Active pass and QR" },
            { href: "/student/mess", label: "Mess overview", desc: "Menu, tokens and reviews" },
            { href: "/student/mess-bill", label: "Mess bill", desc: "Monthly charges" },
            { href: "/student/permissions/new", label: "New request", desc: "Outing or leave" },
          ]}
        />
      </div>
    </Suspense>
  );
}
