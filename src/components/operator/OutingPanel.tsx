"use client";

import { motion } from "framer-motion";
import { Clock3 } from "lucide-react";
import type { OutingEntry } from "@/lib/types";

interface OutingPanelProps {
  entries: OutingEntry[];
}

function fmtDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function OutingPanel({ entries }: OutingPanelProps) {
  return (
    <div className="surface-card bg-bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-bold text-sm flex items-center gap-2">
          <Clock3 className={`size-4 ${entries.some((e) => e.overdue) ? "text-action-danger" : "text-action-warning"}`} aria-hidden />
          On Outing (No Permission)
          <span className="surface-card px-1.5 py-0.5 bg-bg-base text-xs font-bold text-text-muted">
            {entries.length}
          </span>
        </h3>
        <p className="text-xs text-text-muted">
          Short outings · {entries[0]?.limitMinutes ?? 180}m limit
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="py-5 text-center text-xs text-text-muted flex items-center justify-center gap-2">
          <Clock3 className="w-3.5 h-3.5" />
          No one is out on an outing right now.
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((e, i) => (
            <motion.div
              key={e.userId + e.outAt}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border ${
                e.overdue
                  ? "border-action-danger/30 bg-action-danger/5"
                  : "border-border bg-bg-base"
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{e.name || "Unknown"}</p>
                <p className="text-xs font-mono text-text-muted">
                  {e.roll} · out since {new Date(e.outAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <div className="text-right shrink-0">
                {e.overdue ? (
                  <span className="inline-flex items-center rounded-full border border-action-danger/30 bg-action-danger/10 px-2 py-0.5 text-xs font-bold text-action-danger">
                    OVERDUE · {fmtDuration(e.minutesGone)}
                  </span>
                ) : (
                  <>
                    <p className="text-xs font-bold tabular-nums text-action-warning">{fmtDuration(e.minutesGone)} gone</p>
                    <p className="text-xs text-text-muted">
                      {fmtDuration(Math.max(0, e.limitMinutes - e.minutesGone))} left
                    </p>
                  </>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
