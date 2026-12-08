"use client";

/**
 * useMyClassesFocus — the data source for the FacultyFocusProvider.
 *
 * Fetches /api/faculty/my-classes (the union of the faculty's own
 * class_teacher + subject_faculty assignments) and reshapes it into the
 * `focusOptions` the switcher + focused widgets consume. Each class carries
 * its `subjectCodes` (the "multiple subjects × multiple classes" model).
 *
 * Returns `null` while loading so the provider can default to "all" until
 * the scope resolves — the dashboard is never empty on load, and the
 * switcher shows a quiet "no class focus" hint when the scope is empty.
 */

import { useApiResource } from "@/hooks/useApiResource";

interface MyClass {
  id: string;
  year: number;
  section: string;
  name: string | null;
  subjectCodes?: string[];
  departmentId?: string;
  roomNumber?: string | null;
}
interface MyClassResp {
  success: boolean;
  /**
   * The route returns `ok(array)` → `{ success, data: MyClass[] }`.
   * Older consumers expected `{ data: { classes } }`, so accept both shapes.
   */
  data: MyClass[] | { classes: MyClass[] };
}

export interface FocusOption {
  classId: string;
  className: string;
  subjects: string[];
  room: string | null;
}

export function useMyClassesFocus() {
  const { data, loading } = useApiResource<MyClassResp>("/api/faculty/my-classes", { ttlMs: 60_000 });

  const raw = data?.data;
  const classes: MyClass[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.classes)
      ? raw.classes
      : [];

  const focusOptions = classes.map((c) => ({
    classId: c.id,
    className: c.name ?? `Class ${c.year}-${c.section}`,
    subjects: c.subjectCodes ?? [],
    room: c.roomNumber ?? null,
  }));

  const subjectCodes = Array.from(new Set(focusOptions.flatMap((o) => o.subjects))).sort();

  return { focusOptions, subjectCodes, loading };
}
