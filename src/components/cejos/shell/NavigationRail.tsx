"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Network,
  Play,
  Users,
  Terminal,
  Wrench,
  Brain,
  Shield,
  Cpu,
  CheckCircle2,
  Settings,
  Search,
  Zap,
  PenTool,
  Menu,
  X,
  ArrowLeft,
} from "lucide-react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { cejosAdapter } from "@/lib/cejos/api";

const BASE = "/sysadmin/cejos";

const navSections = [
  {
    label: "Workspace",
    items: [{ href: "/universe", label: "Universe", icon: Network }],
  },
  {
    label: "Agent Orchestration",
    items: [
      { href: "/missions", label: "Missions", icon: Play },
      { href: "/agents", label: "Agents", icon: Users },
      { href: "/workers", label: "Workers", icon: Terminal },
      { href: "/tools", label: "Tools", icon: Wrench },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/memory", label: "Memory", icon: Brain },
      { href: "/quality", label: "Quality Lab", icon: Shield },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/infrastructure", label: "Infrastructure", icon: Cpu },
      { href: "/approvals", label: "Approvals", icon: CheckCircle2 },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
  {
    label: "Studio",
    items: [
      { href: "/studio/overview", label: "Overview", icon: Network },
      { href: "/studio/brainstorm", label: "Brainstorm", icon: PenTool },
      { href: "/studio/architecture", label: "Architecture", icon: Network },
      { href: "/studio/knowledge-graph", label: "Knowledge Graph", icon: Brain },
      { href: "/studio/control-studio", label: "Control Studio", icon: Zap },
    ],
  },
];

export default function NavigationRail({
  trigger = "top",
}: {
  /** Where the mobile menu button floats. Studio pages use "bottom" so it
   *  never covers their own top header. */
  trigger?: "top" | "bottom";
}) {
  const pathname = usePathname() ?? "";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [connected, setConnected] = useState<boolean | null>(null);
  const activeLinkRef = useRef<HTMLAnchorElement | null>(null);
  const mode = cejosAdapter.mode;

  useEffect(() => {
    const unsubscribe = cejosAdapter.subscribeToEvents(
      () => {},
      (isConnected) => setConnected(isConnected)
    );
    return unsubscribe;
  }, []);

  // Reveal the current section when the mobile drawer opens, otherwise
  // Studio links sit below the fold and the active item is invisible.
  useEffect(() => {
    if (mobileOpen) {
      activeLinkRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [mobileOpen, pathname]);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return navSections;
    return navSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) =>
          item.label.toLowerCase().includes(q)
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [search]);

  return (
    <>
      {/* Mobile hamburger (the drawer provides its own close button) */}
      <button
        onClick={() => setMobileOpen((v) => !v)}
        className={`cejos-nav-trigger lg:hidden fixed ${
          trigger === "bottom" ? "bottom-3" : "top-3"
        } left-3 z-50 rounded-md bg-surface border border-border p-2 text-foreground shadow-lg ${
          mobileOpen ? "hidden" : ""
        }`}
        aria-label="Toggle navigation"
      >
        {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
      </button>

      {/* Mobile overlay backdrop */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed lg:static z-40 h-full transition-transform duration-200
          w-60 shrink-0 border-r border-border bg-surface flex flex-col overflow-hidden
          ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        {/* Close button (mobile only) */}
        <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-teal" />
            <span className="text-sm font-semibold text-foreground">
              AUTOPILOT
            </span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="text-muted hover:text-foreground"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Brand (desktop) */}
        <div className="px-4 py-4 border-b border-border lg:block hidden">
          <Link href={`${BASE}/universe`} className="flex items-center gap-2 group">
            <Zap className="size-4 text-teal" />
            <div>
              <span className="text-sm font-semibold text-foreground group-hover:text-teal transition-colors">
                AUTOPILOT
              </span>
              <p className="text-[9px] text-muted tracking-wider uppercase">
                CEJ OS · Spatial Operations
              </p>
            </div>
          </Link>
        </div>

        {/* Search filters the nav sections */}
        <div className="px-3 py-3">
          <div className="flex items-center gap-2 rounded-md bg-surface-2 border border-border px-3 py-2 focus-within:border-teal/40 transition-colors">
            <Search className="size-3.5 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter navigation…"
              aria-label="Filter navigation"
              className="min-w-0 flex-1 bg-transparent text-[11px] text-foreground placeholder:text-muted outline-none"
            />
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-3">
          {filteredSections.length === 0 && (
            <p className="px-2 text-[11px] text-muted">No matching sections.</p>
          )}
          {filteredSections.map((section) => (
            <div key={section.label}>
              <p className="px-2 mb-1 text-[9px] font-medium text-muted uppercase tracking-wider">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const href = `${BASE}${item.href}`;
                  const isActive =
                    pathname === href ||
                    pathname.startsWith(`${href}/`) ||
                    (item.href === "/studio/overview" &&
                      pathname === `${BASE}/studio`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      ref={isActive ? activeLinkRef : undefined}
                      onClick={() => setMobileOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                        isActive
                          ? "bg-teal/10 text-teal"
                          : "text-foreground/60 hover:bg-surface-2 hover:text-foreground"
                      }`}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Environment badge */}
        <div className="border-t border-border px-4 py-3 space-y-2">
          <Link
            href="/sysadmin"
            className="flex items-center gap-2 rounded-md border border-border bg-surface-2 px-2.5 py-2 text-[11px] text-foreground/70 hover:border-border-hover hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Back to SysAdmin
          </Link>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2 py-0.5 text-[9px] font-medium uppercase tracking-wider ${
                mode === "mock"
                  ? "bg-amber/10 border-amber/20 text-amber"
                  : "bg-emerald/10 border-emerald/20 text-emerald"
              }`}
            >
              {mode === "mock" ? "Mock Data" : "Live Mode"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`size-2 rounded-full ${
                connected === true
                  ? "bg-emerald animate-pulse-dot"
                  : connected === false
                    ? "bg-amber"
                    : "bg-muted"
              }`}
            />
            <span className="text-[10px] text-muted">
              {connected === true
                ? "Event stream connected"
                : connected === false
                  ? mode === "live"
                    ? "Event stream not available"
                    : "Event stream disconnected"
                  : "Checking event stream…"}
            </span>
            <span className="ml-auto text-[10px] text-muted">CEJ OS</span>
          </div>
        </div>
      </aside>
    </>
  );
}
