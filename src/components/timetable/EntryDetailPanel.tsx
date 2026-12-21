"use client";

import { ArrowUpRight, Pencil, Trash2, X } from "lucide-react";
import type { AllocationView, EntryView } from "./types";
import { categoryChipClass, statusPillClass } from "./timetable-model";

/**
 * EntryDetailPanel — opens when a grid cell is selected. Read-only roles see
 * the full slot context; manage roles additionally get edit / publish-toggle /
 * delete actions (all routed through the clash-blocking atomic APIs).
 */
export function EntryDetailPanel({
  entry,
  allocation,
  sectionCode,
  facultyNames,
  canManage,
  busy,
  onClose,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  entry: EntryView;
  allocation: AllocationView | null;
  sectionCode: string;
  facultyNames: Map<string, string>;
  canManage: boolean;
  busy: boolean;
  onClose: () => void;
  onEdit: (entry: EntryView) => void;
  onToggleStatus: (entry: EntryView) => void;
  onDelete: (entry: EntryView) => void;
}) {
  const faculty = allocation?.facultyIds ?? [];
  const endPeriod = entry.startPeriod + entry.spanPeriods - 1;

  return (
    <section
      aria-label="Slot details"
      className="rounded-xl border border-border bg-bg-surface p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-text-primary">
              {allocation?.shortForm || "Slot"}
              {allocation?.subjectName ? (
                <span className="ml-1.5 text-xs font-normal text-text-muted">
                  {allocation.subjectName}
                </span>
              ) : null}
            </h3>
            {allocation?.category && (
              <span
                className={`rounded border px-1.5 py-px text-[10px] font-semibold uppercase ${categoryChipClass(
                  allocation.category,
                )}`}
              >
                {allocation.category}
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPillClass(entry.status)}`}
            >
              {entry.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            {entry.dayOfWeek} · P{entry.startPeriod}
            {endPeriod > entry.startPeriod ? `–P${endPeriod}` : ""} · {sectionCode}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close slot details"
          className="rounded-lg p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <Detail label="Course code" value={allocation?.courseCode || "—"} />
        <Detail label="Room" value={entry.roomCode || allocation?.defaultRoomCode || "TBA"} />
        <Detail label="Workload" value={allocation?.workloadLabel || "—"} />
        <Detail
          label="Target periods"
          value={allocation ? `${allocation.targetPeriods} / week` : "—"}
        />
      </dl>

      <div className="mt-3">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
          Faculty ({faculty.length})
        </div>
        {faculty.length === 0 ? (
          <div className="mt-1 text-xs text-amber-700 dark:text-amber-300">
            No faculty allocated — HOD must assign a lead or co-instructor.
          </div>
        ) : (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {faculty.map((id, index) => (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[11px] text-text-primary"
              >
                <span className="font-semibold">{facultyNames.get(id) ?? id.slice(0, 8)}</span>
                <span className="text-[9px] uppercase text-text-muted">
                  {index === 0 ? "lead" : "co"}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {allocation && allocation.targetPeriods > 0 && (
        <p className="mt-3 text-[11px] text-text-muted">
          This slot contributes{" "}
          <span className="font-semibold text-text-primary">{entry.spanPeriods}</span> period
          {entry.spanPeriods === 1 ? "" : "s"} toward the allocation&apos;s{" "}
          <span className="font-semibold text-text-primary">{allocation.targetPeriods}</span>-period
          weekly target.
        </p>
      )}

      {canManage && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => onEdit(entry)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-bg-surface disabled:opacity-50"
          >
            <Pencil className="size-3.5" aria-hidden /> Edit slot
          </button>
          <button
            type="button"
            onClick={() => onToggleStatus(entry)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <ArrowUpRight className="size-3.5" aria-hidden />
            {entry.status === "PUBLISHED" ? "Revert to DRAFT" : "Mark PUBLISHED"}
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry)}
            disabled={busy}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-1.5 text-xs font-semibold text-action-danger disabled:opacity-50"
          >
            <Trash2 className="size-3.5" aria-hidden /> Delete
          </button>
        </div>
      )}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="mt-0.5 truncate font-medium text-text-primary">{value}</dd>
    </div>
  );
}
