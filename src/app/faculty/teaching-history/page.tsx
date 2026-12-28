"use client";

import React, { useCallback, useState } from "react";
import { Download, Clock, User, FileText } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import {
  FacultyCard,
  FacultyInlineLoading,
  FacultyPageHeader,
  facultyButtonClass,
  FacultyAlert,
} from "@/components/faculty/shared/FacultyUI";
import type { MyClass } from "@/contracts/classes";

interface ClassAttendance {
  classId: string;
  classLabel: string;
  year: number;
  section: string;
  role: "class_teacher" | "subject_faculty" | "both";
  subjectCodes: string[];
  total: number;
  present: number;
  absent: number;
  pct: number;
  periods: number[];
}

export default function TeachingHistoryPage() {
  const [classes, setClasses] = useState<MyClass[]>([]);
  const [attendance, setAttendance] = useState<Map<string, ClassAttendance>>(
    new Map(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/faculty/my-classes", {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load classes");
      const data = await res.json();
      const myClasses: MyClass[] = data?.data ?? data ?? [];
      setClasses(myClasses);

      // Fetch attendance summary for each class
      const attendanceMap = new Map<string, ClassAttendance>();
      await Promise.all(
        myClasses.map(async (c) => {
          try {
            const rosterRes = await fetch(
              `/api/faculty/attendance/roster?classId=${c.id}&period=all-time`,
              { headers: getAuthHeaders() },
            );
            if (!rosterRes.ok) return;
            const roster = await rosterRes.json();

            // Fetch periods for this class from class_periods
            let periods: number[] = [];
            try {
              const periodsRes = await fetch(
                `/api/classes/${c.id}/periods`,
                { headers: getAuthHeaders() },
              );
              if (periodsRes.ok) {
                const periodsData = await periodsRes.json();
                periods = periodsData?.data?.map((p: any) => p.period_no) ?? [];
              }
            } catch {
              // periods endpoint may not exist; degrade gracefully
            }

            attendanceMap.set(c.id, {
              classId: c.id,
              classLabel: `${c.name ?? c.year} ${c.year} ${c.section}`.trim(),
              year: c.year,
              section: c.section,
              role: c.classTeacherId === "self" ? "class_teacher" : "subject_faculty",
              subjectCodes: c.subjectCodes ?? [],
              total: roster?.summary?.total ?? 0,
              present: roster?.summary?.present ?? 0,
              absent: roster?.summary?.absent ?? 0,
              pct: roster?.summary?.pct ?? 0,
              periods,
            });
          } catch {
            // degrade gracefully per-class
          }
        })
      );
      setAttendance(attendanceMap);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load teaching history");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const downloadClassCsv = (classId: string) => {
    const params = new URLSearchParams({ class_id: classId, days: "365" });
    void fetch(`/api/faculty/attendance/export?${params.toString()}`, {
      headers: getAuthHeaders(),
    }).then(async (res) => {
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-class-${classId.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  const downloadPeriodCsv = (classId: string, periodNo: number) => {
    const params = new URLSearchParams({
      class_id: classId,
      period: String(periodNo),
      days: "365",
    });
    void fetch(`/api/faculty/attendance/export?${params.toString()}`, {
      headers: getAuthHeaders(),
    }).then(async (res) => {
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `attendance-class-${classId.slice(0, 8)}-p${periodNo}.csv`;
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  if (loading) {
    return (
      <div className="min-h-[64vh] flex items-center justify-center">
        <FacultyInlineLoading label="Loading teaching history…" />
      </div>
    );
  }

  if (error) {
    return (
      <FacultyCard title="Teaching History" flush>
        <FacultyAlert tone="danger">{error}</FacultyAlert>
      </FacultyCard>
    );
  }

  const rows = Array.from(attendance.values()).sort((a, b) =>
    a.classLabel.localeCompare(b.classLabel),
  );

  if (rows.length === 0) {
    return (
      <FacultyCard title="Teaching History" flush>
        <FacultyAlert tone="info">
          No classes assigned to you yet. Contact your administrator if this is
          incorrect.
        </FacultyAlert>
      </FacultyCard>
    );
  }

  return (
    <div className="space-y-6">
      <FacultyPageHeader
        title="Teaching History"
        subtitle="All classes you teach, with attendance summaries and per-period CSV downloads."
        icon={Clock}
        actions={
          <button
            type="button"
            onClick={() => void fetchHistory()}
            className={facultyButtonClass("secondary", "md")}
          >
            <FileText className="size-4" aria-hidden="true" />
            Refresh
          </button>
        }
      />

      <FacultyCard title="Classes you teach" flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b text-xs text-text-muted">
                <th className="pb-3 font-semibold text-text-primary">Class</th>
                <th className="pb-3 font-semibold text-text-primary">Year · Section</th>
                <th className="pb-3 font-semibold text-text-primary">Role</th>
                <th className="pb-3 font-semibold text-text-primary">Subjects</th>
                <th className="pb-3 font-semibold text-text-primary">Periods</th>
                <th className="pb-3 font-semibold text-text-primary">Marked</th>
                <th className="pb-3 font-semibold text-text-primary">Present</th>
                <th className="pb-3 font-semibold text-text-primary">Absent</th>
                <th className="pb-3 font-semibold text-text-primary">%</th>
                <th className="pb-3 font-semibold text-text-primary">Downloads</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.classId}
                  className="border-b border-border last:border-0"
                >
                  <td className="py-3 text-sm font-medium text-text-primary">
                    {row.classLabel}
                  </td>
                  <td className="py-3 text-sm text-text-secondary">
                    {row.year} · {row.section}
                  </td>
                  <td className="py-3 text-sm text-text-secondary">
                    {row.role.replace("_", " ")}
                  </td>
                  <td className="py-3 text-sm text-text-secondary">
                    {row.subjectCodes.length > 0
                      ? row.subjectCodes.join(", ")
                      : "—"}
                  </td>
                  <td className="py-3 text-sm text-text-secondary">
                    {row.periods.length > 0
                      ? row.periods.join(", ")
                      : "—"}
                  </td>
                  <td className="py-3 text-sm text-text-secondary">
                    {row.total}
                  </td>
                  <td className="py-3 text-sm text-action-success">
                    {row.present}
                  </td>
                  <td className="py-3 text-sm text-action-danger">
                    {row.absent}
                  </td>
                  <td className="py-3 text-sm font-medium text-text-primary">
                    {row.pct}%
                  </td>
                  <td className="py-3 flex gap-1">
                    <button
                      type="button"
                      onClick={() => void downloadClassCsv(row.classId)}
                      className={facultyButtonClass("ghost", "sm")}
                      title="Download class CSV"
                      aria-label="Download class CSV"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                    </button>
                    {row.periods.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          // Download all periods as separate CSVs
                          row.periods.forEach((p) =>
                            void downloadPeriodCsv(row.classId, p),
                          );
                        }}
                        className={facultyButtonClass("ghost", "sm")}
                        title="Download all periods CSV"
                        aria-label="Download all periods CSV"
                      >
                        <FileText className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-text-muted">
          Tip: click the period numbers on the attendance page to download a
          single period's CSV. Here you can download the full class CSV or all
          periods at once.
        </p>
      </FacultyCard>
    </div>
  );
}
