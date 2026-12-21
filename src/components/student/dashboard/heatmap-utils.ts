// Date, colour, formatting and keyboard helpers shared by the attendance
// heatmap grids. Kept pure so the grid components stay focused on layout.

import type { KeyboardEvent } from "react";
import { toneForPct } from "./format";
import type { Tone } from "./DashboardSurface";
import type { HeatmapDayStatus } from "./heatmap-types";

export const WEEK_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function parseIso(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export function startOfWeekIso(iso: string): string {
  const date = parseIso(iso);
  const dow = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - ((dow + 6) % 7));
  return toIso(date);
}

function formatShortDate(iso: string): string {
  return `${parseIso(iso).getUTCDate()} ${MONTHS_SHORT[parseIso(iso).getUTCMonth()]}`;
}

export function formatDayLabel(iso: string): string {
  const date = parseIso(iso);
  return `${WEEK_HEADERS[(date.getUTCDay() + 6) % 7]}, ${date.getUTCDate()} ${
    MONTHS_SHORT[date.getUTCMonth()]
  }`;
}

export function formatWeekRange(start: string, end: string): string {
  const s = parseIso(start);
  const e = parseIso(end);
  if (s.getUTCMonth() === e.getUTCMonth()) {
    return `${s.getUTCDate()}–${e.getUTCDate()} ${MONTHS_SHORT[s.getUTCMonth()]}`;
  }
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

export function formatMonth(month: string): string {
  const [year, monthNum] = month.split("-").map(Number);
  return `${MONTHS_SHORT[(monthNum || 1) - 1]} ${String(year).slice(2)}`;
}

export function formatPct(pct: number | null): string {
  return pct == null ? "—" : `${pct.toFixed(pct % 1 === 0 ? 0 : 1)}%`;
}

export function heatCellClass(pct: number | null, total: number): string {
  if (total <= 0 || pct == null) return "border border-border/70 bg-bg-elevated/60";
  if (pct >= 90) return "bg-action-success text-white";
  if (pct >= 75) return "bg-action-success/70 text-white";
  if (pct >= 50) return "bg-action-warning/75 text-white";
  return "bg-action-danger/75 text-white";
}

export function heatSoftClass(pct: number | null, total: number): string {
  if (total <= 0 || pct == null) return "border-border bg-bg-elevated/40";
  if (pct >= 90) return "border-action-success/40 bg-action-success/15";
  if (pct >= 75) return "border-action-success/30 bg-action-success/10";
  if (pct >= 50) return "border-action-warning/35 bg-action-warning/10";
  return "border-action-danger/35 bg-action-danger/10";
}

export function toneFor(pct: number | null, threshold: number): Tone {
  return pct == null ? "neutral" : toneForPct(pct, threshold);
}

export function statusLabel(status: HeatmapDayStatus): string {
  if (status === "present") return "Present";
  if (status === "absent") return "Absent";
  return "No record";
}

const ARROW_DELTA: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

/**
 * Roving-tabindex keyboard navigation for a day grid. Only the selected cell
 * is in the tab order; arrow keys move selection by day/week and keep focus
 * on the active cell, so a 26-week grid never becomes 180+ tab stops.
 */
export function handleGridKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  range: { from: string; to: string },
  selected: string,
  onSelect: (date: string) => void,
) {
  const delta = ARROW_DELTA[event.key];
  if (delta === undefined) return;
  event.preventDefault();
  let next = addDays(selected, delta);
  if (next < range.from) next = range.from;
  if (next > range.to) next = range.to;
  onSelect(next);
  const container = event.currentTarget;
  requestAnimationFrame(() => {
    container.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus();
  });
}
