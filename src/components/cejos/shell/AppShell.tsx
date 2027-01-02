"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import NavigationRail from "@/components/cejos/shell/NavigationRail";
import WorkspaceHeader from "@/components/cejos/shell/WorkspaceHeader";

const THEME_KEY = "cejos:theme";

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const isStudio = pathname.startsWith("/sysadmin/cejos/studio");
  const [theme, setTheme] = useState<"dark" | "light">("light");
  // The studio is a white surface; the dark preference from the main CEJ
  // console must not tint it.
  const resolvedTheme = isStudio ? "light" : theme;

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(THEME_KEY);
      if (stored === "light" || stored === "dark") setTheme(stored);
    } catch {
      /* storage unavailable */
    }
    const onTheme = (event: Event) => {
      const next = (event as CustomEvent<"dark" | "light">).detail;
      if (next === "dark" || next === "light") setTheme(next);
    };
    window.addEventListener("cejos:theme", onTheme);
    return () => window.removeEventListener("cejos:theme", onTheme);
  }, []);

  if (isStudio) {
    return (
      <div className="cejos flex h-dvh bg-background" data-cejos-root data-cejos-theme={resolvedTheme}>
        <NavigationRail trigger="bottom" />
        <main className="flex-1 min-w-0 overflow-hidden">{children}</main>
      </div>
    );
  }

  return (
    <div className="cejos flex h-dvh bg-background" data-cejos-root data-cejos-theme={resolvedTheme}>
      <NavigationRail />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <WorkspaceHeader />
        <main className="flex flex-1 min-h-0 flex-col overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
