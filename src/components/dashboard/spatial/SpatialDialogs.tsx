"use client";

import React, { useEffect, useRef } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import type { SpatialNode } from "@/lib/org-map-adapters";

export interface DeepLinkPreview {
  title: string;
  route: string;
  detail: string;
}

export interface SubstituteModalProps {
  open: boolean;
  selectedNode: SpatialNode | null;
  candidates: SpatialNode[];
  onClose: () => void;
  onAssign: (candidate: SpatialNode) => void;
}

export function SubstituteModal({
  open,
  selectedNode,
  candidates,
  onClose,
  onAssign,
}: SubstituteModalProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !selectedNode) return null;

  const options = candidates.filter((node) => node.id !== selectedNode.id).slice(0, 20);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-action-primary/40 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="substitute-modal-title"
        className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h3 id="substitute-modal-title" className="text-sm font-bold text-text-primary">
              Preview substitute
            </h3>
            <p className="mt-0.5 truncate text-xs text-text-muted">
              Covering {selectedNode.name} ({selectedNode.code}) in this view only
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close substitute picker"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4 sm:p-5">
          <div className="text-[11px] font-semibold text-text-muted">
            People available in this scope:
          </div>
          {options.length === 0 ? (
            <p className="text-xs text-text-muted">No other people are available to assign.</p>
          ) : (
            options.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                onClick={() => onAssign(candidate)}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border p-3 text-left transition-all hover:border-border-strong hover:bg-surface-muted"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-text-primary">{candidate.name}</div>
                  <div className="truncate text-[11px] text-text-muted">
                    {candidate.code} · {candidate.role}
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-action-info">Assign →</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function DeepLinkToast({
  preview,
  onDismiss,
}: {
  preview: DeepLinkPreview | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview, onDismiss]);

  if (!preview) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-3 right-3 z-50 flex items-start gap-3 rounded-2xl border border-border-strong bg-surface p-3.5 text-text-primary shadow-xl sm:bottom-4 sm:left-auto sm:right-4 sm:max-w-md sm:p-4"
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-action-info/25 bg-action-info/10 text-action-info">
        <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold text-text-primary">{preview.title}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-1 inline-block rounded border border-border bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-text-secondary">
          {preview.route}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-text-secondary">{preview.detail}</p>
      </div>
    </div>
  );
}
