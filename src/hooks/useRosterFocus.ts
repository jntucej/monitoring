"use client";

/**
 * useRosterFocus — reads the ?focusUserId + ?date params that the Spatial Map's
 * "View in Roster" reverse-link (RosterViewInLink) carries, so a roster page can
 * highlight the focused person/team on arrival. Completes the spatial -> roster
 * direction of the bidirectional loop.
 *
 * Returns the focused user id (or null) + the focus date (defaults to today).
 */
import { useSearchParams } from "next/navigation";

export function useRosterFocus() {
  const sp = useSearchParams();
  const focusUserId = sp.get("focusUserId") || sp.get("focusNodeId") || null;
  const focusDate = sp.get("date") || new Date().toISOString().slice(0, 10);
  return { focusUserId, focusDate };
}
