"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { PageLoading } from "@/components/shared/LoadingStates";

interface LeaderboardRow {
  student_id: string;
  roll_no: string;
  full_name: string;
  attendance_pct: string;
  marks_pct: string;
  achievement_count: number;
}

interface Identity {
  branch?: string | null;
  semester?: string | number | null;
  section?: string | null;
}

export default function ClassDashboardPage() {
  const [classId, setClassId] = useState<string | null>(null);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  // Resolve the viewer's own class from their identity instead of hardcoding
  // it. The leaderboard API enforces class membership server-side, so any
  // guessed class id returns 403 cross_class_forbidden.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/student/state", {
          headers: getAuthHeaders(),
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json().catch(() => null);
        const identity: Identity | undefined = json?.data?.identity;
        const branch = identity?.branch?.trim().toUpperCase();
        const semester = identity?.semester;
        const section = identity?.section?.trim().toUpperCase();
        if (!branch || semester == null || semester === "" || !section) {
          if (!cancelled) {
            setError("Your class details aren't on file yet. Ask the academic office to complete your profile.");
            setLoading(false);
          }
          return;
        }
        if (!cancelled) setClassId(`${branch}-${semester}-${section}`);
      } catch {
        if (!cancelled) {
          setError("Couldn't load your class details.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    fetch(`/api/class/${encodeURIComponent(classId)}/leaderboard`, {
      headers: getAuthHeaders(),
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return;
        if (j?.data?.leaderboard) {
          setRows(j.data.leaderboard);
          setError(null);
        } else {
          setRows([]);
          setError(j?.error?.message ?? "Unable to load class leaderboard");
        }
      })
      .catch(() => {
        if (!cancelled) setError("Failed to load leaderboard");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const downloadCsv = async () => {
    if (!classId) return;
    setDownloading(true);
    try {
      const res = await fetch(`/api/class/${encodeURIComponent(classId)}/leaderboard.csv`, {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${classId}-leaderboard.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Couldn't download the CSV right now.");
    } finally {
      setDownloading(false);
    }
  };

  const heading = useMemo(
    () => (classId ? `Class Dashboard — ${classId}` : "Class Dashboard"),
    [classId],
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">{heading}</h1>
        {classId && (
          <button
            type="button"
            onClick={downloadCsv}
            disabled={downloading}
            className="border border-border px-3 py-1 text-xs font-semibold text-foreground disabled:opacity-50"
          >
            {downloading ? "Preparing…" : "Download CSV"}
          </button>
        )}
      </div>

      {loading ? (
        <PageLoading />
      ) : error ? (
        <div className="surface-card border border-border p-6 text-center text-sm text-destructive">
          {error}
        </div>
      ) : rows.length === 0 ? (
        <div className="surface-card border border-border p-6 text-center text-sm text-text-muted">
          No leaderboard entries for your class yet.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((r, idx) => (
            <div key={r.student_id} className="flex items-center justify-between py-2 text-sm text-foreground">
              <span>
                {idx + 1}. {r.full_name} ({r.roll_no})
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                Att: {r.attendance_pct}% • Marks: {r.marks_pct}% • Awards: {r.achievement_count}
              </span>
            </div>
          ))}
        </div>
      )}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
