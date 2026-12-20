"use client";
// src/components/admin/shared/ClassPulsePanel.tsx
// "What's happening across all classes, right now" — admin overview widget.
// One row per active class: open/closed polls, ballots cast, CR status, and a
// deep link into the class's detail page. admin/sysadmin only (the endpoint
// gates it).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Vote, Users, Clock, ChevronRight, Inbox } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";

interface ClassPulseRow {
  classId: string;
  name: string;
  department: string;
  year: number;
  section: string;
  openPolls: number;
  closedPolls: number;
  totalVotes: number;
  hasCR: boolean;
  lastPollAt: string | null;
}

export function ClassPulsePanel() {
  const [rows, setRows] = useState<ClassPulseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/class-polls/overview", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const d = await res.json();
      if (d?.success) {
        setRows(d.data?.classes ?? []);
        setError(null);
      } else {
        setError(d?.error?.message ?? "Could not load class pulse.");
      }
    } catch {
      setError("Network error.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePolling(load, { intervalMs: 60_000, enabled: !error });

  const activeRows = rows.filter((r) => r.openPolls > 0 || r.totalVotes > 0);
  const totalOpen = activeRows.reduce((a, r) => a + r.openPolls, 0);
  const totalVotes = activeRows.reduce((a, r) => a + r.totalVotes, 0);

  if (loading) {
    return (
      <div className="p-4 text-xs text-text-muted">Loading class activity…</div>
    );
  }
  if (error) {
    return (
      <div className="p-4 text-xs text-action-danger flex items-center justify-between gap-2">
        <span>{error}</span>
        <button onClick={() => void load()} className="text-text-primary underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 min-w-0 space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <div className="surface-card p-3 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            <Vote className="w-3.5 h-3.5 text-action-info" /> Open polls
          </div>
          <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">{totalOpen}</p>
        </div>
        <div className="surface-card p-3 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            <Inbox className="w-3.5 h-3.5 text-action-success" /> Ballots cast
          </div>
          <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">{totalVotes}</p>
        </div>
        <div className="surface-card p-3 rounded-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            <Users className="w-3.5 h-3.5 text-action-primary" /> Classes with polls
          </div>
          <p className="mt-1 text-lg font-semibold text-text-primary tabular-nums">{activeRows.length}</p>
        </div>
      </div>

      {activeRows.length === 0 ? (
        <p className="text-xs italic text-text-muted">
          No polls are live across the campus right now. When a class polls, it appears here.
        </p>
      ) : (
        <ul className="surface-card p-3 rounded-lg space-y-1.5 max-h-56 overflow-y-auto">
          {activeRows.map((r) => (
            <li key={r.classId}>
              <Link
                href={`/admin/classes/${encodeURIComponent(r.classId)}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-bg-elevated"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="font-medium text-text-primary truncate">
                    {r.name || `${r.department} Y${r.year} ${r.section}`}
                  </span>
                  {r.hasCR ? (
                    <span className="rounded bg-action-success/10 px-1 py-0.5 text-[9px] font-semibold text-action-success">CR</span>
                  ) : (
                    <span className="rounded bg-bg-elevated px-1 py-0.5 text-[9px] font-semibold text-text-muted">no CR</span>
                  )}
                </span>
                <span className="shrink-0 flex items-center gap-2 tabular-nums text-text-muted">
                  <span>{r.openPolls} open · {r.closedPolls} closed</span>
                  <span>{r.totalVotes} votes</span>
                  {r.lastPollAt && (
                    <Clock className="w-3 h-3" aria-label="last poll" />
                  )}
                  <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
