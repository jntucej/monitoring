"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Boxes,
  LayoutDashboard,
  PenTool,
  Network,
  BrainCircuit,
  Zap,
  Activity,
  HeartPulse,
  Search,
} from "lucide-react";
import { StudioCommandPalette } from "@/components/cejos/studio/StudioCommandPalette";

const BASE = "/sysadmin/cejos/studio";

const tabs = [
  { href: BASE, label: "Overview", icon: LayoutDashboard, exact: true },
  { href: `${BASE}/brainstorm`, label: "Brainstorm", icon: PenTool },
  { href: `${BASE}/architecture`, label: "Architecture", icon: Network },
  { href: `${BASE}/knowledge-graph`, label: "Knowledge Graph", icon: BrainCircuit },
  { href: `${BASE}/control-studio`, label: "Control Studio", icon: Zap },
  { href: `${BASE}/reliability`, label: "Reliability", icon: HeartPulse },
  { href: `${BASE}/activity`, label: "Activity", icon: Activity },
];

export default function StudioNav() {
  const pathname = usePathname() ?? "";

  return (
    <header className="studio-glass z-30 flex h-14 shrink-0 items-center gap-2 border-b border-[#E2E8F0] px-3 sm:gap-4 sm:px-5">
      <Link
        href={BASE}
        className="group flex shrink-0 items-center gap-2.5"
        aria-label="CEJ Studio overview"
      >
        <span className="grid size-8 place-items-center rounded-[10px] bg-gradient-to-br from-indigo-500 via-sky-500 to-teal-400 text-white shadow-[0_8px_18px_-8px_rgba(79,70,229,0.7)] transition-transform duration-200 group-hover:scale-[1.04]">
          <Boxes className="size-4" />
        </span>
        <span className="hidden flex-col leading-none sm:flex">
          <span className="text-[13px] font-semibold tracking-tight text-slate-900">
            CEJ Studio
          </span>
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">
            Autonomous Campus OS
          </span>
        </span>
      </Link>

      <span className="hidden h-7 w-px bg-slate-200 md:block" />

      <nav
        aria-label="Studio sections"
        className="studio-scroll flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon
                className={`size-3.5 ${active ? "text-teal-300" : "text-slate-400"}`}
              />
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <div className="hidden shrink-0 items-center gap-2 md:flex">
        <button
          type="button"
          data-testid="studio-command-trigger"
          onClick={() => window.dispatchEvent(new Event("studio-cmd-open"))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:border-slate-300 hover:text-slate-900"
          aria-label="Open command palette"
        >
          <Search className="size-3.5" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[9px] text-slate-400">⌘K</kbd>
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-wider text-emerald-700">
          <span className="animate-pulse-dot size-1.5 rounded-full bg-emerald-500" />
          Live data
        </span>
      </div>

      <StudioCommandPalette />
    </header>
  );
}
