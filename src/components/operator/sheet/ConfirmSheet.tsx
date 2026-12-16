"use client";

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ShieldAlert, Clock, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Student } from "@/lib/types";
import type { ExitReason } from "@/lib/types";
import type { EntryButtonId, Recommendation } from "@/lib/operator-recommend";

interface ConfirmSheetProps {
  student: Student | null;
  recommendation: Recommendation | null;
  onConfirm: (direction: "IN" | "OUT", reason?: ExitReason, entryType?: "hosteller" | "day_scholar", buttonId?: EntryButtonId) => void;
  onCancel: () => void;
  /** ms before auto-confirm (null = manual only). */
  autoConfirmMs?: number | null;
  /** Current entry type from the operator store. */
  currentEntryType?: "hosteller" | "day_scholar" | null;
  /** Last out reason for context. */
  lastOutReason?: ExitReason | null;
  isOpen?: boolean;
}

export function ConfirmSheet({
  student,
  recommendation,
  onConfirm,
  onCancel,
  autoConfirmMs = null,
  currentEntryType: _currentEntryType,
  lastOutReason: _lastOutReason,
  isOpen = true,
}: ConfirmSheetProps) {
  const [selectedDirection, setSelectedDirection] = useState<"IN" | "OUT">(
    recommendation?.direction || "IN"
  );
  const [selectedReason, setSelectedReason] = useState<ExitReason | undefined>(
    () => recommendation?.reason as ExitReason | undefined
  );
  const [selectedEntryType, setSelectedEntryType] = useState<"hosteller" | "day_scholar" | undefined>(
    () => recommendation?.entryType as "hosteller" | "day_scholar" | undefined
  );
  const [selectedButtonId] = useState<EntryButtonId | undefined>(
    () => recommendation?.entryButton as EntryButtonId | undefined
  );
  const [countdown, setCountdown] = useState<number | null>(null);

  // Countdown timer for auto-confirm.
  useState(() => {
    if (!autoConfirmMs || autoConfirmMs <= 0 || !student) return;
    // Skip auto-confirm for flagged students.
    if (student.flagStatus) return;
    const t = setTimeout(() => {
      setCountdown(null);
      onConfirm(selectedDirection, selectedReason, selectedEntryType, selectedButtonId);
    }, autoConfirmMs);
    return () => clearTimeout(t);
  });

  const handleConfirm = useCallback(() => {
    onConfirm(selectedDirection, selectedReason, selectedEntryType, selectedButtonId);
  }, [onConfirm, selectedDirection, selectedReason, selectedEntryType, selectedButtonId]);

  if (!student || !isOpen) return null;

  // Flag banner.
  const flagBanner = student.flagStatus ? (
    <div className="flex items-start gap-3 rounded-lg border border-action-danger/30 bg-action-danger/10 px-4 py-3 text-action-danger">
      <ShieldAlert className="size-5 shrink-0 mt-0.5" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="font-extrabold text-xs uppercase tracking-wider">{student.flagStatus}</span>
        </div>
        <p className="text-xs opacity-90 mt-0.5">
          {student.flagStatus === "UNAUTHORIZED_EXIT" && "Exit attempt without valid pass."}
          {student.flagStatus === "NO_GATE_PASS" && "No approved gate pass on file."}
          {student.flagStatus === "SUSPENDED" && "Account is suspended."}
          {student.flagStatus === "MANUAL_LOCKDOWN" && "Account manually locked."}
          {student.flagStatus === "OVERDUE" && "Approved pass window has lapsed."}
          {student.flagStatus === "CURFEW_VIOLATION" && "Movement attempted outside curfew."}
          {!["UNAUTHORIZED_EXIT", "NO_GATE_PASS", "SUSPENDED", "MANUAL_LOCKDOWN", "OVERDUE", "CURFEW_VIOLATION"].includes(student.flagStatus || "") &&
            "Flagged student — verify before proceeding."}
        </p>
      </div>
    </div>
  ) : null;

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
            onClick={onCancel}
            aria-hidden="true"
          />
          
          {/* Bottom sheet */}
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-t border-border bg-bg-surface shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Scan confirmation"
          >
            {/* Handle bar */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="h-1.5 w-12 rounded-full bg-border" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h2 className="text-sm font-bold text-text-primary">Confirm Scan</h2>
              <button
                type="button"
                onClick={onCancel}
                className="flex size-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                aria-label="Cancel"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Flag banner */}
              {flagBanner}

              {/* P0: reconciliation banner — direction was inferred from
                  unreliable state (no scan history or stale > 2h). The operator
                  MUST verify before recording; the scan is routed to the
                  supervisor exception queue, not recorded as-is. */}
              {recommendation?.reconciliationRequired && (
                <div className="flex items-start gap-3 rounded-lg border border-action-warning/30 border-l-2 border-l-action-warning bg-action-warning/10 px-4 py-3">
                  <AlertTriangle className="size-5 shrink-0 mt-0.5 text-action-warning" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs uppercase tracking-wider text-action-warning">
                      Needs Review
                    </span>
                    <p className="text-xs opacity-90 mt-0.5">
                      Direction is inferred from stale or missing scan history.
                      Confirm the correct entry/exit before recording. This scan
                      will be routed to the supervisor exception queue.
                    </p>
                  </div>
                </div>
              )}

              {/* Student info */}
              <div className="flex items-center gap-3">
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-action-primary/10 text-lg font-bold text-action-primary">
                  {student.name?.charAt(0) || "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-text-primary truncate">
                    {student.name || student.roll || "Unknown"}
                  </p>
                  {student.roll && (
                    <p className="text-xs text-text-muted font-mono">{student.roll}</p>
                  )}
                  {student.department && (
                    <p className="text-xs text-text-muted">{student.department}</p>
                  )}
                </div>
              </div>

              {/* Direction + Reason */}
              {recommendation && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                      Direction
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {(["IN", "OUT"] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          aria-pressed={selectedDirection === dir}
                          onClick={() => setSelectedDirection(dir)}
                          className={cn(
                            "min-h-12 rounded-xl border px-3 py-2.5 text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                            selectedDirection === dir
                              ? "border-action-primary bg-action-primary text-white"
                              : "border-border bg-bg-elevated text-text-primary hover:bg-bg-base"
                          )}
                        >
                          {dir === "IN" ? "Entry (IN)" : "Exit (OUT)"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Entry type for students */}
                  {student.personType === "student" && selectedDirection === "IN" && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                        Entry Type
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(["hosteller", "day_scholar"] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setSelectedEntryType(type)}
                            aria-pressed={selectedEntryType === type}
                            className={cn(
                              "min-h-11 rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                              selectedEntryType === type
                                ? "border-action-primary bg-action-primary/10 text-action-primary"
                                : "border-border bg-bg-elevated text-text-primary hover:bg-bg-base"
                            )}
                          >
                            {type === "hosteller" ? "Hosteller" : "Day Scholar"}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Reason for exit */}
                  {selectedDirection === "OUT" && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-text-muted uppercase tracking-wide">
                        Reason
                      </span>
                      <select
                        value={selectedReason || ""}
                        onChange={(e) => setSelectedReason(e.target.value as ExitReason)}
                        className="min-h-11 w-full rounded-lg border border-border bg-bg-elevated px-3 py-2.5 text-sm text-text-primary outline-none focus:ring-2 focus:ring-focus-ring"
                      >
                        <option value="">Select reason...</option>
                        <option value="daily_outing">Daily Outing</option>
                        <option value="home_out">Home Out</option>
                        <option value="day_pass">Day Pass</option>
                        <option value="emergency">Emergency</option>
                        <option value="special_leave">Special Leave</option>
                        <option value="day_scholar_out">Day Scholar Out</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="space-y-2 border-t border-border p-4">
              {autoConfirmMs && autoConfirmMs > 0 && countdown !== null && (
                <div className="flex items-center justify-center gap-2 text-xs text-text-muted">
                  <Clock className="size-3.5 animate-pulse" aria-hidden />
                  Auto-confirming in {countdown}ms...
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-12 rounded-xl border border-border bg-bg-elevated py-3 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="min-h-12 rounded-xl bg-action-primary py-3 text-sm font-bold text-white transition-all hover:opacity-90 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  Confirm
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
