// src/components/admin/attendance/MemberDetailView.tsx
"use client";

/**
 * Individual member attendance — per-member activity heatmap + recent daily
 * records for the shared selected date. Clicking a heatmap day drives the
 * roster view to that date (shared single date source).
 */
import { useEffect, useState } from "react";
import { Loader2, User } from "lucide-react";
import { ActivityCalendarView } from "@/components/admin/attendance/ActivityCalendarView";
import { fetchAttendanceActivity, fetchAttendanceRoster } from "@/lib/attendance/api";
import type { ActivityResponse, RosterResponse } from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

interface Props {
  memberId: string;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export function MemberDetailView({ memberId, selectedDate, onSelectDate }: Props) {
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchAttendanceActivity({ memberId }), fetchAttendanceRoster({ date: selectedDate })]).then(
      ([act, ros]) => {
        if (cancelled) return;
        setActivity(act);
        setRoster(ros);
        setLoading(false);
        if (!act && !ros) setError("Failed to load member attendance");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [memberId, selectedDate]);

  const memberRow = roster?.rows.find((r) => r.memberId === memberId);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-text-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading member attendance…
      </div>
    );
  }
  if (error) return <div className="p-10 text-center text-sm text-action-danger">{error}</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-elevated px-2.5 py-1 text-xs text-text-secondary">
          <User className="size-3.5" aria-hidden="true" />
          {memberRow?.name ?? memberId}
        </span>
        {memberRow && (
          <span className="text-xs text-text-muted">
            {memberRow.identifier} · {memberRow.department ?? "No department"} ·{" "}
            {memberRow.sectionOrDesignation ?? "—"}
          </span>
        )}
      </div>

      {memberRow && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-bg-surface p-3 text-center">
            <p className="text-lg font-bold tabular-nums text-text-primary">{fmtTime(memberRow.firstIn)}</p>
            <p className="text-xs text-text-muted">First in ({selectedDate})</p>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3 text-center">
            <p className="text-lg font-bold tabular-nums text-text-primary">{fmtTime(memberRow.lastOut)}</p>
            <p className="text-xs text-text-muted">Last out</p>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3 text-center">
            <p className="text-lg font-bold tabular-nums text-text-primary">
              {memberRow.durationMin != null ? `${memberRow.durationMin}m` : "—"}
            </p>
            <p className="text-xs text-text-muted">On campus</p>
          </div>
          <div className="rounded-lg border border-border bg-bg-surface p-3 text-center">
            <p
              className={cn(
                "text-lg font-bold",
                memberRow.status === "present"
                  ? "text-action-success"
                  : memberRow.status === "absent"
                    ? "text-action-danger"
                    : "text-text-primary",
              )}
            >
              {memberRow.status}
            </p>
            <p className="text-xs text-text-muted">Status</p>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold text-text-primary">Annual activity</h3>
        <ActivityCalendarView memberId={memberId} onSelectDate={onSelectDate} />
      </div>
    </div>
  );
}
