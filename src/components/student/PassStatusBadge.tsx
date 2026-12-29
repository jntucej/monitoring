"use client";

import { Activity, Clock, XCircle } from "lucide-react";

/**
 * PassStatusBadge — color-coded status for a student's pass.
 *
 * Colors (per operator requirement):
 *   - green   → active (APPROVED, unused, not expired)
 *   - yellow  → pending (awaiting approval)
 *   - red     → used / expired / rejected / cancelled
 *
 * Never exposes the internal permission id — only the human-readable
 * ticket_number and status.
 */
interface PassStatusBadgeProps {
  status: string;
  usedAt: string | null;
  toDate: string | null;
  label?: string;
}

export function PassStatusBadge({
  status,
  usedAt,
  toDate,
  label,
}: PassStatusBadgeProps) {
  const now = new Date();
  const isExpired = toDate ? new Date(toDate) < now : false;
  const isUsed = usedAt != null;

  let tone: "active" | "pending" | "inactive";
  let Icon: React.ElementType;
  let text: string;

  if (status === "APPROVED" && !isUsed && !isExpired) {
    tone = "active";
    Icon = Activity;
    text = label ?? "Active";
  } else if (status === "PENDING") {
    tone = "pending";
    Icon = Clock;
    text = label ?? "Pending";
  } else {
    tone = "inactive";
    Icon = XCircle;
    text =
      label ??
      (isUsed
        ? "Used"
        : isExpired
          ? "Expired"
          : status === "REJECTED"
            ? "Rejected"
            : "Inactive");
  }

  const base =
    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold";
  const styles: Record<string, string> = {
    active: `${base} border-success/30 bg-success/10 text-success`,
    pending: `${base} border-warning/30 bg-warning/10 text-warning`,
    inactive: `${base} border-danger/30 bg-danger/10 text-danger`,
  };

  return (
    <span className={styles[tone]}>
      <Icon className="size-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}
