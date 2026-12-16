"use client";

/**
 * StudentPicker — a searchable modal to pick a student from a class roster,
 * then hand the selection back to the parent (which routes it into the page's
 * single EntityInspector). Pure presentational: the roster list is passed in
 * (already fetched by the parent), so opening the picker never re-mounts the
 * RoleResponsiveShell and selection never stacks a second overlay.
 */
import { useEffect, useMemo, useState } from "react";
import { Search, X, User } from "lucide-react";

export interface PickerStudent {
  id: string;
  name: string;
  roll: string;
  section?: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  students: PickerStudent[];
  onSelect: (s: PickerStudent) => void;
  title?: string;
}

export function StudentPicker({
  open,
  onClose,
  students,
  onSelect,
  title = "Select a student",
}: Props) {
  const [q, setQ] = useState("");

  // Esc closes; focus the search input on open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(needle) ||
        s.roll.toLowerCase().includes(needle),
    );
  }, [q, students]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full min-w-0 max-w-lg rounded-2xl border border-border bg-bg-surface p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-text-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-11 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="relative mb-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or roll…"
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
          />
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-4 text-center text-sm text-text-muted">
              No students found.
            </p>
          ) : (
            filtered.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onSelect(s);
                  setQ("");
                }}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <User className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                  <span className="truncate text-sm font-medium text-text-primary">
                    {s.name}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs text-text-muted">
                  {s.roll}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
