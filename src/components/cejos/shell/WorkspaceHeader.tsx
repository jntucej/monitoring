"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, Settings } from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";

const BASE = "/sysadmin/cejos";

const routeTitles: Record<string, string> = {
  "/universe": "Agent Universe",
  "/missions": "Missions",
  "/agents": "Agents",
  "/workers": "Workers",
  "/tools": "Tools",
  "/memory": "Memory",
  "/quality": "Quality Lab",
  "/infrastructure": "Infrastructure",
  "/approvals": "Approvals",
  "/settings": "Settings",
};

export default function WorkspaceHeader() {
  const pathname = usePathname() ?? "";
  const relative = pathname.startsWith(BASE)
    ? pathname.slice(BASE.length) || "/"
    : pathname;

  const title =
    routeTitles[relative] ??
    (relative.startsWith("/missions/")
      ? "Mission Detail"
      : decodeURIComponent(
          relative.split("/").filter(Boolean).slice(-1)[0]?.replace(/-/g, " ")
        ) || "AUTOPILOT");

  return (
    <header className="h-12 shrink-0 border-b border-border bg-surface flex items-center justify-between gap-2 pl-12 pr-4 lg:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <span className="hidden sm:inline text-[10px] font-medium text-muted uppercase tracking-wider">
          AUTOPILOT
        </span>
        <span className="hidden sm:inline text-muted text-xs">/</span>
        <h1 className="truncate whitespace-nowrap text-sm font-semibold text-foreground">
          {title}
        </h1>
        {cejosAdapter.mode === "mock" && (
          <span className="rounded-full bg-amber/10 border border-amber/20 px-2 py-0.5 text-[9px] font-medium text-amber uppercase tracking-wider">
            Mock
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <Link
          href={`${BASE}/approvals`}
          className="flex items-center gap-1.5 rounded-md bg-surface-2 border border-border px-2.5 py-1.5 text-[11px] text-foreground/70 hover:border-border-hover hover:text-foreground transition-colors"
        >
          <CheckCircle2 className="size-3.5" />
          <span className="hidden sm:inline">Approvals</span>
        </Link>
        <Link
          href={`${BASE}/settings`}
          aria-label="CEJ OS settings"
          className="rounded-md bg-surface-2 border border-border p-1.5 text-muted hover:border-border-hover hover:text-foreground transition-colors"
        >
          <Settings className="size-3.5" />
        </Link>
      </div>
    </header>
  );
}
