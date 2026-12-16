"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ChevronDown,
  LogOut,
  MessageSquareWarning,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/lib/utils";
import {
  isFacultyNavActive,
  type FacultyNavGroup,
} from "./nav-config";

interface FacultyDrawerProps {
  open: boolean;
  onClose: () => void;
  isRail?: boolean;
  groups: FacultyNavGroup[];
  navLoading?: boolean;
  identityName: string;
  deptBadge: string;
  circuitOpen?: boolean;
  onOpenGrievance: () => void;
}

interface DrawerNavProps {
  groups: FacultyNavGroup[];
  navLoading?: boolean;
  onNavigate?: () => void;
}

function DrawerNav({ groups, navLoading, onNavigate }: DrawerNavProps) {
  const pathname = usePathname();
  const activeGroupIds = groups
    .filter((group) => group.items.some((item) => isFacultyNavActive(pathname, item.href)))
    .map((group) => group.id);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeGroupIds.length === 0) return;
    setCollapsed((prev) => {
      if (!activeGroupIds.some((id) => prev[id])) return prev;
      const next = { ...prev };
      for (const id of activeGroupIds) next[id] = false;
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const toggle = useCallback((id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  if (navLoading && groups.length === 0) {
    return (
      <div className="px-4 py-3 text-xs text-text-muted" role="status">
        Loading navigation…
      </div>
    );
  }

  return (
    <nav aria-label="Faculty navigation" className="space-y-1 py-2">
      {groups.map((group) => {
        const isOpen = !collapsed[group.id];
        return (
          <div key={group.id} className="px-2 py-1">
            <button
              type="button"
              onClick={() => toggle(group.id)}
              aria-expanded={isOpen}
              className={cn(
                "flex min-h-10 w-full items-center justify-between rounded-lg px-2 py-2",
                "text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted",
                "transition-colors hover:bg-bg-elevated hover:text-text-primary",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              )}
            >
              <span className="flex items-center gap-2">
                <group.icon className="size-3.5" aria-hidden="true" />
                {group.label}
              </span>
              <ChevronDown
                className={cn("size-4 transition-transform", isOpen && "rotate-180")}
                aria-hidden="true"
              />
            </button>

            {isOpen && (
              <div className="mt-0.5 space-y-0.5">
                {group.items.map((item) => {
                  const active = isFacultyNavActive(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex min-h-12 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        active
                          ? "bg-action-primary/10 text-action-primary"
                          : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors",
                          active
                            ? "border-action-primary/25 bg-action-primary text-white"
                            : "border-border bg-bg-surface text-text-muted group-hover:text-text-primary",
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {active && (
                        <span className="size-1.5 rounded-full bg-action-primary" aria-hidden="true" />
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

export function FacultyDrawer({
  open,
  onClose,
  isRail = false,
  groups,
  navLoading,
  identityName,
  deptBadge,
  circuitOpen,
  onOpenGrievance,
}: FacultyDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = useCallback(() => {
    void logout();
    router.push("/login");
  }, [logout, router]);

  useEffect(() => {
    if (!isRail && open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (isRail || !open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isRail, open, onClose]);

  const identityCard = (
    <div className="mx-3 mt-3 rounded-xl border border-border bg-bg-elevated p-3">
      <div className="flex items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action-primary text-xs font-bold text-white">
          {identityName.charAt(0).toUpperCase() || "F"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-text-primary">{identityName}</p>
          <p className="truncate text-xs text-text-muted">{deptBadge}</p>
        </div>
      </div>
      {circuitOpen && (
        <p
          className="mt-2 flex items-start gap-1.5 rounded-lg border border-action-warning/25 bg-action-warning/10 px-2 py-1.5 text-[11px] font-medium text-action-warning"
          title="@agent Circuit Breaker Open — Fast-Lookup Mode"
        >
          <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          Circuit open — fast-lookup mode
        </p>
      )}
    </div>
  );

  const footerActions = (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => {
          onOpenGrievance();
          if (!isRail) onClose();
        }}
        className={cn(
          "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2.5",
          "text-sm font-semibold text-text-secondary transition-colors",
          "hover:border-action-warning/40 hover:bg-action-warning/10 hover:text-action-warning",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        )}
      >
        <MessageSquareWarning className="size-4" aria-hidden="true" />
        Faculty Grievance
      </button>
      <button
        type="button"
        onClick={handleLogout}
        className={cn(
          "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2.5",
          "text-sm font-semibold text-text-secondary transition-colors",
          "hover:border-action-danger/40 hover:bg-action-danger/10 hover:text-action-danger",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        )}
      >
        <LogOut className="size-4" aria-hidden="true" />
        Sign out
      </button>
    </div>
  );

  const rail = (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-bg-surface md:flex"
      role="navigation"
      aria-label="Faculty navigation"
    >
      <div className="flex min-h-16 items-center gap-2.5 border-b border-border px-4">
        <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-text-primary">Gate Monitor</p>
          <p className="truncate text-[11px] font-medium text-text-muted">Faculty Console</p>
        </div>
      </div>

      {identityCard}

      <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
        <DrawerNav groups={groups} navLoading={navLoading} />
      </div>

      <div className="border-t border-border p-3">{footerActions}</div>
    </aside>
  );

  if (isRail) return rail;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Faculty navigation menu"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className="absolute inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col border-r border-border bg-bg-surface shadow-2xl"
          >
            <div className="flex min-h-14 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2">
                <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
                <span className="text-sm font-bold text-text-primary">Faculty Menu</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex size-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                aria-label="Close menu"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            {identityCard}

            <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
              <DrawerNav groups={groups} navLoading={navLoading} onNavigate={onClose} />
            </div>

            <div className="border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              {footerActions}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
