"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck, X } from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { motion, AnimatePresence } from "framer-motion";
import { cn, displayId } from "@/lib/utils";
import { DrawerCategory } from "./DrawerCategory";
import { useOperatorGate } from "@/hooks/useOperatorGate";
import { useAuthStore } from "@/stores/authStore";
import {
  OPERATOR_NAV_GROUPS,
  isOperatorNavActive,
  type OperatorNavGroup,
  type OperatorNavItem,
} from "./nav-config";

/** Backward-compatible type aliases. */
export type DrawerCategoryItem = OperatorNavItem;
export type DrawerCategoryDef = OperatorNavGroup;

interface OperatorDrawerProps {
  open: boolean;
  onClose: () => void;
  /** True when showing a side rail (tablet/desktop), false for mobile slide-over. */
  isRail?: boolean;
}

interface DrawerNavProps {
  onNavigate?: () => void;
}

function DrawerNav({ onNavigate }: DrawerNavProps) {
  const pathname = usePathname();
  const activeGroupIds = useMemo(
    () =>
      OPERATOR_NAV_GROUPS.filter((group) =>
        group.items.some((item) => isOperatorNavActive(pathname, item.href))
      ).map((group) => group.id),
    [pathname]
  );

  // Start with every group expanded; users can collapse a group to shorten
  // the list. When navigation lands in a collapsed group we re-open it.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeGroupIds.length === 0) return;
    setCollapsed((prev) => {
      if (!activeGroupIds.some((id) => prev[id])) return prev;
      const next = { ...prev };
      for (const id of activeGroupIds) next[id] = false;
      return next;
    });
  }, [activeGroupIds]);

  const handleToggle = useCallback((groupId: string) => {
    setCollapsed((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }, []);

  return (
    <nav aria-label="Operator navigation" className="py-2">
      {OPERATOR_NAV_GROUPS.map((category) => (
        <DrawerCategory
          key={category.id}
          category={category}
          isOpen={!collapsed[category.id]}
          onToggle={() => handleToggle(category.id)}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}

export function OperatorDrawer({ open, onClose, isRail = false }: OperatorDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { role, assigned } = useOperatorGate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = useCallback(() => {
    logout();
    router.push("/login/operator");
  }, [logout, router]);

  // Close the mobile drawer when the route changes.
  useEffect(() => {
    if (!isRail && open) {
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Escape-to-close and body scroll lock while the mobile drawer is open.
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

  if (!assigned && role !== "worker") {
    return null;
  }

  const userCard = (
    <div className="mx-3 mt-3 flex items-center gap-3 rounded-xl border border-border bg-bg-elevated p-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action-primary text-xs font-bold text-white">
        {user?.name?.charAt(0)?.toUpperCase() || "O"}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text-primary">
          {user?.name || "Operator"}
        </p>
        <p className="truncate text-xs text-text-muted">
          {user?.gateId ? `Gate ${displayId(user.gateId, "assigned")}` : "No gate assigned"}
        </p>
      </div>
    </div>
  );

  const signOutButton = (
    <button
      type="button"
      onClick={handleLogout}
      className={cn(
        "flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2.5",
        "text-sm font-semibold text-text-secondary transition-colors",
        "hover:border-action-danger/40 hover:bg-action-danger/10 hover:text-action-danger",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      )}
    >
      <LogOut className="size-4" aria-hidden="true" />
      Sign out
    </button>
  );

  // Desktop / tablet rail — always mounted, hidden below md via CSS.
  const rail = (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-bg-surface md:flex"
      role="navigation"
      aria-label="Operator navigation"
    >
      <div className="flex min-h-16 items-center gap-2.5 border-b border-border px-4">
        <BrandLogo variant="mark" size="sm" motion="static" className="shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-text-primary">Gate Monitor</p>
          <p className="flex items-center gap-1 truncate text-[11px] font-medium text-text-muted">
            <ShieldCheck className="size-3 text-action-success" aria-hidden="true" />
            Operator Console
          </p>
        </div>
      </div>

      {userCard}

      <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
        <DrawerNav />
      </div>

      <div className="border-t border-border p-3">{signOutButton}</div>
    </aside>
  );

  if (isRail) return rail;

  // Mobile slide-over drawer (rendered only while open).
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Operator navigation menu">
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
                <span className="text-sm font-bold text-text-primary">Operator Menu</span>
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

            {userCard}

            <div className="flex-1 overflow-y-auto overscroll-contain px-1 py-2">
              <DrawerNav onNavigate={onClose} />
            </div>

            <div className="border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              {signOutButton}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
