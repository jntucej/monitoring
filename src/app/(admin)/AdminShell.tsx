"use client";

import React from "react";
import { IntegrityInboxStrip } from "@/components/integrity";

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Role-scoped Needs-Wiring inbox strip (self-hides without an inbox). */}
      <IntegrityInboxStrip compact />
      {children}
    </>
  );
}
