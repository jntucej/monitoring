// Stage 1 — Context: choose the import source (System A vs B/C lifecycle).
"use client";

import type { ReactElement } from "react";
import type { ImportSource } from "../shared/types";

const SOURCES: { id: ImportSource; title: string; desc: string; badge: string }[] = [
  {
    id: "academic-config",
    title: "Academic configuration",
    desc: "Regulations, courses, faculty assignments, and policy rules in one payload. No batch code; server re-validates and commits the whole payload.",
    badge: "System A · payload",
  },
  {
    id: "students",
    title: "Students",
    desc: "Staged CSV/JSON import with server-owned batch, idempotent commit, and duplicate/skip rules enforced server-side.",
    badge: "System C · staged",
  },
  {
    id: "staff",
    title: "Staff",
    desc: "Staged staff import with server-owned batch, ownership/expiry checks, and atomic commit.",
    badge: "System B · staged",
  },
];

export function ContextStep({ onSelect }: { onSelect: (s: ImportSource) => void }): ReactElement {
  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold text-foreground">What are you importing?</h2>
      <p className="text-sm text-text-muted">
        Choose a source. The workflow adapts to its native server contract; nothing is validated client-only.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {SOURCES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect(s.id)}
            className="flex flex-col items-start gap-2 rounded-xl border border-border bg-elevated p-4 text-left transition-colors hover:border-action-primary/50 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
          >
            <span className="rounded-full bg-action-primary/10 px-2 py-0.5 text-[11px] font-medium text-action-primary">
              {s.badge}
            </span>
            <span className="text-sm font-semibold text-foreground">{s.title}</span>
            <span className="text-xs text-text-muted">{s.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}