// (sysadmin) workspace 404 — Interactive Aquarium ("This page sank")
import { NOINDEX_METADATA } from "@/lib/seo";
import type { Metadata } from "next";
import Aquarium404 from "@/components/shared/Aquarium404";

export const metadata: Metadata = { ...NOINDEX_METADATA, title: "Page Not Found · Gate Monitor" };

export default function SysadminNotFound() {
  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#070B14]">
      <Aquarium404 homeHref="/sysadmin" />
    </div>
  );
}
