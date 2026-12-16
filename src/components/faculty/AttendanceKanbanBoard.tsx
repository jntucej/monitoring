"use client";

import React, { useId, useState } from "react";
import { Check, X, Clock, User, ChevronLeft, ChevronRight, Filter } from "lucide-react";
import { displayId } from "@/lib/utils";

export interface AttendanceStudentRow {
  id: string;
  name: string;
  roll?: string;
  uniqueId?: string;
  status: "present" | "absent" | "delayed" | "unmarked";
  subject?: string;
  department?: string;
  year?: number;
  section?: string;
  avatarUrl?: string;
  /** Optional 30-day attendance rate (0–100) for richer HOD cards. */
  attendanceRate?: number | null;
}

export interface AttendanceKanbanKpis {
  total: number;
  present: number;
  absent: number;
  delayed: number;
  unmarked?: number;
  attendanceRate?: number;
}

interface AttendanceKanbanBoardProps {
  rows: AttendanceStudentRow[];
  kpis: AttendanceKanbanKpis;
  onInspect?: (student: AttendanceStudentRow) => void;
  classes?: Array<{ id: string; label: string }>;
  selectedClassId?: string;
  onSelectClass?: (classId: string) => void;
  currentMonthLabel?: string;
}

export function AttendanceKanbanBoard({
  rows,
  kpis,
  onInspect,
  classes = [],
  selectedClassId,
  onSelectClass,
  currentMonthLabel = "February",
}: AttendanceKanbanBoardProps) {
  const [selectedDay, setSelectedDay] = useState<number>(14);
  const filterDescId = useId();

  const presentRows = rows.filter((r) => r.status === "present");
  const absentRows = rows.filter((r) => r.status === "absent");
  const delayedRows = rows.filter((r) => r.status === "delayed");
  const unmarkedRows = rows.filter((r) => r.status === "unmarked");

  const total = kpis.total > 0 ? kpis.total : rows.length || 1;
  const presentPct = Math.round((kpis.present / total) * 100);
  const absentPct = Math.round((kpis.absent / total) * 100);
  const delayedPct = Math.round((kpis.delayed / total) * 100);
  const unmarkedPct = Math.round(((kpis.unmarked ?? unmarkedRows.length) / total) * 100);

  return (
    <div className="bg-bg-surface rounded-3xl border border-border p-5 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-6 shadow-sm">
      {/* Left Column: Calendar & Barcode Progress */}
      <div className="xl:col-span-5 flex flex-col justify-between space-y-5 border-b xl:border-b-0 xl:border-r border-border pb-6 xl:pb-0 xl:pr-6">
        <div>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-text-primary">Attendance</h2>
              <p className="text-xs text-text-muted mt-1">
                Track student attendance, verify classroom check-ins, and monitor absences.
              </p>
            </div>
          </div>

          {/* Calendar Header */}
          <div className="flex items-center justify-between mt-6 mb-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-muted hover:bg-bg-elevated text-xs transition"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-semibold text-text-primary px-2">{currentMonthLabel}</span>
              <button
                type="button"
                aria-label="Next month"
                className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-muted hover:bg-bg-elevated text-xs transition"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-xs font-medium text-text-secondary bg-bg-surface"
              aria-describedby={filterDescId}
            >
              <Filter className="w-3 h-3 text-text-muted" />
              <span>Active</span>
              <span className="w-4 h-4 rounded-full bg-action-primary text-white text-[10px] flex items-center justify-center font-bold">
                {rows.length}
              </span>
              <span id={filterDescId} className="sr-only">
                Active filter count
              </span>
            </div>
          </div>

          {/* Interactive Mini Calendar Grid */}
          <div className="bg-bg-elevated/40 rounded-2xl p-3.5 border border-border">
            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-text-muted mb-2">
              <span>Mo</span>
              <span>Tu</span>
              <span>We</span>
              <span>Th</span>
              <span>Fr</span>
              <span>Sa</span>
              <span>Su</span>
            </div>
            <div className="grid grid-cols-7 gap-y-1.5 text-center text-xs">
              {Array.from({ length: 28 }).map((_, idx) => {
                const day = idx + 1;
                const isSelected = selectedDay === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`h-7 w-7 mx-auto rounded-lg flex items-center justify-center text-xs font-medium transition ${
                      isSelected
                        ? "bg-action-primary text-white shadow-sm font-semibold"
                        : "text-text-secondary hover:bg-bg-elevated"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Barcode Ratio Progress Cards */}
        <div className="space-y-3 pt-2">
          {/* Green Attendance Barcode Card */}
          <div className="p-3.5 rounded-2xl bg-action-success/5 border border-action-success/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-bg-surface text-action-success flex items-center justify-center shadow-sm font-bold text-xs">
                ✓
              </span>
              <div>
                <div className="text-sm font-bold text-text-primary">
                  {kpis.present}/{total}
                </div>
                <div className="text-[11px] text-text-muted">Attendance ({presentPct}%)</div>
              </div>
            </div>
            <div className="flex items-center gap-[2.5px] h-7 w-28">
              {Array.from({ length: 16 }).map((_, i) => {
                const filled = i < Math.round((presentPct / 100) * 16);
                return (
                  <span
                    key={i}
                    className={`flex-1 rounded-sm ${filled ? "h-full bg-action-success" : "h-3 bg-action-success/20"}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Orange Absences Barcode Card */}
          <div className="p-3.5 rounded-2xl bg-action-warning/5 border border-action-warning/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-bg-surface text-action-warning flex items-center justify-center shadow-sm font-bold text-xs">
                ✕
              </span>
              <div>
                <div className="text-sm font-bold text-text-primary">
                  {kpis.absent}/{total}
                </div>
                <div className="text-[11px] text-text-muted">Absences ({absentPct}%)</div>
              </div>
            </div>
            <div className="flex items-center gap-[2.5px] h-7 w-28">
              {Array.from({ length: 16 }).map((_, i) => {
                const filled = i < Math.round((absentPct / 100) * 16);
                return (
                  <span
                    key={i}
                    className={`flex-1 rounded-sm ${filled ? "h-full bg-action-warning" : "h-3 bg-action-warning/20"}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Purple Delayed Barcode Card */}
          <div className="p-3.5 rounded-2xl bg-action-info/5 border border-action-info/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-bg-surface text-action-info flex items-center justify-center shadow-sm font-bold text-xs">
                ◔
              </span>
              <div>
                <div className="text-sm font-bold text-text-primary">
                  {kpis.delayed}/{total}
                </div>
                <div className="text-[11px] text-text-muted">Delayed ({delayedPct}%)</div>
              </div>
            </div>
            <div className="flex items-center gap-[2.5px] h-7 w-28">
              {Array.from({ length: 16 }).map((_, i) => {
                const filled = i < Math.round((delayedPct / 100) * 16);
                return (
                  <span
                    key={i}
                    className={`flex-1 rounded-sm ${filled ? "h-full bg-action-info" : "h-3 bg-action-info/20"}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Neutral Unmarked Card — students with no attendance record today */}
          <div className="p-3.5 rounded-2xl bg-bg-elevated border border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-bg-surface text-text-muted flex items-center justify-center shadow-sm font-bold text-xs">
                —
              </span>
              <div>
                <div className="text-sm font-bold text-text-primary">
                  {kpis.unmarked ?? unmarkedRows.length}/{total}
                </div>
                <div className="text-[11px] text-text-muted">Not marked ({unmarkedPct}%)</div>
              </div>
            </div>
            <div className="flex items-center gap-[2.5px] h-7 w-28">
              {Array.from({ length: 16 }).map((_, i) => {
                const filled = i < Math.round((unmarkedPct / 100) * 16);
                return (
                  <span
                    key={i}
                    className={`flex-1 rounded-sm ${filled ? "h-full bg-text-muted" : "h-3 bg-border"}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Class Filter & 3-Column Student Kanban */}
      <div className="xl:col-span-7 flex flex-col min-w-0">
        {/* Class Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <span className="text-xs font-medium text-text-muted">
            Select a student to view details
          </span>
          {classes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {classes.map((cls) => {
                const active = selectedClassId === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onSelectClass?.(cls.id)}
                    className={`px-3 py-1 rounded-full text-xs transition font-medium ${
                      active
                        ? "bg-action-primary text-white font-semibold shadow-sm"
                        : "bg-bg-elevated text-text-secondary hover:bg-bg-elevated"
                    }`}
                  >
                    {active ? "● " : ""}
                    {cls.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4-Column Kanban Board */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 flex-1 min-w-0">
          {/* Column 1: Attendance (Present) */}
          <div className="bg-bg-elevated/40 rounded-2xl p-3 border border-border flex flex-col min-h-[380px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold text-action-success flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Present
              </span>
              <span className="w-5 h-5 rounded-full bg-action-primary text-white text-[10px] font-bold flex items-center justify-center">
                {presentRows.length}
              </span>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[500px] pr-0.5 flex-1">
              {presentRows.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs text-text-muted text-center px-2">
                  No present records
                </div>
              ) : (
                presentRows.map((s) => (
                  <StudentCard key={s.id} student={s} tone="emerald" onInspect={onInspect} />
                ))
              )}
            </div>
          </div>

          {/* Column 2: Absences */}
          <div className="bg-bg-elevated/40 rounded-2xl p-3 border border-border flex flex-col min-h-[380px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold text-action-warning flex items-center gap-1.5">
                <X className="w-3.5 h-3.5" /> Absences
              </span>
              <span className="w-5 h-5 rounded-full bg-action-primary text-white text-[10px] font-bold flex items-center justify-center">
                {absentRows.length}
              </span>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[500px] pr-0.5 flex-1">
              {absentRows.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs text-text-muted text-center px-2">
                  No absent records
                </div>
              ) : (
                absentRows.map((s) => (
                  <StudentCard key={s.id} student={s} tone="orange" onInspect={onInspect} />
                ))
              )}
            </div>
          </div>

          {/* Column 3: Delayed */}
          <div className="bg-bg-elevated/40 rounded-2xl p-3 border border-border flex flex-col min-h-[380px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold text-action-info flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Delayed
              </span>
              <span className="w-5 h-5 rounded-full bg-action-primary text-white text-[10px] font-bold flex items-center justify-center">
                {delayedRows.length}
              </span>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[500px] pr-0.5 flex-1">
              {delayedRows.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs text-text-muted text-center px-2">
                  No delayed records
                </div>
              ) : (
                delayedRows.map((s) => (
                  <StudentCard key={s.id} student={s} tone="indigo" onInspect={onInspect} />
                ))
              )}
            </div>
          </div>

          {/* Column 4: Not marked today */}
          <div className="bg-bg-elevated/40 rounded-2xl p-3 border border-border flex flex-col min-h-[380px]">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold text-text-secondary flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Not marked
              </span>
              <span className="w-5 h-5 rounded-full bg-action-primary text-white text-[10px] font-bold flex items-center justify-center">
                {unmarkedRows.length}
              </span>
            </div>
            <div className="space-y-2 overflow-y-auto max-h-[500px] pr-0.5 flex-1">
              {unmarkedRows.length === 0 ? (
                <div className="h-28 flex items-center justify-center text-xs text-text-muted text-center px-2">
                  Everyone is marked
                </div>
              ) : (
                unmarkedRows.map((s) => (
                  <StudentCard key={s.id} student={s} tone="slate" onInspect={onInspect} />
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StudentCard({
  student,
  tone,
  onInspect,
}: {
  student: AttendanceStudentRow;
  tone: "emerald" | "orange" | "indigo" | "slate";
  onInspect?: (s: AttendanceStudentRow) => void;
}) {
  const rollLabel = student.roll || student.uniqueId || displayId(student.id, "Student");
  const metaLabel =
    student.year != null && student.section
      ? `Y${student.year} · Sec ${student.section}`
      : student.subject || student.department || "Class section";

  const badgeBg = {
    emerald: "bg-action-success/10 text-action-success border-action-success/25",
    orange: "bg-action-warning/10 text-action-warning border-action-warning/25",
    indigo: "bg-action-info/10 text-action-info border-action-info/25",
    slate: "bg-bg-elevated text-text-secondary border-border",
  }[tone];

  return (
    <button
      type="button"
      onClick={() => onInspect?.(student)}
      className="w-full text-left bg-bg-surface rounded-xl p-3 border border-border hover:border-border-strong hover:shadow-sm transition flex items-center justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-full bg-bg-elevated border border-border text-text-secondary flex items-center justify-center shrink-0 font-semibold text-xs">
          {student.name ? student.name.slice(0, 2).toUpperCase() : <User className="w-3.5 h-3.5" />}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-text-primary truncate">{student.name}</div>
          <div className="text-[11px] font-mono text-text-muted truncate">{rollLabel}</div>
        </div>
      </div>
      <div className="flex flex-col items-end gap-0.5 shrink-0">
        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badgeBg}`}>
          {metaLabel}
        </span>
        {student.attendanceRate != null && (
          <span
            className={`text-[10px] font-semibold ${
              student.attendanceRate < 75 ? "text-action-danger" : "text-action-success"
            }`}
            title="30-day attendance rate"
          >
            {student.attendanceRate}%
          </span>
        )}
      </div>
    </button>
  );
}
