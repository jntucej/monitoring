"use client";

/**
 * FacultyFocusContext — the "which of my classes/subjects am I looking at"
 * single-context layer for the faculty dashboard.
 *
 * The dashboard is one-context-at-a-time: a ClassFocusSwitcher above the
 * command strip picks a class + subject, and every focused widget
 * (NextTopicCard, StudentInterestsCard, StudyMaterialsCard, the "today"
 * session list) narrows to it.
 *
 * This context is the ONLY state the switcher writes; widgets read it. No
 * widget owns its own focus, so the switcher never remounts them. The
 * default focus is the first class from /api/faculty/state scope (or
 * subjectCodes), so the dashboard is never empty on load.
 */

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export interface FacultyFocus {
  /** Currently focused class id (null = "all my classes" aggregate). */
  focusClassId: string | null;
  /** Currently focused subject code within that class (null = all subjects). */
  focusSubject: string | null;
  /** All (class, subject) pairs the caller teaches, for the switcher. */
  focusOptions: Array<{ classId: string; className: string; subjects: string[] }>;
  /** Flat subject codes across all classes (for the "all subjects" view). */
  subjectCodes: string[];
  setFocus: (classId: string | null, subject?: string | null) => void;
  setSubject: (subject: string | null) => void;
}

const FocusCtx = createContext<FacultyFocus | null>(null);

export function FacultyFocusProvider({
  focusOptions,
  subjectCodes,
  children,
}: {
  focusOptions: Array<{ classId: string; className: string; subjects: string[] }>;
  subjectCodes: string[];
  children: ReactNode;
}) {
  // Default to the first option so the dashboard has a concrete context.
  const [focusClassId, setFocusClassId] = useState<string | null>(focusOptions[0]?.classId ?? null);
  const [focusSubject, setFocusSubject] = useState<string | null>(focusOptions[0]?.subjects?.[0] ?? null);

  const setFocus = useCallback((classId: string | null, subject?: string | null) => {
    setFocusClassId(classId);
    setFocusSubject(subject ?? null);
  }, []);

  const setSubject = useCallback((subject: string | null) => {
    setFocusSubject(subject);
  }, []);

  const value = useMemo<FacultyFocus>(
    () => ({ focusClassId, focusSubject, focusOptions, subjectCodes, setFocus, setSubject }),
    [focusClassId, focusSubject, focusOptions, subjectCodes, setFocus, setSubject],
  );

  return <FocusCtx.Provider value={value}>{children}</FocusCtx.Provider>;
}

export function useFacultyFocus() {
  const ctx = useContext(FocusCtx);
  if (!ctx) {
    // Graceful fallback outside the provider (e.g. a widget rendered in a test):
    // "all" focus with no options, so consumers degrade instead of crashing.
    return {
      focusClassId: null,
      focusSubject: null,
      focusOptions: [],
      subjectCodes: [],
      setFocus: () => {},
      setSubject: () => {},
    };
  }
  return ctx;
}
