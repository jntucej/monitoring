// src/app/directory/page.tsx
// /directory — searchable official contact directory
//
// Official institutional contact details only. Personal contact data is
// never shown. Access is role-scoped via the backend API.

import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import { DirectoryClient } from "@/components/profile/DirectoryClient";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Directory" };

export default function DirectoryPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <DirectoryClient />
    </div>
  );
}
