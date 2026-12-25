"use client";


import { AlertTriangle, CheckCircle } from "lucide-react";
import type { ReactNode } from "react";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Plain string or a node (e.g. a <textarea> for reason-capturing dialogs). */
  body: ReactNode;
  onConfirm: () => void;
  confirmText?: string;
  cancelText?: string;
  variant?: "destructive" | "danger" | "primary" | "warning";
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  body,
  onConfirm,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "destructive",
}: ConfirmDialogProps) {
  if (!open) return null;

  // "danger" is accepted as an alias of "destructive" so callers can use
  // whichever term matches the action's severity.
  const v = variant === "danger" ? "destructive" : variant;

  const variantStyles = {
    destructive: "bg-action-danger hover:bg-rose-600 text-white",
    primary: "bg-action-primary hover:bg-blue-600 text-white",
    warning: "bg-action-warning hover:bg-amber-600 text-white",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="surface-card relative w-full max-w-md bg-bg-surface p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className={`flex-shrink-0 size-6 rounded-xl flex items-center justify-center ${
            v === "destructive" ? "bg-rose-500/20 text-action-danger" :
            v === "warning" ? "bg-amber-500/20 text-action-warning" :
            "bg-blue-500/20 text-action-primary"
          }`}>
            {v === "destructive" && <AlertTriangle className="h-5 w-5" />}
            {v === "warning" && <AlertTriangle className="h-5 w-5" />}
            {v === "primary" && <CheckCircle className="h-5 w-5" />}
          </div>
          <h3 className="text-lg font-semibold text-text-primary">{title}</h3>
        </div>

        <div className="text-sm text-text-muted mb-6">{body}</div>

        <div className="flex justify-end gap-3">
          <button
            onClick={onClose}
            className="surface-card px-4 py-2 text-sm font-medium text-text-primary hover:bg-bg-elevated transition-colors"
          >
            {cancelText}
          </button>
          <button
            onClick={() => { onConfirm(); onClose(); }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${variantStyles[v]} transition-colors`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}