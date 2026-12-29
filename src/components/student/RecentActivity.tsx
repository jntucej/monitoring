"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Loader2,
  FileDown,
  EyeOff,
  Eye,
  SlidersHorizontal,
} from "lucide-react";
import type { Scan } from "@/lib/types";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";
import { useExport } from "@/hooks/useExport";

type DirFilter = "all" | "IN" | "OUT";

/**
 * Self-service gate activity feed. Works for every account type with a
 * uniqueId (student, faculty, staff, worker) via /api/persons/:id/history.
 */
export function RecentActivity() {
  const [activities, setActivities] = useState<Scan[]>([]);
  const [loading, setLoading] = useState(true);
  const [dirFilter, setDirFilter] = useState<DirFilter>("all");
  const [hideSensitive, setHideSensitive] = useState(false);
  const { exportCSV } = useExport();

  const load = useCallback(async () => {
    try {
      const authRaw = sessionStorage.getItem("cejos-auth");
      const auth = authRaw ? JSON.parse(authRaw) : null;
      const uniqueId =
        auth?.state?.user?.uniqueId ??
        auth?.state?.user?.roll ??
        auth?.user?.uniqueId ??
        auth?.user?.roll;
      if (!uniqueId) {
        setLoading(false);
        return;
      }
      const res = await fetch(
        `/api/persons/${encodeURIComponent(uniqueId)}/history?limit=5`,
        {
          headers: getAuthHeaders(),
          cache: "no-store",
        },
      );
      const json = await res.json();
      const history = json?.data?.history;
      setActivities(Array.isArray(history) ? history : []);
      setLoading(false);
    } catch {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  usePolling(load, { intervalMs: 30_000 });

  const filtered = useMemo(
    () =>
      activities
        .filter((a) => dirFilter === "all" || a.direction === dirFilter)
        .map((a) =>
          hideSensitive
            ? {
                ...a,
                locationName: "—",
                operatorName: "—",
                name: "—",
                student_photo: undefined,
              }
            : a,
        ),
    [activities, dirFilter, hideSensitive],
  );

  const handleExport = () => {
    exportCSV(
      filtered.map((a) => ({
        direction: a.direction,
        gate: a.locationName,
        timestamp: a.timestamp,
        isManual: a.isManual ? "yes" : "no",
      })),
      [
        { key: "direction", header: "Direction" },
        { key: "gate", header: "Gate" },
        { key: "timestamp", header: "Time" },
        { key: "isManual", header: "Manual?" },
      ],
      "recent_activity.csv",
    );
  };

  return (
    <div className="surface-card bg-bg-surface p-6">
      <h3 className="font-semibold mb-4">Recent Activity</h3>
      <div className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-text-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : activities.length === 0 ? (
          <p className="text-sm text-text-muted text-center py-4">
            No activity yet.
          </p>
        ) : (
          activities.map((a) => {
            const isIn = a.direction === "IN";
            // Tap-to-act: a gate exit links to the live pass tracker; an
            // entry links to today's status. The action is the deep-link.
            const actionHref = isIn ? "/student" : "/student/passes";
            const actionLabel = isIn ? "Today's status" : "Track pass";
            return (
              <a
                key={a.id}
                href={actionHref}
                className="flex items-center justify-between rounded-lg p-2 -mx-2 hover:bg-bg-elevated transition-colors"
              >
                <div
                  className={`flex items-center gap-2 font-medium ${isIn ? "text-action-success" : "text-action-danger"}`}
                >
                  {isIn ? (
                    <ArrowRight className="w-5 h-5" />
                  ) : (
                    <ArrowLeft className="w-5 h-5" />
                  )}
                  <span className="capitalize">{isIn ? "Entry" : "Exit"}</span>
                </div>
                <div className="text-right">
                  <p className="text-sm">
                    {new Date(a.timestamp).toLocaleString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  <p className="text-xs text-text-muted">
                    {a.locationName} ·{" "}
                    <span className="text-action-primary/70">
                      {actionLabel}
                    </span>
                  </p>
                </div>
              </a>
            );
          })
        )}
      </div>
    </div>
  );
}
