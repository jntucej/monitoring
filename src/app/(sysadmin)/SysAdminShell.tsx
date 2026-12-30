"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { IntegrityInboxStrip } from "@/components/integrity";

export function SysAdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      {/* SysAdmin sees the institution-wide Needs-Wiring inbox strip on every
          sysadmin surface (roles without an inbox self-hide). */}
      <IntegrityInboxStrip compact />
      {children}
    </AuthGuard>
  );
}
