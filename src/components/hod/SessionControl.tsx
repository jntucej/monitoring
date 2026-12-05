"use client";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { PlayCircle, CheckCircle2, Clock, XCircle } from "lucide-react";

interface LiveSession {
  sessionId: string;
  classId: string;
  className: string;
  section: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string;
  facultyName: string | null;
  confirmationStatus: string;
  status: "live" | "upcoming" | "ended";
}

interface LiveResponse {
  success: boolean;
  data: {
    live: LiveSession[];
    upcoming: LiveSession[];
    ended: LiveSession[];
  };
}

/**
 * Faculty-facing "Session Control" panel.
 * - Shows which sessions are live right now (auto-detected by time)
 * - Faculty can confirm "I'm teaching now" for upcoming sessions
 * - Faculty can mark a session as completed
 * - No "start" button needed — time triggers live status automatically
 */
export function SessionControl() {
  const { data, loading, refresh } = useApiResource<LiveResponse>(
    "/api/class-sessions/live?facultyId=me",
    { ttlMs: 10_000 }, // poll every 10s for real-time
  );

  const live = data?.data?.live ?? [];
  const upcoming = data?.data?.upcoming ?? [];
  const ended = data?.data?.ended ?? [];

  const [busyId, setBusyId] = useState<string | null>(null);
  const successToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);

  const handleAction = async (sessionId: string, action: "confirm" | "complete") => {
    setBusyId(sessionId);
    try {
      const res = await fetch(`/api/class-sessions/${encodeURIComponent(sessionId)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ action }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        errorToast(json?.error?.message ?? "Action failed");
        return;
      }
      successToast(action === "confirm" ? "Session confirmed" : "Session completed");
      setBusyId(null);
      refresh();
    } catch {
      errorToast("Action failed");
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-xl border border bg-surface p-5 space-y-3 min-w-0">
      <header className="flex items-center gap-2">
        <PlayCircle className="h-5 w-5 text-rose-600" />
        <h2 className="text-lg font-semibold text-text-primary">Session Control</h2>
        <span className="text-xs text-text-muted ml-auto">Auto-detects live periods</span>
      </header>

      {/* LIVE sessions */}
      {live.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-rose-600 uppercase tracking-wide mb-1">
            Live Now ({live.length})
          </h3>
          <div className="space-y-2">
            {live.map((s) => (
              <div key={s.sessionId} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-rose-50 border border-rose-100">
                <div className="min-w-0">
                  <div className="text-sm font-medium flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    {s.className} · P{s.periodNo}
                  </div>
                  <div className="text-xs text-text-muted">
                    {s.startTime}–{s.endTime} · {s.room ?? "—"} · {s.confirmationStatus}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAction(s.sessionId, "complete")}
                  disabled={busyId === s.sessionId}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1 shrink-0"
                >
                  {busyId === s.sessionId ? "…" : <><CheckCircle2 className="h-3.5 w-3.5" /> Done</>}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-1">Upcoming</h3>
          <div className="space-y-2">
            {upcoming.map((s) => (
              <div key={s.sessionId} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border">
                <div className="min-w-0">
                  <div className="text-sm font-medium">{s.className} · P{s.periodNo}</div>
                  <div className="text-xs text-text-muted">{s.startTime}–{s.endTime} · {s.room ?? "—"}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAction(s.sessionId, "confirm")}
                  disabled={busyId === s.sessionId}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-1 shrink-0"
                >
                  {busyId === s.sessionId ? "…" : <><PlayCircle className="h-3.5 w-3.5" /> I'm Teaching</>}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ended */}
      {ended.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-1">Completed Today</h3>
          <div className="space-y-1">
            {ended.slice(0, 3).map((s) => (
              <div key={s.sessionId} className="flex items-center justify-between text-xs p-1.5 rounded bg-bg-elevated/30">
                <span className="text-text-muted">{s.className} · P{s.periodNo} · {s.startTime}</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
            ))}
          </div>
        </div>
      )}

      {live.length === 0 && upcoming.length === 0 && ended.length === 0 && !loading && (
        <p className="text-sm text-text-muted text-center py-4">No sessions scheduled for today.</p>
      )}
    </section>
  );
}
