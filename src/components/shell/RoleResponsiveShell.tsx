"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Menu, X, ShieldAlert } from "lucide-react";
import { RoleSidebar } from "./RoleSidebar";
import { RoleNotificationBell } from "./RoleNotificationBell";
import { RoleSearchBar } from "@/components/shared/RoleSearchBar";
import type { RoleManifest } from "./types";

const AgentConsoleDrawer = dynamic(
  () => import("@/components/bot/AgentConsoleDrawer").then((m) => m.AgentConsoleDrawer),
  { ssr: false },
);

/**
 * MobileTabBar — the reference's fixed bottom tab bar. Renders only on
 * <lg (the desktop rail takes over). Tabs are filtered by catalog
 * visibility rules (`tab.when(navContext)`), so a day scholar's bar shows
 * Home · Academics · Bridge · Map (4) while a hosteller's shows all 6.
 * 44px touch targets, aria-current on the active tab.
 */
function MobileTabBar({ manifest }: { manifest: RoleManifest }) {
  const { navContext } = manifest;
  const visibleTabs = (manifest.mobileTabs ?? []).filter(
    (t) => !t.when || t.when(navContext ?? { roles: [manifest.role], personType: "user", residentialStatus: "n_a", campusStatus: "unknown" }),
  );
  if (visibleTabs.length === 0) return null;
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  const isTabActive = (href: string) =>
    pathname === href || (href !== "/student/dashboard" && pathname.startsWith(href));

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-border bg-bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;
        const active = isTabActive(tab.href);
        return (
          <a
            key={tab.key}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors ${
              active
                ? "text-text-primary"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            <span
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                active ? "bg-action-primary/10 text-action-primary" : ""
              }`}
            >
              <Icon className="h-5 w-5" />
            </span>
            {tab.label}
          </a>
        );
      })}
    </nav>
  );
}

/**
 * RoleResponsiveShell — single-mount responsive shell for all role consoles.
 * Renders {children} and <main id="main-content"> exactly ONCE across desktop
 * and mobile breakpoints, preventing duplicate API fetches, polling timers,
 * and duplicate #main-content landmarks.
 */
export type UiPreset = "ops-mono" | "erp-analytic" | "telemetry-cmd";

export function resolveUiPreset(role: string): UiPreset {
  switch (role) {
    case "sysadmin":
    case "supervisor":
      return "telemetry-cmd";
    case "principal":
    case "vice_principal":
    case "dean":
    case "hod":
    case "admin":
    case "hostel_manager":
    case "exam_branch":
      return "erp-analytic";
    default:
      return "ops-mono";
  }
}

export function RoleResponsiveShell({
  manifest,
  children,
}: {
  manifest: RoleManifest;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const uiPreset = resolveUiPreset(manifest.role);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      data-ui-preset={uiPreset}
      className="flex h-dvh flex-col lg:flex-row overflow-hidden bg-bg-base"
    >
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-border">
        <RoleSidebar manifest={manifest} />
      </aside>

      {/* Mobile top bar */}
      <header className="surface-card flex lg:hidden h-12 shrink-0 items-center justify-between bg-bg-surface px-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
            className="flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-md text-text-secondary hover:bg-bg-elevated"
          >
            <Menu className="size-5" />
          </button>
          <span className="text-sm font-semibold text-text-primary">
            {manifest.brand.short}
          </span>
        </div>
        {/* 2-tap global Statutory Grievance trigger (reference top utility bar) */}
        <a
          href={`/${manifest.role}/complaints/new`}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-action-danger/30 bg-action-danger/10 px-3 py-1.5 text-xs font-semibold text-action-danger transition-colors hover:bg-action-danger/20"
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Direct Grievance</span>
        </a>
      </header>

      {/* Single-mounted main content */}
      <div className="relative flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 pt-3 lg:px-6">
          <div className="min-w-0 flex-1">
            <RoleSearchBar role={manifest.role} />
          </div>
          <RoleNotificationBell className="shrink-0" />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+64px)] lg:px-6 lg:py-6 lg:pb-6"
        >
          {children}
        </main>
        <AgentConsoleDrawer role={manifest.role} />
      </div>

      {/* Mobile bottom tab bar — JJR23 catalog visibility rules: each tab's
          `when(ctx)` is evaluated against navContext, so day scholars see 5
          tabs, hostellers 6. */}
      {manifest.mobileTabs && manifest.mobileTabs.length > 0 && (
        <MobileTabBar manifest={manifest} />
      )}

      {/* Mobile navigation drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-bg-surface shadow-xl pb-[env(safe-area-inset-bottom)]">
            <div className="surface-card flex items-center justify-between px-4 py-3">
              <span className="text-sm font-semibold">Navigation</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-md text-text-secondary hover:bg-bg-elevated"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <RoleSidebar manifest={manifest} onNavigate={() => setOpen(false)} />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
