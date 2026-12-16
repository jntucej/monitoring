"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle } from "lucide-react";

interface SnapSuccessProps {
  onDismiss?: () => void;
  autoDismissMs?: number;
  direction?: "IN" | "OUT" | null;
  reason?: string;
}

export function SnapSuccess({
  onDismiss,
  autoDismissMs = 500,
  direction,
  reason,
}: SnapSuccessProps) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    if (autoDismissMs <= 0) return;
    timerRef.current = setTimeout(() => {
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      onDismiss?.();
    }, autoDismissMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [onDismiss, autoDismissMs]);

  const heading =
    direction === "IN"
      ? "Entry Recorded"
      : direction === "OUT"
        ? "Exit Recorded"
        : "Scan Recorded!";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex select-none flex-col items-center justify-center bg-action-success text-white"
        aria-live="polite"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 20, delay: 0.05 }}
        >
          <CheckCircle className="size-24" aria-hidden />
        </motion.div>
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mt-4 text-3xl font-extrabold tracking-tight"
        >
          {heading}
        </motion.p>
        {reason && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.8 }}
            transition={{ delay: 0.2 }}
            className="mt-2 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold uppercase tracking-wider text-white"
          >
            {reason}
          </motion.p>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
