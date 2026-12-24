"use client";

import * as React from "react";
import type { Metadata } from "next";
import { NOINDEX_METADATA } from "@/lib/seo";
import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const metadata: Metadata = {
  title: "System Administrator — UniversityOS",
  ...NOINDEX_METADATA,
};

export default function SystemAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="sysadmin">
      <body className="sysadmin-bg sysadmin-text-primary antialiased min-h-screen">
        <div className="flex h-screen overflow-hidden">
          <AdminSidebar overview={null} />
          <main className="flex-1 overflow-y-auto bg-sys-bg relative z-0">
            <div className="px-6 pb-8">{children}</div>
          </main>
        </div>
      </body>
    </html>
  );
}
