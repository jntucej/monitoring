// src/app/faculty/layout.tsx
//
// Faculty Stage-1 Gatekeeper shell — desktop rail + mobile tab bar.
// The nav array comes from catalog facultyGatekeeper.nav (policy-as-data),
// never a hardcoded list. Semantic color discipline: slate/zinc neutral
// surfaces; success/warning/danger reserved for operational states.

import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";
import { FacultyShell } from "@/components/faculty/FacultyShell";

export const metadata: Metadata = NOINDEX_METADATA;

export default function FacultyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <FacultyShell>{children}</FacultyShell>;
}
