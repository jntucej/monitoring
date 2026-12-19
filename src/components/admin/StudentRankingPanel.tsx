"use client";

import { useEffect, useState, useCallback } from "react";
import { Trophy, Medal, Loader2, RotateCw } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";

interface RankedStudent {
  rank: number;
  userId: string;
  roll: string | null;
  name: string | null;
  department: string | null;
  year: number | null;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  attendanceRate: number | null;
}

interface RankingResponse {
  total: number;
  windowDays: number;
  ranked: RankedStudent[];
}

/**
 * Student attendance ranking — honest top-of-class list from the real
 * attendance_records table over a rolling IST window. A student with no
 * attendance records shows "—" for attendance rate (never a fabricated 0%),
 * and ranks last.
 */
export function StudentRankingPanel({
  days = 30,
  topN = 20,
}: {
  days?: number;
  topN?: number;
}) {
  const [data, setData] = useState<RankingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/students/ranking?days=${days}`,
        { headers: getAuthHeaders(), cache: "no-store" }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) {
        setData(json.data ?? json);
      } else {
        setError(typeof json?.error === "string" ? json.error : "Failed to load ranking");
      }
    } catch {
      setError("Network error loading ranking");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = data?.ranked?.slice(0, topN) ?? [];

  const medal = (rank: number) => {
    if (rank === 1) return <Trophy className="w-4 h-4 text-amber-400" />;
    if (rank === 2) return <Medal className="w-4 h-4 text-slate-300" />;
    if (rank === 3) return <Medal className="w-4 h-4 text-amber-600" />;
    return <span className="text-xs text-text-muted w-4 text-center tabular-nums">{rank}</span>;
  };

  return (
    <WidgetBoundary title="Attendance ranking">
      <div className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs text-text-muted">
            Top {topN} by attendance over {days} days (real attendance_records)
          </p>
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-primary"
            aria-label="Refresh ranking"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {error && <p className="text-xs text-action-danger">{error}</p>}

        {loading && !data && (
          <div className="h-32 flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
          </div>
        )}

        {!loading && !error && rows.length === 0 && (
          <p className="text-xs text-text-muted py-4 text-center">
            No attendance records in the window — ranking is empty, not zero.
          </p>
        )}

        <ol className="space-y-1.5">
          {rows.map((s) => (
            <li
              key={s.userId}
              className="surface-card flex items-center gap-3 px-2.5 py-2 bg-bg-elevated/30 min-h-11"
            >
              <span className="w-5 flex items-center justify-center shrink-0">{medal(s.rank)}</span>
              <a
                href={`/admin/students/${encodeURIComponent(s.roll ?? s.userId)}`}
                className="text-sm text-text-primary hover:underline truncate flex-1"
              >
                {s.name ?? s.roll ?? "—"}
              </a>
              <span className="text-xs text-text-muted shrink-0">
                {s.department && <span className="hidden sm:inline">{s.department} · </span>}
                {s.year != null ? `Y${s.year}` : ""}
              </span>
              <span className="text-xs font-mono text-action-success shrink-0 w-12 text-right tabular-nums">
                {s.attendanceRate == null ? "—" : `${s.attendanceRate}%`}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </WidgetBoundary>
  );
}
