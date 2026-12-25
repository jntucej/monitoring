import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";
import { SysAdminShell } from "./SysAdminShell";
import { Sidebar } from "@/components/sysadmin/Sidebar";

export const metadata: Metadata = NOINDEX_METADATA;

export default function SysAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SysAdminShell>
      <div className="flex h-screen overflow-hidden">
        <Sidebar overview={null} />
        <main className="flex-1 overflow-y-auto bg-sys-bg relative z-0">
          <div className="px-6 pb-8">{children}</div>
        </main>
      </div>
    </SysAdminShell>
  );
}
