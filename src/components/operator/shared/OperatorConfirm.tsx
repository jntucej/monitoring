"use client";

// src/components/operator/shared/OperatorConfirm.tsx
// Operator-specific copy of @/components/shared/ConfirmDialog

import { useEffect } from "react";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface OperatorConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  body: string;
  onConfirm: () => void;
  confirmText?: string;
  cancelText?: string;
  variant?: "destructive" | "primary" | "warning";
}

export function OperatorConfirmDialog({
  open,
  onClose,
  title,
  body,
  onConfirm,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "destructive",
}: OperatorConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const variantStyles = {
    destructive: "bg-action-danger text-white hover:brightness-110",
    primary: "bg-action-primary text-white hover:bg-action-primary-hover",
    warning: "bg-action-warning text-white hover:brightness-110",
  };

  const iconStyles = {
    destructive: "bg-action-danger/10 text-action-danger",
    warning: "bg-action-warning/10 text-action-warning",
    primary: "bg-action-primary/10 text-action-primary",
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="surface-card relative w-full max-w-md bg-bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl",
              iconStyles[variant]
            )}
          >
            {variant === "primary" ? (
              <CheckCircle className="size-5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-5" aria-hidden="true" />
            )}
          </div>
          <h3 className="text-base font-semibold text-text-primary sm:text-lg">{title}</h3>
        </div>

        <p className="mb-6 text-sm text-text-secondary">{body}</p>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-bg-surface px-4 py-2.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={cn(
              "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
              variantStyles[variant]
            )}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
