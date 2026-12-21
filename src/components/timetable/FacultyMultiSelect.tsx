"use client";

import { ArrowUp, X } from "lucide-react";
import type { FacultyRosterRow } from "./types";

/**
 * FacultyMultiSelect — lead + co-instructor picker backed by the live faculty
 * roster (`GET /api/admin/timetable/allocate`). First selected faculty is the
 * lead; everyone after is a co-instructor. Any selected co-instructor can be
 * promoted to lead, so co-faculty management is fully editable.
 */
export function FacultyMultiSelect({
  selected,
  roster,
  onChange,
  disabled,
}: {
  selected: string[];
  roster: FacultyRosterRow[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const nameOf = (id: string): string => {
    const hit = roster.find((r) => r.id === id);
    return hit?.name || hit?.email || id.slice(0, 8);
  };
  const available = roster.filter((r) => !selected.includes(r.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {selected.length === 0 ? (
          <span className="text-xs text-text-muted">No faculty assigned yet</span>
        ) : (
          selected.map((id, index) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[11px] text-text-primary"
            >
              <span className="font-semibold">{nameOf(id)}</span>
              <span className="text-[9px] uppercase tracking-wide text-text-muted">
                {index === 0 ? "lead" : "co"}
              </span>
              {index > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange([id, ...selected.filter((x) => x !== id)])}
                  title="Make lead faculty"
                  aria-label={`Make ${nameOf(id)} lead faculty`}
                  className="text-text-muted hover:text-action-primary disabled:opacity-40"
                >
                  <ArrowUp className="size-3" aria-hidden />
                </button>
              )}
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(selected.filter((x) => x !== id))}
                title="Remove faculty"
                aria-label={`Remove ${nameOf(id)}`}
                className="text-text-muted hover:text-action-danger disabled:opacity-40"
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))
        )}
      </div>

      {roster.length === 0 ? (
        <div className="text-[11px] text-text-muted">
          Faculty roster not loaded — refresh or check department faculty records.
        </div>
      ) : available.length === 0 ? (
        <div className="text-[11px] text-text-muted">All roster faculty are already assigned.</div>
      ) : (
        <select
          value=""
          disabled={disabled}
          aria-label="Add faculty to allocation"
          onChange={(e) => {
            const id = e.target.value;
            if (id) onChange([...selected, id]);
          }}
          className="min-h-9 w-full rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text-primary disabled:opacity-50"
        >
          <option value="">Add faculty (becomes lead if first)…</option>
          {available.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name || f.email || f.id.slice(0, 8)}
              {f.email && f.name ? ` · ${f.email}` : ""}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
