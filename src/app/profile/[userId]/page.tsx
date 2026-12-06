// src/app/profile/[userId]/page.tsx
// /profile/[userId] — universal person profile preview
//
// Two-layer presentation per Part 3 of the spec:
//   Layer A — Professional identity
//   Layer B — Institutional authority overview
//
// Data comes from GET /api/profiles/:userId (backend enforces access).
// Personal contact fields are NOT shown — only official institutional data.

import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";
import { ProfilePreviewClient } from "@/components/profile/ProfilePreviewClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Profile" };

export default async function ProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  if (!userId) redirect("/profile");
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <ProfilePreviewClient userId={userId} />
    </div>
  );
}
