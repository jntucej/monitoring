"use client";

import { IdentityShell } from "@/components/identity/IdentityShell";
import { bindIdentityEvents } from "@/stores/identityStore";
import { useEffect } from "react";

export default function IdentityLayout({ children }: { children: React.ReactNode }) {
  // Bind the event bus so any domain event updates the reactive cache.
  useEffect(() => bindIdentityEvents(), []);

  return <IdentityShell>{children}</IdentityShell>;
}
