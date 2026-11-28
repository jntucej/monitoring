"use client";

/**
 * /admin/staff-counter — STAFF Office Counter Studio: 4-desk Queue (command) /
 * Records & Static Wayfinding (records). Catalog-driven, zero-hardcoded,
 * live-DB. STAFF is a catalog-filtered sub-role inside the existing /admin
 * shell — zero new pages; this is the one page that hosts the counter shell.
 */
import { Suspense } from "react";
import { StaffCounterShell } from "@/components/admin/StaffCounterShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function AdminStaffCounterPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StaffCounterShell view="command" />
    </Suspense>
  );
}
