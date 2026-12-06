// src/app/admin/profile-config/page.tsx
// /admin/profile-config — admin configuration center for profiles & hierarchy
//
// Read-only view of the current role registry, position registry and
// configuration state. Full write/publish/rollback workflow (U7) requires
// the admin configuration API; this page surfaces the current state so
// administrators can verify what is configured before publishing changes.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { ProfileConfigClient } from "@/components/profile/ProfileConfigClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Profile Configuration" };

export default function ProfileConfigPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <ProfileConfigClient />
    </div>
  );
}
