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
  const {
    focusOptions,
    focusClassId,
    focusSubject,
    subjectCodes,
    setFocus,
    setSubject,
  } = useFacultyFocus();

  // No options → the provider returned an empty scope. Render a quiet hint
  // rather than a broken control; the dashboard widgets degrade to "all".
  if (focusOptions.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-text-secondary">
        <Layers className="size-3.5" aria-hidden="true" />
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
          aria-pressed={focusClassId === null}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
            focusClassId === null
              ? "border-action-primary bg-action-primary text-white"
              : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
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
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                active
                  ? "border-action-primary bg-action-primary text-white"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
              )}
            >
              {opt.className || opt.classId}
              {opt.subjects?.length > 1 && (
                <span className="rounded-full bg-bg-surface/20 px-1.5 text-[10px] tabular-nums">
                  {opt.subjects.length}
                </span>
              )}
              {active && <Check className="size-3" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Subject pill row (only when the focused class has >1 subject) */}
      {focusClassId && activeSubjects.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            Subject
          </span>
          <button
            type="button"
            onClick={() => setSubject(null)}
            aria-pressed={focusSubject === null}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              focusSubject === null
                ? "border-action-primary bg-action-primary text-white"
                : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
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
                aria-pressed={active}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-3 font-mono text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                  active
                    ? "border-action-primary bg-action-primary text-white"
                    : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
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
