"use client";

import { useMemo, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type { ActiveTemplateOption } from "./types";
import { parseSlots, parseWorkingDays } from "./timetable-model";

export interface TemplateFormPayload {
  templateCode: string;
  regulationCode: string;
  academicYear: string;
  workingDays: string[];
  slots: Array<{ period: number; label: string; break?: boolean }>;
  effectiveWindow?: string[];
}

interface SlotRow {
  label: string;
  isBreak: boolean;
}

/** All weekday labels derived from the runtime locale (never hardcoded names). */
function localeWeekdays(): string[] {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", { weekday: "long" });
    const sunday = Date.UTC(2024, 0, 7);
    const out: string[] = [];
    for (let i = 0; i < 7; i++) {
      out.push(fmt.format(new Date(sunday + i * 86_400_000)));
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * TemplateForm — creates a DRAFT timetable template from explicit operator
 * inputs. Nothing about days, period labels or break boundaries is baked in:
 * the operator picks working days and adds period slots (marking lunch/break
 * boundaries) or copies the structure of an existing template from the live
 * catalog (`activeTemplates`).
 */
export function TemplateForm({
  activeTemplates,
  busy,
  onSubmit,
}: {
  activeTemplates: ActiveTemplateOption[];
  busy: boolean;
  onSubmit: (payload: TemplateFormPayload) => Promise<boolean>;
}) {
  const [templateCode, setTemplateCode] = useState("");
  const [regulationCode, setRegulationCode] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [slotRows, setSlotRows] = useState<SlotRow[]>([{ label: "", isBreak: false }]);
  const [effectiveWindow, setEffectiveWindow] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState("");

  const dayOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (day: string) => {
      const trimmed = day.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(trimmed);
    };
    for (const tpl of activeTemplates) {
      for (const day of parseWorkingDays(tpl.workingDays)) push(day);
    }
    for (const day of localeWeekdays()) push(day);
    return out;
  }, [activeTemplates]);

  const regulationCodes = useMemo(() => {
    const set = new Set<string>();
    for (const tpl of activeTemplates) {
      if (tpl.regulationCode) set.add(tpl.regulationCode);
    }
    return [...set];
  }, [activeTemplates]);

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    for (const tpl of activeTemplates) {
      if (tpl.academicYear) set.add(tpl.academicYear);
    }
    return [...set];
  }, [activeTemplates]);

  function toggleDay(day: string) {
    setSelectedDays((prev) =>
      prev.some((d) => d.toLowerCase() === day.toLowerCase())
        ? prev.filter((d) => d.toLowerCase() !== day.toLowerCase())
        : [...prev, day],
    );
  }

  function copyTemplateStructure(code: string) {
    setCopiedCode(code);
    if (!code) return;
    const source = activeTemplates.find((t) => t.code === code);
    if (!source) return;
    const days = parseWorkingDays(source.workingDays);
    const slots = parseSlots(source.slots);
    setSelectedDays(days);
    setSlotRows(
      slots.length > 0
        ? slots.map((s) => ({ label: s.label, isBreak: s.isBreak }))
        : [{ label: "", isBreak: false }],
    );
    if (!regulationCode && source.regulationCode) setRegulationCode(source.regulationCode);
    if (!academicYear && source.academicYear) setAcademicYear(source.academicYear);
  }

  function updateSlot(index: number, patch: Partial<SlotRow>) {
    setSlotRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeSlot(index: number) {
    setSlotRows((rows) => (rows.length === 1 ? rows : rows.filter((_, i) => i !== index)));
  }

  function addSlot() {
    setSlotRows((rows) => [...rows, { label: "", isBreak: false }]);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!templateCode.trim() || !regulationCode.trim() || !academicYear.trim()) {
      setFormError("Template code, regulation code and academic year are required.");
      return;
    }
    if (selectedDays.length === 0) {
      setFormError("Select at least one working day.");
      return;
    }
    if (slotRows.length === 0) {
      setFormError("Add at least one period slot.");
      return;
    }
    const payload: TemplateFormPayload = {
      templateCode: templateCode.trim(),
      regulationCode: regulationCode.trim(),
      academicYear: academicYear.trim(),
      workingDays: selectedDays,
      slots: slotRows.map((row, index) => ({
        period: index + 1,
        label: row.label.trim(),
        ...(row.isBreak ? { break: true } : {}),
      })),
      effectiveWindow: effectiveWindow
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const ok = await onSubmit(payload);
    if (ok) {
      setTemplateCode("");
      setRegulationCode("");
      setAcademicYear("");
      setSelectedDays([]);
      setSlotRows([{ label: "", isBreak: false }]);
      setEffectiveWindow("");
      setCopiedCode("");
    }
  }

  const inputClass =
    "min-h-9 w-full rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-action-primary";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {activeTemplates.length > 0 && (
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-text-secondary">
            Start from an existing template (catalog)
          </span>
          <select
            value={copiedCode}
            onChange={(e) => copyTemplateStructure(e.target.value)}
            className={inputClass}
          >
            <option value="">— Build manually —</option>
            {activeTemplates.map((tpl) => (
              <option key={tpl.code} value={tpl.code}>
                {tpl.code} · {tpl.regulationCode} · {tpl.academicYear} · {tpl.status}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-text-secondary">Template code</span>
          <input
            required
            value={templateCode}
            onChange={(e) => setTemplateCode(e.target.value)}
            placeholder="e.g. CSE-2026-27"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-text-secondary">Regulation code</span>
          <input
            required
            list="tt-regulation-codes"
            value={regulationCode}
            onChange={(e) => setRegulationCode(e.target.value)}
            placeholder="Pick or type a regulation"
            className={inputClass}
          />
          <datalist id="tt-regulation-codes">
            {regulationCodes.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-text-secondary">Academic year</span>
          <input
            required
            list="tt-academic-years"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            placeholder="Pick or type an academic year"
            className={inputClass}
          />
          <datalist id="tt-academic-years">
            {academicYears.map((year) => (
              <option key={year} value={year} />
            ))}
          </datalist>
        </label>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-text-secondary">Working days</legend>
        <div className="flex flex-wrap gap-1.5">
          {dayOptions.map((day) => {
            const active = selectedDays.some((d) => d.toLowerCase() === day.toLowerCase());
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() => toggleDay(day)}
                className={
                  "min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors " +
                  (active
                    ? "border-action-primary bg-action-primary text-white"
                    : "border-border bg-bg-elevated text-text-secondary hover:text-text-primary")
                }
              >
                {day}
              </button>
            );
          })}
        </div>
        {dayOptions.length === 0 && (
          <p className="mt-1 text-[11px] text-text-muted">
            No working-day options available yet. Publish a template or seed the catalog first.
          </p>
        )}
      </fieldset>

      <fieldset>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <legend className="text-xs font-semibold text-text-secondary">Period slots</legend>
          <button
            type="button"
            onClick={addSlot}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-elevated px-2.5 py-1.5 text-[11px] font-semibold text-text-primary hover:bg-bg-surface"
          >
            <Plus className="size-3.5" aria-hidden /> Add period
          </button>
        </div>

        <div className="space-y-1.5">
          {slotRows.map((row, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-bg-elevated/40 p-2"
            >
              <span className="w-10 shrink-0 text-xs font-bold text-text-primary">P{index + 1}</span>
              <input
                value={row.label}
                onChange={(e) => updateSlot(index, { label: e.target.value })}
                placeholder="Label / time range (optional)"
                aria-label={`Period ${index + 1} label`}
                className="min-h-9 min-w-[180px] flex-1 rounded-lg border border-border bg-bg-surface px-2.5 text-xs text-text-primary placeholder:text-text-muted"
              />
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 text-[11px] font-medium text-text-secondary">
                <input
                  type="checkbox"
                  checked={row.isBreak}
                  onChange={(e) => updateSlot(index, { isBreak: e.target.checked })}
                  className="size-3.5 accent-action-primary"
                />
                Break / lunch
              </label>
              <button
                type="button"
                onClick={() => removeSlot(index)}
                disabled={slotRows.length === 1}
                aria-label={`Remove period ${index + 1}`}
                className="rounded-lg p-1.5 text-text-muted hover:text-action-danger disabled:opacity-30"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-text-muted">
          Period numbers are assigned from the slot order. Marked break slots become the merged
          lunch/break column and block multi-period spans from crossing them.
        </p>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-text-secondary">
          Effective window (optional, comma separated)
        </span>
        <input
          value={effectiveWindow}
          onChange={(e) => setEffectiveWindow(e.target.value)}
          placeholder="e.g. 2026-07-01 to 2026-12-20"
          className={inputClass}
        />
      </label>

      {formError && (
        <div role="alert" className="rounded-lg border border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          <Copy className="size-3.5" aria-hidden />
          {busy ? "Creating template…" : "Create DRAFT template"}
        </button>
      </div>
    </form>
  );
}
