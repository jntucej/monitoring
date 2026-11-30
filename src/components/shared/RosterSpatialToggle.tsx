"use client";

/**
 * RosterSpatialToggle — the bidirectional `[ Timeline Grid | Spatial Map ]`
 * segmented control that the Gate Monitor / roster pages (shifts, schedules,
 * workers, faculty) place in their toolbars.
 *
 * Completes the end-to-end loop required by the SpatialPeopleMap spec:
 *   - "Timeline Grid" is the current tabular roster (the host page stays in place).
 *   - "Spatial Map" deep-links to /org-map?area=<mappedArea>&focusNodeId=<id>
 *     and the SpatialPeopleMapWorkspace auto-FLASH-pulses (FLASH_MS = 1600) the
 *     focused person/team on arrival.
 *
 * The toggle preserves the host page's active filters via the query string so
 * returning to the spatial view re-applies them (area + focus are carried).
 */
import Link from "next/link";
import { Grid3X3, Orbit, LayoutGrid } from "lucide-react";

export type RosterAreaId =
  | "institutional"
  | "department"
  | "security"
  | "hostel"
  | "exam";

export interface RosterSpatialToggleProps {
  /** The spatial area this roster page maps to (Area 1..5). */
  area: RosterAreaId;
  /** The person/team id to FLASH-focus when the spatial view opens. */
  focusNodeId?: string;
  /**
   * The active filters to carry forward (date, dept, shift, gate, etc.).
   * Serialized into the query string so the spatial view re-applies them.
   */
  preserveParams?: Record<string, string>;
  /** The role context (affects which deep-link target the spatial view shows). */
  roleLabel?: string;
  /** The current "selected person" label, for the toggle's secondary caption. */
  focusLabel?: string;
}

export function RosterSpatialToggle({
  area,
  focusNodeId,
  preserveParams,
  roleLabel,
  focusLabel,
}: RosterSpatialToggleProps) {
  const spatialHref = (() => {
    const p = new URLSearchParams();
    p.set("view", "spatial");
    p.set("area", area);
    if (focusNodeId) p.set("focusNodeId", focusNodeId);
    if (preserveParams) {
      for (const [k, v] of Object.entries(preserveParams)) if (v) p.set(k, v);
    }
    const qs = p.toString();
    return `/org-map?${qs}`;
  })();

  return (
    <div
      role="group"
      aria-label="Roster view mode"
      className="inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white p-1 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <span className="px-2 text-[11px] font-medium text-neutral-500 dark:text-zinc-400">
        <Grid3X3 className="mr-1 inline h-3.5 w-3.5" />
        Timeline Grid
      </span>
      <span className="text-neutral-300 dark:text-zinc-600">|</span>
      <Link
        href={spatialHref}
        className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        title={`Open the spatial view${focusLabel ? ` focused on ${focusLabel}` : ""} with your active filters preserved`}
      >
        <Orbit className="h-3.5 w-3.5" />
        Spatial Map
        {focusLabel ? (
          <span className="ml-1 rounded bg-white/15 px-1.5 text-[10px] text-neutral-200">
            {focusLabel}
          </span>
        ) : null}
      </Link>
    </div>
  );
}

/** Convenience: the "View in Roster" reverse link (spatial → tabular). */
export function RosterViewInLink({
  href,
  label,
}: {
  href: string;
  label?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      <LayoutGrid className="h-3.5 w-3.5" />
      View in Roster{label ? ` · ${label}` : ""}
    </Link>
  );
}
