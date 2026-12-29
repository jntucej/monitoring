import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";
import { SysAdminShell } from "./SysAdminShell";

export const metadata: Metadata = NOINDEX_METADATA;

export default function SysAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // NOTE: no sidebar/h-screen shell here. The console chrome (Sidebar + main
  // scroll region + mobile drawer) is owned by (sysadmin)/sysadmin/layout.tsx
  // so sub-pages render inside that shell instead of nesting a second,
  // duplicated sidebar. Pages own their own vertical spacing.
  return <SysAdminShell>{children}</SysAdminShell>;
}
