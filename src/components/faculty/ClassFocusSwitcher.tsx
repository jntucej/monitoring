"use client";

/**
 * ClassFocusSwitcher — "which of my classes/subjects am I looking at".
 *
 * A compact segmented control above the dashboard command strip. Each
 * segment is one of the faculty's assigned classes (from /api/faculty/my-classes
 * via the FacultyFocusProvider). Selecting a class auto-selects its first
 * subject; a secondary subject pill row appears for classes that have
 * multiple subjects (the "multiple subjects × multiple classes" reality).
 *
 * The switcher is the single writer into FacultyFocusContext; widgets read
 * it and narrow to the focused class + subject. An "All" segment resets to
 * the aggregate view.
 */

import { useFacultyFocus } from "./FacultyFocusContext";
import { cn } from "@/lib/utils";
import { Layers, Check } from "lucide-react";

export function ClassFocusSwitcher() {
  const { focusOptions, focusClassId, focusSubject, subjectCodes, setFocus, setSubject } = useFacultyFocus();

  // No options → the provider returned an empty scope. Render a quiet hint
  // rather than a broken control; the dashboard widgets degrade to "all".
  if (focusOptions.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-surface-300 px-3 py-2 text-xs text-text-secondary dark:border-surface-700">
        <Layers className="h-3.5 w-3.5" />
        No class focus available — showing all of your classes.
      </div>
    );
  }

  const activeOption = focusOptions.find((o) => o.classId === focusClassId) ?? null;
  const activeSubjects = activeOption?.subjects ?? subjectCodes;

  return (
    <div className="flex flex-col gap-2">
      {/* Class segment row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFocus(null, null)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
            focusClassId === null
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              : "bg-surface-200 text-text-secondary hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700",
          )}
        >
          All
        </button>
        {focusOptions.map((opt) => {
          const active = opt.classId === focusClassId;
          return (
            <button
              key={opt.classId}
              type="button"
              onClick={() => setFocus(opt.classId, opt.subjects?.[0] ?? null)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "bg-surface-200 text-text-secondary hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700",
              )}
            >
              {opt.className || opt.classId}
              {opt.subjects?.length > 1 && (
                <span className="rounded-full bg-white/20 px-1.5 text-[10px] tabular-nums">{opt.subjects.length}</span>
              )}
              {active && <Check className="h-3 w-3" />}
            </button>
          );
        })}
      </div>

      {/* Subject pill row (only when the focused class has >1 subject) */}
      {focusClassId && activeSubjects.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wide text-text-secondary">Subject</span>
          <button
            type="button"
            onClick={() => setSubject(null)}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
              focusSubject === null
                ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                : "bg-surface-200 text-text-secondary hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700",
            )}
          >
            All
          </button>
          {activeSubjects.map((s) => {
            const active = s === focusSubject;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setSubject(s)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-mono font-medium transition-colors",
                  active
                    ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                    : "bg-surface-200 text-text-secondary hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700",
                )}
              >
                {s}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
