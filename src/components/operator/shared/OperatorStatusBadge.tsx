"use client";

// src/components/operator/shared/OperatorStatusBadge.tsx
// Operator-specific copy of @/components/shared/StatusBadge

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ScanDirection, ExitReason } from "@/lib/types";
import { useGlossyMotion, statusPulse } from "@/lib/animations";

interface OperatorStatusBadgeProps {
  direction: ScanDirection;
  reason?: ExitReason;
  className?: string;
  size?: "sm" | "md" | "lg";
}

const sizeClasses = {
  sm: "min-h-6 px-2 py-0.5 text-[11px]",
  md: "min-h-7 px-2.5 py-1 text-xs",
  lg: "min-h-8 px-3 py-1 text-sm",
};

const dotSizes = {
  sm: "size-1.5",
  md: "size-2",
  lg: "size-2",
};

export function OperatorStatusBadge({ direction, reason, className, size = "md" }: OperatorStatusBadgeProps) {
  const isGlossyMotion = useGlossyMotion();
  const isEntry = direction === "IN";

  const tone = isEntry
    ? { bg: "bg-action-success/10", text: "text-action-success", dot: "bg-action-success", label: "ENTRY" }
    : reason === "Day Out"
      ? { bg: "bg-action-warning/10", text: "text-action-warning", dot: "bg-action-warning", label: "DAY OUT" }
      : reason === "Leave"
        ? { bg: "bg-action-info/10", text: "text-action-info", dot: "bg-action-info", label: "LEAVE" }
        : { bg: "bg-action-danger/10", text: "text-action-danger", dot: "bg-action-danger", label: reason ? reason.toUpperCase() : "EXIT" };

  return (
    <motion.span
      animate={isGlossyMotion && isEntry ? statusPulse : {}}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold",
        sizeClasses[size],
        tone.bg,
        tone.text,
        className
      )}
    >
      <span className={cn("rounded-full", dotSizes[size], tone.dot)} aria-hidden="true" />
      <span className="leading-tight">{tone.label}</span>
    </motion.span>
  );
}
