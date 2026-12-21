"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, Check, X } from "lucide-react";
import type {
  AllocationView,
  EntryView,
  RoomOption,
  SectionOption,
  TemplateView,
} from "./types";
import {
  buildAllocationMap,
  buildSectionMap,
  maxSpanFrom,
  nonBreakSlots,
} from "./timetable-model";

export interface EntryMutationPayload {
  sectionId: string;
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods: number;
  allocationId: string;
  roomCode: string;
}

export interface SlotDraftInitial {
  dayOfWeek: string;
  startPeriod: number;
  spanPeriods?: number;
  allocationId?: string;
  roomCode?: string;
  sectionId?: string;
}

/**
 * SlotScheduleForm — creates or edits one timetable entry. Days, period
 * options, span ceilings and break boundaries are all derived from the live
 * template (`slots` + `workingDays`), so the form can never offer a span that
 * crosses the lunchbreak and the server's linter receives the same bounds.
 */
export function SlotScheduleForm({
  template,
  allocations,
  sections,
  rooms,
  dayOptions,
  initial,
  editing,
  busy,
  onSubmit,
  onCancel,
}: {
  template: TemplateView | null;
  allocations: AllocationView[];
  sections: SectionOption[];
  rooms: RoomOption[];
  dayOptions: string[];
  initial: SlotDraftInitial;
  editing: EntryView | null;
  busy: boolean;
  onSubmit: (payload: EntryMutationPayload, editingId: string | null) => Promise<boolean>;
  onCancel: () => void;
}) {
  const allocById = useMemo(() => buildAllocationMap(allocations), [allocations]);
  const sectionById = useMemo(() => buildSectionMap(sections), [sections]);
  const allSlots = useMemo(
    () => [...(template?.slots ?? [])].sort((a, b) => a.period - b.period),
    [template],
  );
  const periodSlots = useMemo(() => nonBreakSlots(allSlots), [allSlots]);

  const [allocationId, setAllocationId] = useState(
    editing?.allocationId ?? initial.allocationId ?? "",
  );
  const [sectionId, setSectionId] = useState(editing?.sectionId ?? initial.sectionId ?? "");
  const [dayOfWeek, setDayOfWeek] = useState(
    editing?.dayOfWeek ?? initial.dayOfWeek ?? dayOptions[0] ?? "",
  );
  const [startPeriod, setStartPeriod] = useState<number>(
    editing?.startPeriod ?? initial.startPeriod,
  );
  const [spanPeriods, setSpanPeriods] = useState<number>(
    editing?.spanPeriods ?? initial.spanPeriods ?? 1,
  );
  const [roomCode, setRoomCode] = useState(editing?.roomCode ?? initial.roomCode ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const days = useMemo(() => {
    const list = [...dayOptions];
    if (dayOfWeek && !list.some((d) => d.toLowerCase() === dayOfWeek.toLowerCase())) {
      list.push(dayOfWeek);
    }
    return list;
  }, [dayOptions, dayOfWeek]);

  const periodOptions = useMemo(() => {
    const list = periodSlots.map((s) => ({
      period: s.period,
      label: `${s.label || `Period ${s.period}`}`,
    }));
    if (startPeriod > 0 && !list.some((p) => p.period === startPeriod)) {
      list.push({ period: startPeriod, label: `Period ${startPeriod}` });
      list.sort((a, b) => a.period - b.period);
    }
    return list;
  }, [periodSlots, startPeriod]);

  const maxSpan = useMemo(
    () => maxSpanFrom(allSlots, startPeriod),
    [allSlots, startPeriod],
  );

  const spanOptions = useMemo(() => {
    const max = Math.max(maxSpan, 1);
    return Array.from({ length: max }, (_, i) => i + 1);
  }, [maxSpan]);

  const sectionOptions = useMemo(() => {
    const list = [...sections];
    if (sectionId && !list.some((s) => s.id === sectionId)) {
      list.push({
        id: sectionId,
        code: `${sectionId.slice(0, 8)} (unlisted)`,
        departmentId: "",
      });
    }
    return list;
  }, [sections, sectionId]);

  const roomCodes = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const r of rooms) {
      if (r.code && !seen.has(r.code)) {
        seen.add(r.code);
        out.push(r.code);
      }
    }
    for (const a of allocations) {
      if (a.defaultRoomCode && !seen.has(a.defaultRoomCode)) {
        seen.add(a.defaultRoomCode);
        out.push(a.defaultRoomCode);
      }
    }
    return out;
  }, [rooms, allocations]);

  const selectedAllocation = allocById.get(allocationId) ?? null;

  function handleAllocationChange(nextId: string) {
    setAllocationId(nextId);
    const alloc = allocById.get(nextId);
    if (!alloc) return;
    setSectionId(alloc.sectionId);
    if (!roomCode.trim() && alloc.defaultRoomCode) setRoomCode(alloc.defaultRoomCode);
    const ceiling = maxSpanFrom(allSlots, startPeriod);
    if (ceiling > 0) {
      setSpanPeriods((prev) => Math.min(Math.max(prev || 1, 1), ceiling));
    }
  }

  function handleStartPeriodChange(nextPeriod: number) {
    setStartPeriod(nextPeriod);
    const ceiling = maxSpanFrom(allSlots, nextPeriod);
    if (ceiling > 0) {
      setSpanPeriods((prev) => Math.min(Math.max(prev || 1, 1), ceiling));
    } else {
      setSpanPeriods(1);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!template) {
      setFormError("No timetable template loaded.");
      return;
    }
    if (!allocationId) {
      setFormError("Pick the subject allocation this slot teaches.");
      return;
    }
    if (!sectionId) {
      setFormError("Pick the section this slot belongs to.");
      return;
    }
    if (!dayOfWeek) {
      setFormError("Pick a working day from the template.");
      return;
    }
    if (!periodOptions.some((p) => p.period === startPeriod)) {
      setFormError("Pick a valid period from the template.");
      return;
    }
    if (maxSpan === 0 || periodSlots.every((s) => s.period !== startPeriod)) {
      setFormError(
        "The selected period is a break slot or outside the template's configured periods.",
      );
      return;
    }
    if (!Number.isFinite(spanPeriods) || spanPeriods < 1) {
      setFormError("Span must be at least 1 period.");
      return;
    }
    if (spanPeriods > maxSpan) {
      setFormError(
        `From P${startPeriod} a slot can span at most ${maxSpan} period${
          maxSpan === 1 ? "" : "s"
        } before the template break/end.`,
      );
      return;
    }
    if (!roomCode.trim()) {
      setFormError("Pick or type a room / lab code.");
      return;
    }

    const payload: EntryMutationPayload = {
      sectionId,
      dayOfWeek,
      startPeriod,
      spanPeriods,
      allocationId,
      roomCode: roomCode.trim(),
    };
    await onSubmit(payload, editing?.id ?? null);
  }

  const labelClass = "mb-1 block text-xs font-semibold text-text-secondary";
  const fieldClass =
    "min-h-9 w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:opacity-50";

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-action-primary/30 bg-bg-surface p-4"
      aria-label={editing ? "Edit timetable slot" : "Schedule timetable slot"}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-text-primary">
            <CalendarPlus className="size-4 text-action-primary" aria-hidden />
            {editing ? "Edit slot" : "Schedule slot"}
          </h3>
          <p className="mt-0.5 text-[11px] text-text-muted">
            {template
              ? `Template ${template.code || template.id.slice(0, 8)} · ${
                  dayOfWeek || "—"
                } P${startPeriod} · max span ${Math.max(maxSpan, 0)} period${
                  maxSpan === 1 ? "" : "s"
                } before break/end`
              : "No template loaded"}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close slot form"
          className="rounded-lg p-1 text-text-muted hover:bg-bg-elevated hover:text-text-primary"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block sm:col-span-2 lg:col-span-1">
          <span className={labelClass}>Subject allocation</span>
          <select
            required
            value={allocationId}
            onChange={(e) => handleAllocationChange(e.target.value)}
            disabled={busy}
            className={fieldClass}
          >
            <option value="">Pick an allocation…</option>
            {allocations.map((a) => {
              const code = sectionById.get(a.sectionId)?.code ?? a.sectionId.slice(0, 8);
              return (
                <option key={a.id} value={a.id}>
                  {code} · {a.sNo ? `${a.sNo}. ` : ""}
                  {a.shortForm || a.courseCode} — {a.subjectName}
                </option>
              );
            })}
          </select>
        </label>

        <label className="block">
          <span className={labelClass}>Section</span>
          <select
            required
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
            disabled={busy}
            className={fieldClass}
          >
            <option value="">Pick a section…</option>
            {sectionOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={labelClass}>Day (from template working days)</span>
          <select
            required
            value={dayOfWeek}
            onChange={(e) => setDayOfWeek(e.target.value)}
            disabled={busy}
            className={fieldClass}
          >
            <option value="">Pick a day…</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={labelClass}>Start period (from template slots)</span>
          <select
            required
            value={startPeriod}
            onChange={(e) => handleStartPeriodChange(Number(e.target.value))}
            disabled={busy}
            className={fieldClass}
          >
            {periodOptions.map((p) => (
              <option key={p.period} value={p.period}>
                P{p.period} · {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={labelClass}>Span (consecutive periods)</span>
          <select
            value={spanPeriods}
            onChange={(e) => setSpanPeriods(Number(e.target.value))}
            disabled={busy || maxSpan === 0}
            className={fieldClass}
          >
            {spanOptions.map((span) => (
              <option key={span} value={span}>
                {span} period{span === 1 ? "" : "s"}
                {span > 1 ? ` · P${startPeriod}–P${startPeriod + span - 1}` : ""}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={labelClass}>Room / Lab</span>
          <input
            required
            list="tt-room-options"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            disabled={busy}
            placeholder="Pick or type a room code"
            className={fieldClass}
          />
          <datalist id="tt-room-options">
            {rooms.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} · {r.category}
              </option>
            ))}
            {roomCodes
              .filter((code) => !rooms.some((r) => r.code === code))
              .map((code) => (
                <option key={code} value={code} />
              ))}
          </datalist>
        </label>
      </div>

      {selectedAllocation && (
        <p className="text-[11px] text-text-muted">
          Lead faculty:{" "}
          <span className="font-semibold text-text-secondary">
            {selectedAllocation.facultyIds.length > 0
              ? `${selectedAllocation.facultyIds.length} assigned (${
                  selectedAllocation.facultyIds.length > 1 ? "lead + co-instructors" : "solo"
                })`
              : "unassigned — allocate faculty in the Allocate tab"}
          </span>{" "}
          · default span {selectedAllocation.defaultSpan} · target{" "}
          {selectedAllocation.targetPeriods} periods/week
        </p>
      )}

      {maxSpan === 0 && (
        <div
          role="alert"
          className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger"
        >
          The selected start period is a break slot (or outside the template). Pick a teaching
          period — spans can never cross the template break boundary.
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger"
        >
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
        >
          <X className="size-3.5" aria-hidden /> Cancel
        </button>
        <button
          type="submit"
          disabled={busy || maxSpan === 0}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Check className="size-3.5" aria-hidden />
          {busy ? "Saving…" : editing ? "Save changes" : "Schedule slot"}
        </button>
      </div>
    </form>
  );
}
