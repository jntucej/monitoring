"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronRight,
  DoorOpen,
  Plus,
  Users,
} from "lucide-react";
import type {
  AllocationView,
  EntryView,
  SectionOption,
  SlotDef,
  TemplateView,
} from "./types";
import {
  buildAllocationMap,
  buildSectionMap,
  categoryChipClass,
  subjectAccent,
} from "./timetable-model";
import { EntryDetailPanel } from "./EntryDetailPanel";

/**
 * WeeklyGrid — the dynamic, zero-hardcoded weekly timetable matrix.
 *
 * Rows come from the template's `working_days`; columns come from
 * `slots_json`. Break/lunch slots render as ONE vertically merged cell
 * (`rowSpan = workingDays.length`) so the LUNCH BREAK column is a true
 * structural column, not a hardcoded label. Multi-period labs/lectures are
 * rendered with `colSpan = spanPeriods` (clamped at a break if the kernel
 * linter flags a crossing span). Nothing about days, periods or breaks is
 * declared in this component.
 */
export function WeeklyGrid({
  template,
  allocations,
  entries,
  sections,
  facultyNames,
  highlightFacultyId,
  canManage,
  busy,
  onAddSlotAt,
  onEditEntry,
  onDeleteEntry,
  onToggleStatus,
}: {
  template: TemplateView | null;
  allocations: AllocationView[];
  entries: EntryView[];
  sections: SectionOption[];
  facultyNames: Map<string, string>;
  highlightFacultyId: string | null;
  canManage: boolean;
  busy: boolean;
  onAddSlotAt: (day: string, startPeriod: number) => void;
  onEditEntry: (entry: EntryView) => void;
  onDeleteEntry: (entry: EntryView) => void;
  onToggleStatus: (entry: EntryView) => void;
}) {
  const allocById = useMemo(() => buildAllocationMap(allocations), [allocations]);
  const sectionById = useMemo(() => buildSectionMap(sections), [sections]);
  const [sectionFilter, setSectionFilter] = useState<string>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const slots = useMemo(
    () => (template ? [...template.slots].sort((a, b) => a.period - b.period) : []),
    [template],
  );

  const days = useMemo(() => {
    if (template && template.workingDays.length > 0) return template.workingDays;
    const seen = new Set<string>();
    const out: string[] = [];
    for (const e of entries) {
      if (e.dayOfWeek && !seen.has(e.dayOfWeek)) {
        seen.add(e.dayOfWeek);
        out.push(e.dayOfWeek);
      }
    }
    return out;
  }, [template, entries]);

  const sectionOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sections) map.set(s.id, s.code);
    for (const a of allocations) {
      if (a.sectionId && !map.has(a.sectionId)) map.set(a.sectionId, a.sectionId.slice(0, 8));
    }
    return [...map.entries()].map(([id, code]) => ({ id, code }));
  }, [sections, allocations]);

  const visibleEntries = useMemo(
    () => (sectionFilter === "ALL" ? entries : entries.filter((e) => e.sectionId === sectionFilter)),
    [entries, sectionFilter],
  );

  const placedByDay = useMemo(() => {
    const periodSet = new Set(slots.filter((s) => !s.isBreak).map((s) => s.period));
    const map = new Map<string, Map<number, EntryView>>();
    for (const e of visibleEntries) {
      if (!periodSet.has(e.startPeriod)) continue;
      const forDay = map.get(e.dayOfWeek) ?? new Map<number, EntryView>();
      forDay.set(e.startPeriod, e);
      map.set(e.dayOfWeek, forDay);
    }
    return map;
  }, [visibleEntries, slots]);

  const selectedEntry = useMemo(
    () => (selectedId ? entries.find((e) => e.id === selectedId) ?? null : null),
    [entries, selectedId],
  );

  if (!template) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center">
        <CalendarDays className="mx-auto mb-2 size-7 text-text-muted" aria-hidden />
        <div className="text-sm font-semibold text-text-primary">No timetable template</div>
        <p className="mx-auto mt-1 max-w-md text-xs text-text-muted">
          The studio renders every day, period and break boundary from the active
          template. Create a template (or ask your HOD / timetable owner to publish one)
          and the weekly grid will build itself here.
        </p>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center">
        <AlertTriangle className="mx-auto mb-2 size-7 text-amber-500" aria-hidden />
        <div className="text-sm font-semibold text-text-primary">Template has no period slots</div>
        <p className="mt-1 text-xs text-text-muted">
          Add slot definitions to <span className="font-mono">{template.code || template.id}</span> so the
          grid can render its period columns.
        </p>
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-8 text-center">
        <AlertTriangle className="mx-auto mb-2 size-7 text-amber-500" aria-hidden />
        <div className="text-sm font-semibold text-text-primary">Template has no working days</div>
        <p className="mt-1 text-xs text-text-muted">
          Configure working days on <span className="font-mono">{template.code || template.id}</span> to
          populate the timetable rows.
        </p>
      </div>
    );
  }

  const unplacedCount = visibleEntries.filter(
    (e) => !slots.some((s) => !s.isBreak && s.period === e.startPeriod),
  ).length;

  const highlightedName = highlightFacultyId
    ? facultyNames.get(highlightFacultyId) ?? highlightFacultyId.slice(0, 8)
    : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-bg-surface px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
          <CalendarDays className="size-4 text-action-primary" aria-hidden />
          Weekly matrix
          <span className="font-normal text-text-muted">
            · {days.length} day{days.length === 1 ? "" : "s"} × {slots.filter((s) => !s.isBreak).length} period
            {slots.filter((s) => !s.isBreak).length === 1 ? "" : "s"}
          </span>
        </div>

        {sectionOptions.length > 1 && (
          <label className="ml-auto flex items-center gap-1.5 text-[11px] text-text-muted">
            Section
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="min-h-9 rounded-lg border border-border bg-bg-elevated px-2 text-xs text-text-primary"
            >
              <option value="ALL">All sections</option>
              {sectionOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
          </label>
        )}

        {highlightedName && (
          <span
            className={
              "inline-flex items-center gap-1 rounded-full border border-action-primary/30 bg-action-primary/10 px-2 py-0.5 text-[11px] font-semibold text-action-primary " +
              (sectionOptions.length > 1 ? "" : "ml-auto")
            }
          >
            Highlighting {highlightedName}
          </span>
        )}

        {unplacedCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="size-3" aria-hidden /> {unplacedCount} slot(s) outside configured periods
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-bg-surface">
        <table
          className="w-full border-separate border-spacing-0 text-left text-xs"
          style={{ minWidth: `${140 + slots.length * 140}px` }}
        >
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-[110px] border-b border-r border-border bg-bg-elevated px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
              >
                Day / Period
              </th>
              {slots.map((slot) => (
                <th
                  key={slot.period}
                  scope="col"
                  className={
                    "min-w-[132px] border-b border-r border-border px-2 py-2 align-bottom last:border-r-0 " +
                    (slot.isBreak
                      ? "w-9 min-w-[44px] max-w-[56px] bg-bg-elevated text-center"
                      : "bg-bg-elevated")
                  }
                >
                  {slot.isBreak ? (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                      Break
                    </span>
                  ) : (
                    <>
                      <div className="text-[11px] font-bold text-text-primary">P{slot.period}</div>
                      {slot.label && (
                        <div className="text-[10px] font-normal text-text-muted">{slot.label}</div>
                      )}
                    </>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day, dayIndex) => {
              const placed = placedByDay.get(day) ?? new Map<number, EntryView>();
              const covered = new Set<number>();
              return (
                <tr key={day} className="align-top">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b border-r border-border bg-bg-surface px-3 py-3 text-xs font-semibold text-text-primary"
                  >
                    {day}
                  </th>

                  {slots.map((slot) => {
                    if (slot.isBreak) {
                      // One vertically-merged LUNCH/BREAK cell spans every working day.
                      if (dayIndex !== 0) return null;
                      return (
                        <td
                          key={`break-${slot.period}`}
                          rowSpan={days.length}
                          className="border-b border-r border-border bg-bg-elevated/70 px-1 py-2 text-center align-middle"
                        >
                          <span
                            className="inline-block text-[10px] font-bold uppercase tracking-[0.18em] text-text-muted"
                            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                          >
                            {slot.label || "BREAK"}
                          </span>
                          <div className="mt-1 text-[9px] font-semibold text-text-muted/80">P{slot.period}</div>
                        </td>
                      );
                    }

                    const period = slot.period;
                    if (covered.has(period)) return null;

                    const entry = placed.get(period);
                    if (!entry) {
                      return (
                        <td
                          key={period}
                          className="group border-b border-r border-border p-1.5 align-top last:border-r-0"
                        >
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() => onAddSlotAt(day, period)}
                              disabled={busy}
                              aria-label={`Add slot on ${day} P${period}`}
                              className="flex h-full min-h-[64px] w-full items-center justify-center rounded-lg border border-dashed border-transparent text-transparent transition-colors hover:border-border hover:bg-bg-elevated hover:text-text-muted disabled:opacity-40"
                            >
                              <Plus className="size-4" aria-hidden />
                            </button>
                          ) : (
                            <div className="min-h-[64px]" aria-hidden />
                          )}
                        </td>
                      );
                    }

                    const allocation = allocById.get(entry.allocationId);
                    const span = visualSpan(slots, entry.startPeriod, entry.spanPeriods);
                    for (let k = 1; k < span; k++) covered.add(entry.startPeriod + k);
                    const clipped = span < entry.spanPeriods;

                    const facultyIds = allocation?.facultyIds ?? [];
                    const leadId = facultyIds[0];
                    const coCount = Math.max(facultyIds.length - 1, 0);
                    const leadName = leadId
                      ? facultyNames.get(leadId) ?? leadId.slice(0, 6)
                      : "Unassigned";
                    const matchesHighlight = !highlightFacultyId || facultyIds.includes(highlightFacultyId);
                    const accent = subjectAccent(allocation?.courseCode || allocation?.shortForm || entry.id);
                    const sectionCode = sectionById.get(entry.sectionId)?.code ?? entry.sectionId.slice(0, 6);

                    return (
                      <td
                        key={period}
                        colSpan={span}
                        className="border-b border-r border-border p-1.5 align-top last:border-r-0"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId((prev) => (prev === entry.id ? null : entry.id))}
                          aria-label={`${allocation?.shortForm ?? "Slot"} ${entry.dayOfWeek} P${entry.startPeriod}`}
                          className={
                            "relative w-full overflow-hidden rounded-lg border bg-bg-surface p-2 text-left shadow-sm transition-all hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary " +
                            (matchesHighlight ? "opacity-100" : "opacity-30 saturate-50") +
                            (selectedId === entry.id ? " ring-2 ring-action-primary" : "") +
                            (entry.status === "DRAFT"
                              ? " border-dashed border-border"
                              : " border-border")
                          }
                        >
                          <span
                            className={`absolute inset-y-0 left-0 w-1 ${accent.bar}`}
                            aria-hidden
                          />
                          <div className="flex items-start justify-between gap-1 pl-1.5">
                            <span className="truncate text-xs font-bold text-text-primary">
                              {allocation?.shortForm || "—"}
                            </span>
                            <span
                              className={`shrink-0 rounded border px-1 py-px text-[9px] font-semibold uppercase ${categoryChipClass(
                                allocation?.category ?? "",
                              )}`}
                            >
                              {allocation?.category || "—"}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate pl-1.5 text-[11px] text-text-secondary">
                            {allocation?.subjectName || "Unknown allocation"}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-text-primary">
                              <DoorOpen className="size-3 text-text-muted" aria-hidden />
                              {entry.roomCode || allocation?.defaultRoomCode || "TBA"}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-md bg-bg-elevated px-1.5 py-0.5 text-[10px] text-text-secondary">
                              <Users className="size-3 text-text-muted" aria-hidden />
                              <span className="max-w-[86px] truncate">{leadName}</span>
                              {coCount > 0 && (
                                <span className="rounded bg-action-primary/10 px-1 font-semibold text-action-primary">
                                  +{coCount}
                                </span>
                              )}
                            </span>
                            {span > 1 && (
                              <span className="rounded-md bg-action-info/10 px-1.5 py-0.5 text-[10px] font-semibold text-action-info">
                                P{entry.startPeriod}–P{entry.startPeriod + entry.spanPeriods - 1}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 pl-1.5 text-[10px] text-text-muted">
                            <span>{sectionCode}</span>
                            <span aria-hidden>·</span>
                            <span
                              className={
                                entry.status === "PUBLISHED"
                                  ? "font-semibold text-action-success"
                                  : "font-semibold text-amber-700 dark:text-amber-300"
                              }
                            >
                              {entry.status}
                            </span>
                            {clipped && (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-action-danger">
                                <AlertTriangle className="size-3" aria-hidden /> span crosses break
                              </span>
                            )}
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[10px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm border border-dashed border-border" /> DRAFT
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-action-success/70" /> PUBLISHED
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-1 rounded-sm bg-sky-500" /> subject accent
        </span>
        <span className="ml-auto inline-flex items-center gap-1">
          <ChevronRight className="size-3" aria-hidden />
          Click any slot for details{canManage ? " · edit, publish or remove" : ""}
        </span>
      </div>

      {selectedEntry && (
        <EntryDetailPanel
          entry={selectedEntry}
          allocation={allocById.get(selectedEntry.allocationId) ?? null}
          sectionCode={sectionById.get(selectedEntry.sectionId)?.code ?? selectedEntry.sectionId.slice(0, 8)}
          facultyNames={facultyNames}
          canManage={canManage}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onEdit={(en) => {
            onEditEntry(en);
            setSelectedId(null);
          }}
          onToggleStatus={onToggleStatus}
          onDelete={(en) => {
            onDeleteEntry(en);
            setSelectedId(null);
          }}
        />
      )}
    </div>
  );
}

/** Number of columns visually covered by an entry, stopping at a break/end. */
function visualSpan(slots: SlotDef[], startPeriod: number, requestedSpan: number): number {
  const ordered = [...slots].sort((a, b) => a.period - b.period);
  const startIdx = ordered.findIndex((s) => s.period === startPeriod);
  if (startIdx < 0) return 1;
  let count = 0;
  for (let i = startIdx; i < ordered.length && count < Math.max(requestedSpan, 1); i++) {
    if (ordered[i].isBreak) break;
    count += 1;
  }
  return Math.max(count, 1);
}
