"use client";

import { motion } from "framer-motion";
import { LogIn, LogOut, ShieldAlert, X, KeyRound } from "lucide-react";
import { ExitReason, ScanDirection, Student } from "@/lib/types";
import { getAvatarPlaceholder } from "@/lib/utils";

interface GateConfirmCardProps {
  student: Student;
  campusStatus: "IN" | "OUT" | null;
  lastOutReason?: string | null;
  onConfirm: (dir: ScanDirection, reason?: ExitReason | string, entryType?: "hosteller" | "day_scholar") => void | Promise<void>;
  onCancel: () => void;
  onManualEntry: () => void;
}

/**
 * Option A gate-desk confirmation card.
 *
 * Deliberately the opposite of the old ScanConfirmation: no recommendation
 * engine, no "1 recommended + 2 alternatives", no entry-type picker, no
 * auto-confirm. The operator's whole decision at the door is one of two:
 *   IN  — they are entering
 *   OUT — they are leaving
 * Entry type (hosteller vs day-scholar) is institutional data, pre-set by
 * startScan from student_details.current_entry_type; the store's confirmScan
 * resolves it without asking the operator. Two big buttons, always in the
 * same place, so muscle memory does the work.
 *
 * Renders as a small card at the TOP of the camera so the student's face
 * stays visible for badge/identity comparison.
 */
export function GateConfirmCard({
  student,
  campusStatus,
  lastOutReason,
  onConfirm,
  onCancel,
  onManualEntry,
}: GateConfirmCardProps) {
  // Flagged students: the card surfaces the flag banner; the two buttons are
  // still the only actions (no auto-fire was ever wired here), so a flagged
  // scan is always a deliberate tap.
  const flagged = Boolean(student.flagStatus);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.16 }}
      className="surface-card pointer-events-auto mx-auto w-full max-w-md min-w-0 bg-bg-surface p-4 space-y-3"
    >
      <div className="flex items-center gap-3">
        <img
          src={student.photo || getAvatarPlaceholder(student.name || "??")}
          alt={student.name || "Student"}
          width={56}
          height={56}
          className="size-14 shrink-0 rounded-xl border border-border object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm text-text-primary truncate">{student.name || student.roll}</p>
          <p className="text-xs font-mono text-text-muted truncate">{student.roll}</p>
        </div>
        {campusStatus && (
          <span
            className={`shrink-0 rounded-full border px-2 py-1 text-xs font-bold ${
              campusStatus === "IN"
                ? "border-action-success/30 bg-action-success/10 text-action-success"
                : "border-action-warning/30 bg-action-warning/10 text-action-warning"
            }`}
          >
            {campusStatus === "IN" ? "On campus" : "Out"}
          </span>
        )}
      </div>

      {flagged && (
        <div className="flex items-start gap-2 rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-action-danger">
          <ShieldAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
          <p className="text-xs leading-snug">
            <span className="font-extrabold uppercase tracking-wide">{student.flagStatus}</span>
            <span className="opacity-80"> — verify before releasing.</span>
          </p>
        </div>
      )}

      {!flagged && lastOutReason && campusStatus === "OUT" && (
        <p className="text-xs text-text-muted">Last out · {lastOutReason}</p>
      )}

      {/* The two decisions — always the same two, always the same place. */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onConfirm("IN")}
          className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-action-success text-base font-extrabold text-white transition-transform hover:opacity-90 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <LogIn className="size-5" aria-hidden /> IN
        </button>
        <button
          type="button"
          onClick={() => onConfirm("OUT")}
          className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-action-warning text-base font-extrabold text-white transition-transform hover:opacity-90 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <LogOut className="size-5" aria-hidden /> OUT
        </button>
      </div>

      <div className="flex items-center justify-between text-xs text-text-muted">
        <button
          type="button"
          onClick={onManualEntry}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <KeyRound className="size-3.5" aria-hidden /> Manual entry
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <X className="size-3.5" aria-hidden /> Cancel
        </button>
      </div>
    </motion.div>
  );
}
