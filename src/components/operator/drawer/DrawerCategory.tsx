"use client";

import { useCallback } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { DrawerItem } from "./DrawerItem";
import type { OperatorNavGroup } from "./nav-config";

interface DrawerCategoryProps {
  category: OperatorNavGroup;
  isOpen: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
}

export function DrawerCategory({ category, isOpen, onToggle, onNavigate }: DrawerCategoryProps) {
  const handleToggle = useCallback(() => {
    onToggle();
  }, [onToggle]);

  return (
    <div className="px-2 py-1">
      <button
        type="button"
        onClick={handleToggle}
        className={cn(
          "flex min-h-10 w-full items-center justify-between rounded-lg px-2 py-2 text-[11px] font-bold uppercase tracking-[0.08em]",
          "text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        )}
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2">
          <category.icon className="size-3.5" aria-hidden="true" />
          {category.label}
        </span>
        <ChevronDown
          className={cn("size-4 transition-transform", isOpen && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="mt-0.5 space-y-0.5">
          {category.items.map((item) => (
            <DrawerItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </div>
  );
}
