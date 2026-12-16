"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MoreHorizontal, ShieldCheck } from "lucide-react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { useOperatorGate } from "@/hooks/useOperatorGate";
import { GatePickerScreen } from "@/components/operator/GatePickerScreen";
import { OperatorDrawer } from "@/components/operator/drawer/OperatorDrawer";
import {
  OPERATOR_BOTTOM_NAV,
  getOperatorPageLabel,
  isOperatorNavActive,
} from "@/components/operator/drawer/nav-config";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

const ALLOWED_ROLES: Role[] = ["operator", "worker"];

export function OperatorShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={ALLOWED_ROLES}>
      <OperatorShellInner>{children}</OperatorShellInner>
    </AuthGuard>
  );
}

function OperatorShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { role, assigned, loading } = useOperatorGate();
  const user = useAuthStore((s) => s.user);
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (role === "worker") return <>{children}</>;
  if (loading) return null;
  if (!assigned) return <GatePickerScreen />;

  const pageLabel = getOperatorPageLabel(pathname);
  const moreActive =
    !OPERATOR_BOTTOM_NAV.some((item) => isOperatorNavActive(pathname, item.href)) &&
    !isOperatorNavActive(pathname, "/operator");

  return (
    <div className="min-h-dvh bg-bg-base">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-action-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop / tablet rail (pure CSS visibility, always mounted) */}
      <OperatorDrawer open={true} onClose={() => {}} isRail={true} />

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <div className="flex h-14 items-center gap-2 px-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              <ShieldCheck className="size-3 shrink-0 text-action-success" aria-hidden="true" />
              Operator Console
            </p>
            <p className="truncate text-sm font-bold text-text-primary">{pageLabel}</p>
          </div>
          <Link
            href="/operator/profile"
            aria-label="Operator profile"
            className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-action-primary text-xs font-bold text-white">
              {user?.name?.charAt(0)?.toUpperCase() || "O"}
            </span>
          </Link>
        </div>
      </header>

      {/* Main content — offset is pure CSS so rail and content never desync */}
      <div className="md:pl-64">
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 pb-[calc(3.5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-border bg-bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {OPERATOR_BOTTOM_NAV.map((item) => {
          const active = isOperatorNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors",
                active ? "text-text-primary" : "text-text-muted hover:text-text-secondary"
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center rounded-lg px-2.5 py-1 transition-colors",
                  active && "bg-action-primary/10 text-action-primary"
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open all navigation"
          aria-current={moreActive ? "page" : undefined}
          className={cn(
            "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors",
            moreActive ? "text-text-primary" : "text-text-muted hover:text-text-secondary"
          )}
        >
          <span
            className={cn(
              "flex items-center justify-center rounded-lg px-2.5 py-1 transition-colors",
              moreActive && "bg-action-primary/10 text-action-primary"
            )}
          >
            <MoreHorizontal className="size-5" aria-hidden="true" />
          </span>
          More
        </button>
      </nav>

      {/* Mobile slide-over drawer */}
      <OperatorDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
