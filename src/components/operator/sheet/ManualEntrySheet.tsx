"use client";

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, KeyRound, ListChecks } from "lucide-react";
import { normalizeScannedPayload } from "@/lib/barcode";
import { ReasonSelect } from "@/components/shared/ReasonSelect";
import type { WorkflowType } from "@/lib/types";

interface ManualEntrySheetProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (roll: string, reason?: string) => void;
  gateId?: string;
  /** Workflow type that scopes the reason list — "hostel" for student manual entries. */
  workflowType?: WorkflowType;
}

export function ManualEntrySheet({ isOpen, onClose, onScan, gateId: _gateId, workflowType = "hostel" }: ManualEntrySheetProps) {
  const [rollInput, setRollInput] = useState("");
  const [reasonCode, setReasonCode] = useState("");
  const [_reasonLabel, setReasonLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(() => {
    const raw = rollInput.trim().toUpperCase();
    const roll = raw.startsWith(">") ? raw.slice(1).trim() : raw;
    
    if (!roll) {
      setError("Please enter a roll number.");
      return;
    }

    const normalized = normalizeScannedPayload(roll);
    if (!normalized) {
      setError("Could not parse the roll number. Please check and try again.");
      return;
    }

    setError(null);
    // O15: pass the structured reason code when one is selected.
    onScan(normalized, reasonCode || undefined);
    setRollInput("");
    setReasonCode("");
    setReasonLabel("");
  }, [rollInput, reasonCode, onScan]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === "Escape") {
      onClose();
    }
  }, [handleSubmit, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40"
            onClick={onClose}
            aria-hidden="true"
          />
          
          {/* Bottom sheet */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-border bg-bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Manual entry"
          >
            {/* Handle bar */}
            <div className="flex justify-center pt-1 pb-3">
              <div className="h-1.5 w-12 rounded-full bg-border" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <KeyRound className="size-5 text-action-primary" aria-hidden />
                <h2 className="text-sm font-bold text-text-primary">Manual Entry</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex size-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                aria-label="Close"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {/* Input */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="manual-roll-input"
                  className="block text-xs font-semibold text-text-muted uppercase tracking-wide mb-1.5"
                >
                  Roll / Employee ID
                </label>
                <input
                  id="manual-roll-input"
                  type="text"
                  value={rollInput}
                  onChange={(e) => {
                    setRollInput(e.target.value.toUpperCase());
                    setError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="e.g. 24JJ1A0501 or >24JJ1A0501"
                  className="min-h-12 w-full rounded-xl border border-border bg-bg-elevated px-4 py-3 font-mono text-base font-bold uppercase tracking-wider text-text-primary outline-none placeholder:text-text-muted focus:ring-2 focus:ring-focus-ring"
                  autoFocus
                />
              </div>

              {error && (
                <p className="text-xs text-action-danger flex items-center gap-1.5">
                  <span className="flex size-4 items-center justify-center rounded-full bg-action-danger/15 text-[10px] font-bold" aria-hidden>!</span>
                  {error}
                </p>
              )}

              {/* O15: structured reason — replaces the free-text input */}
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <ListChecks className="h-3.5 w-3.5 text-text-muted" aria-hidden />
                  <label className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                    Entry reason <span className="normal-case text-text-muted/60">(optional)</span>
                  </label>
                </div>
                <ReasonSelect
                  workflowType={workflowType}
                  value={reasonCode}
                  onChange={(code, label) => { setReasonCode(code); setReasonLabel(label); }}
                />
              </div>

              <p className="text-xs text-text-muted">
                Type &gt; then roll number, or paste directly. Press Enter to submit.
              </p>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!rollInput.trim()}
                className="min-h-12 w-full rounded-xl bg-action-primary py-3 text-sm font-bold text-white transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                Verify Roll Number
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
