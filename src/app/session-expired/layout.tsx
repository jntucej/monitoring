import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";

export const metadata: Metadata = NOINDEX_METADATA;

export default function SessionExpiredLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
