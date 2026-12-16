"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import { isOperatorNavActive } from "./nav-config";

interface DrawerItemProps {
  href: string;
  label: string;
  icon: LucideIcon;
  /** When true, this item is the currently active page. */
  active?: boolean;
  /** Called after the item is activated (used to close the mobile drawer). */
  onNavigate?: () => void;
}

export function DrawerItem({ href, label, icon: Icon, active, onNavigate }: DrawerItemProps) {
  const pathname = usePathname();
  const isActive = active ?? isOperatorNavActive(pathname, href);

  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group flex min-h-12 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        isActive
          ? "bg-action-primary/10 text-action-primary"
          : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
      )}
      aria-current={isActive ? "page" : undefined}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors",
          isActive
            ? "border-action-primary/25 bg-action-primary text-white"
            : "border-border bg-bg-surface text-text-muted group-hover:text-text-primary"
        )}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="flex-1 truncate">{label}</span>
      {isActive && <span className="size-1.5 rounded-full bg-action-primary" aria-hidden="true" />}
    </Link>
  );
}
