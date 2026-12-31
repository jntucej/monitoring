"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, Calendar } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface TimetableEntry {
  id: string;
  classId: string;
  className: string | null;
  subjectId: string;
  subjectName: string | null;
  facultyId: string;
  facultyName: string | null;
  dayOfWeek: string | null;
  period: string | null;
  startTime: string | null;
  endTime: string | null;
  semester: string | null;
  section: string | null;
  room: string | null;
  isActive: boolean | null;
}

export default function AdminTimetablePage() {
  const { addToast } = useUIStore();
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/timetable");
      const body = await res.json().catch(() => null);
      const payload = body?.data ?? body;
      if (res.ok && body?.success) setEntries(payload?.entries ?? []);
      else setEntries([]);
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load timetable." });
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Timetable"
        subtitle="Active timetable entries with class, subject, faculty, and room assignments"
      />

      <WidgetBoundary title={`Timetable Entries (${entries.length})`}>
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          ) : entries.length === 0 ? (
            <p className="text-sm text-text-muted">No timetable entries configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 text-text-muted">Class</th>
                    <th className="text-left pb-2 text-text-muted">Subject</th>
                    <th className="text-left pb-2 text-text-muted">Faculty</th>
                    <th className="text-left pb-2 text-text-muted">Day</th>
                    <th className="text-left pb-2 text-text-muted">Period</th>
                    <th className="text-left pb-2 text-text-muted">Time</th>
                    <th className="text-left pb-2 text-text-muted">Room</th>
                    <th className="text-left pb-2 text-text-muted">Section</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((e) => (
                    <tr key={e.id} className="hover:bg-bg-hover">
                      <td className="py-2 text-text-primary">{e.className ?? "—"}</td>
                      <td className="py-2 text-text-muted">{e.subjectName ?? "—"}</td>
                      <td className="py-2 text-text-muted">{e.facultyName ?? "—"}</td>
                      <td className="py-2 text-text-muted">{e.dayOfWeek ?? "—"}</td>
                      <td className="py-2 text-text-muted">{e.period ?? "—"}</td>
                      <td className="py-2 text-text-muted">
                        {e.startTime && e.endTime ? `${e.startTime} – ${e.endTime}` : "—"}
                      </td>
                      <td className="py-2 text-text-muted">{e.room ?? "—"}</td>
                      <td className="py-2 text-text-muted">{e.section ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={load} disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </div>
      </WidgetBoundary>
    </div>
  );
}
