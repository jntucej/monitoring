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
import { StudentHostelMess } from "@/components/student/StudentHostelMess";

export default function StudentHostelMessPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentHostelMess />
    </Suspense>
  );
}
