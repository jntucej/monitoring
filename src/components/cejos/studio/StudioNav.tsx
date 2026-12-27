"use client";

import { useState } from "react";
import {
  LayoutGrid,
  PenTool,
  Network,
  Brain,
  Zap,
  ChevronRight,
  ArrowLeft,
  Menu,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";

const BASE = "/sysadmin/cejos/studio";

const workspaces = [
  { href: "/overview", label: "Overview", icon: LayoutGrid },
  { href: "/brainstorm", label: "Brainstorm Canvas", icon: PenTool },
  { href: "/architecture", label: "Architecture Explorer", icon: Network },
  { href: "/knowledge-graph", label: "Memory Graph", icon: Brain },
  { href: "/control-studio", label: "Control Studio", icon: Zap },
];

export default function StudioNav() {
  const pathname = usePathname() ?? "";
  const relative = pathname.startsWith(BASE)
    ? pathname.slice(BASE.length) || "/"
    : "";
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = workspaces.map((w) => {
    const Icon = w.icon;
    const href = `${BASE}${w.href}`;
    const isActive =
      relative === w.href ||
      (w.href === "/overview" && (relative === "" || relative === "/"));
    return (
      <Link
        key={w.href}
        href={href}
        aria-current={isActive ? "page" : undefined}
        onClick={() => setMobileOpen(false)}
        className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors ${
          isActive
            ? "bg-teal/10 text-teal"
            : "text-foreground/60 hover:bg-surface-2 hover:text-foreground"
        }`}
      >
        <Icon className="size-3.5 shrink-0" />
        <span>{w.label}</span>
        {isActive && <ChevronRight className="size-3 ml-auto text-teal/50" />}
      </Link>
    );
  });

  return (
    <>
      {/* Desktop sidebar (unchanged) */}
      <aside className="w-56 shrink-0 border-r border-border bg-surface hidden lg:flex flex-col">
        <div className="px-4 py-4 border-b border-border">
          <div className="flex items-center gap-2 mb-1">
            <Zap className="size-4 text-teal" />
            <span className="text-sm font-semibold text-foreground">
              UniversityOS
            </span>
          </div>
          <p className="text-[10px] text-muted tracking-wider uppercase">
            Architecture Studio
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
          {navLinks}
        </nav>

        <div className="border-t border-border px-4 py-3">
          <Link
            href="/sysadmin/cejos"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-foreground/50 hover:bg-surface-2 hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to CEJ OS
          </Link>
        </div>
      </aside>

      {/* Mobile: top bar with menu toggle (the sidebar was previously
          unreachable below lg with no fallback) */}
      <div className="lg:hidden fixed bottom-4 right-4 z-50">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Close studio navigation" : "Open studio navigation"}
          aria-expanded={mobileOpen}
          className="flex size-12 items-center justify-center rounded-full bg-teal text-white shadow-lg"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute left-0 top-0 bottom-0 w-64 border-r border-border bg-surface flex flex-col">
            <div className="px-4 py-4 border-b border-border">
              <div className="flex items-center gap-2 mb-1">
                <Zap className="size-4 text-teal" />
                <span className="text-sm font-semibold text-foreground">
                  UniversityOS
                </span>
              </div>
              <p className="text-[10px] text-muted tracking-wider uppercase">
                Architecture Studio
              </p>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
              {navLinks}
            </nav>
            <div className="border-t border-border px-4 py-3">
              <Link
                href="/sysadmin/cejos"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-foreground/50 hover:bg-surface-2 hover:text-foreground transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                Back to CEJ OS
              </Link>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
