"use client";

import { Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface FloatingSettingsButtonProps {
  onClick: () => void;
  className?: string;
}

/**
 * Floating settings button — deprecated by the OperatorShell top bar + bottom nav,
 * kept exported for compatibility. Touch target is 44px minimum.
 */
export function FloatingSettingsButton({ onClick, className }: FloatingSettingsButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "fixed bottom-6 right-6 z-30 flex size-11 items-center justify-center rounded-full",
        "border border-border bg-bg-surface shadow-lg",
        "text-text-secondary transition-colors hover:border-action-primary hover:text-text-primary",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring active:scale-95",
        className
      )}
      aria-label="Open settings"
    >
      <Settings className="size-5" aria-hidden="true" />
    </button>
  );
}
