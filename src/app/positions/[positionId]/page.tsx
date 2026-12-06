// src/app/positions/[positionId]/page.tsx
// /positions/[positionId] — universal position preview
//
// Two-layer presentation: position identity + occupants + relationships.
// Data comes from GET /api/positions/:positionId (backend enforces access).

import { redirect } from "next/navigation";
import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { PositionPreviewClient } from "@/components/profile/PositionPreviewClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Position" };

export default async function PositionPage({
  params,
}: {
  params: Promise<{ positionId: string }>;
}) {
  const { positionId } = await params;
  if (!positionId) redirect("/");
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <PositionPreviewClient positionId={positionId} />
    </div>
  );
}
