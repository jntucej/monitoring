"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { VpStaffDetailInner } from "./VpStaffDetailInner";

/**
 * Vice-Principal per-staff record. Mirrors /principal/staff/[id] with the
 * same shared MovementHistoryPanel — full gate in/out history with date
 * picker, infographics, and the VP's own back-link.
 */
export default function VicePrincipalStaffDetailPage() {
  const { id } = useParams<{ id: string }>();
  const staffId = decodeURIComponent(id ?? "");
  return (
    <Suspense fallback={<PageLoading />}>
      <VpStaffDetailInner staffId={staffId} />
      <div className="flex flex-wrap gap-2 pt-2">
        <Link
          href="/vice-principal/staff"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          ← Back to Staff Register
        </Link>
        <Link
          href="/vice-principal/presence"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          Live Presence
        </Link>
        <Link
          href="/vice-principal/students"
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          Student Records
        </Link>
      </div>
    </Suspense>
  );
}
