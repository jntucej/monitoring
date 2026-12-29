/**
 * Operator recommendation engine.
 *
 * Pure, client-safe (no DB / pg / Node builtins) — mirrors the
 * `resolveEntryOptions` button matrix in permission-workflow-core.ts so the
 * gate operator and the approval engine agree on what is offered.
 *
 * Input: the scanned person's authoritative campus occupancy status, their
 * last OUT reason, current entry type, whether an approved gate pass is on
 * file, the curfew window, and biometric readiness. Output: one recommended
 * action (direction + reason + entry type/button + confidence) plus up to two
 * alternatives. The recommendation drives the "1 big button + 2 alternatives"
 * UI in ScanConfirmation — no free multi-step reason/entry-type choice.
 */

import type { ExitReason, ScanDirection } from "@/lib/types";

export type EntryButtonId = "return_to_hostel" | "home_in" | "day_scholar_in";

export interface RecommendationInput {
  campusStatus: "IN" | "OUT" | null;
  lastReason: string | null;
  currentEntryType: "hosteller" | "day_scholar" | null;
  hasApprovedPass: boolean;
  /** The most recent approved pass expiry (ISO string) when hasApprovedPass. */
  approvedPassTo?: string | null;
  /** True when an approved pass exists but is outside its validity window. */
  hasExpiredPass?: boolean;
  /** Minutes until curfew; null when no curfew is configured. */
  curfewMinutes: number | null;
  /** True when a thumbprint/biometric is registered + verified. */
  biometricReady: boolean;
}

export interface RecommendationAlternative {
  /** Stable button id / reason code. */
  code: string;
  label: string;
  /** lucide icon name, resolved via operator-icons.ts. */
  icon: string;
  /** Direction this alternative records. */
  direction: ScanDirection;
  payload: {
    direction: ScanDirection;
    reason?: ExitReason;
    entryType?: "hosteller" | "day_scholar" | null;
    buttonId?: EntryButtonId;
  };
}

export interface Recommendation {
  direction: ScanDirection;
  reason: ExitReason | null;
  entryType: "hosteller" | "day_scholar" | null;
  entryButton: EntryButtonId | null;
  /** 0..1. confidence < 0.7 → surface all alternatives. */
  confidence: number;
  /** 0..2 alternatives rendered under the recommended button. */
  alternatives: RecommendationAlternative[];
  /**
   * P0: true when the direction was inferred from unreliable state
   * (no scan history or stale last scan > 2h). The operator UI routes this
   * to the existing exception drawer / supervisor review rather than
   * recording the scan as-is.
   */
  reconciliationRequired?: boolean;
  /**
   * Pass availability for the recommended OUT reason. When the recommended
   * exit requires an approved gate pass (home_out / day_pass / emergency /
   * special_leave) and none is on file / it is expired, this is "missing"
   * and the UI must show the reason instead of offering the button silently.
   */
  passStatus: "not_required" | "available" | "missing" | "expired";
  /** Human-readable pass detail (expiry date / no-pass note) for the UI. */
  passNote?: string;
}

/** IN-movement button metadata (icon token via operator-icons.ts). */
const ENTRY_META: Record<EntryButtonId, { label: string; icon: string; entryType: "hosteller" | "day_scholar" }> = {
  return_to_hostel: { label: "Return to Hostel", icon: "in", entryType: "hosteller" },
  home_in: { label: "Home In", icon: "in", entryType: "hosteller" },
  day_scholar_in: { label: "Day Scholar In", icon: "in", entryType: "day_scholar" },
};

/** OUT-movement button metadata (canonical exit reasons). */
const EXIT_META: Record<string, { label: string; icon: string; reason: ExitReason; requiresApproval: boolean }> = {
  daily_outing: { label: "Daily Outing", icon: "out", reason: "daily_outing", requiresApproval: false },
  day_pass: { label: "Day Pass", icon: "out", reason: "day_pass", requiresApproval: true },
  home_out: { label: "Home Out", icon: "out", reason: "home_out", requiresApproval: true },
  day_scholar_out: { label: "Day Scholar Out", icon: "out", reason: "day_scholar_out", requiresApproval: false },
  emergency: { label: "Emergency", icon: "flag", reason: "emergency", requiresApproval: true },
};

/** OUT reasons that require an approved gate pass (mirrors student-exit-flow.ts). */
const PASS_REQUIRED_REASONS = new Set<ExitReason>([
  "home_out",
  "day_pass",
  "emergency",
  "special_leave",
]);

function entryAlt(code: EntryButtonId, direction: ScanDirection = "IN"): RecommendationAlternative {
  const m = ENTRY_META[code];
  return {
    code,
    label: m.label,
    icon: m.icon,
    direction,
    payload: { direction, entryType: m.entryType, buttonId: code },
  };
}

function exitAlt(code: string, direction: ScanDirection = "OUT"): RecommendationAlternative {
  const m = EXIT_META[code] ?? EXIT_META.daily_outing;
  return {
    code,
    label: m.label,
    icon: m.icon,
    direction,
    payload: { direction, reason: m.reason },
  };
}

export function recommend(input: RecommendationInput): Recommendation {
  const { campusStatus, lastReason, currentEntryType, hasApprovedPass, approvedPassTo, hasExpiredPass, curfewMinutes, biometricReady } = input;

  const alternatives: RecommendationAlternative[] = [];

  // ── Direction auto-select from occupancy ─────────────────────────────────
  // OUT (person is off campus) → record an entry (IN). IN → record an exit.
  let direction: ScanDirection = "IN";
  if (campusStatus === "IN") direction = "OUT";
  else if (campusStatus === "OUT") direction = "IN";
  else direction = "IN"; // unknown → default entry, operator can flip
  let confidence = campusStatus === null ? 0.5 : 0.9;

  let entryType: "hosteller" | "day_scholar" | null = currentEntryType;
  let entryButton: EntryButtonId | null = null;
  let reason: ExitReason | null = null;

  if (direction === "IN") {
    // Entry: the stored currentEntryType constrains the button set.
    //
    // Type-aware (LAYER 3): when the student's stored type is known, the
    // button set is pinned (mirrors resolveEntryOptions with currentType
    // active). No alternatives — the type is state, not a choice.
    if (currentEntryType === "day_scholar") {
      entryButton = "day_scholar_in";
      entryType = "day_scholar";
      confidence = 0.95;
      // No alternatives: a day_scholar is pinned to day_scholar_in.
    } else if (currentEntryType === "hosteller") {
      entryButton = "home_in";
      entryType = "hosteller";
      confidence = 0.95;
      // No alternatives: a hosteller is pinned to home_in (not outing).
    } else if (lastReason === "daily_outing" || lastReason === "day_pass") {
      // Unknown type + last OUT was a hostel-related reason → pin to
      // return_to_hostel, but still offer alternatives since the type
      // hasn't been explicitly stored yet.
      entryButton = "return_to_hostel";
      alternatives.push(entryAlt("home_in"), entryAlt("day_scholar_in"));
      confidence = 0.9;
    } else if (lastReason === "day_scholar_out") {
      entryButton = "day_scholar_in";
      entryType = "day_scholar";
      confidence = 0.9;
    } else {
      // home_out / null / unknown → offer both, operator picks once.
      entryButton = "home_in";
      alternatives.push(entryAlt("day_scholar_in"));
      confidence = lastReason === null ? 0.7 : 0.85;
    }
    reason = null;
  } else {
    // Exit: type-aware OUT recommendations.
    if (currentEntryType === "day_scholar") {
      reason = "day_scholar_out";
      entryType = "day_scholar";
      confidence = 0.95;
      // home_out ONLY as an alternative if an approved pass exists.
      if (hasApprovedPass) {
        alternatives.push(exitAlt("home_out"));
      }
    } else if (currentEntryType === "hosteller") {
      reason = "daily_outing";
      entryType = "hosteller";
      confidence = 0.9;
      alternatives.push(exitAlt("day_pass"), exitAlt("home_out"));
    } else {
      // Unknown type → treat as hosteller (default safe path).
      reason = "daily_outing";
      confidence = 0.85;
      alternatives.push(exitAlt("day_pass"), exitAlt("home_out"));
    }
    // entry type is set above for IN; on OUT it mirrors the stored value
  }

  // ── Alternatives: curfew + biometric cautions ─────────────────────────────
  if (curfewMinutes !== null && curfewMinutes < 30) {
    alternatives.push({
      code: "curfew",
      label: "Curfew in " + Math.max(curfewMinutes, 0) + "m",
      icon: "curfew",
      direction,
      payload: { direction },
    });
  }
  if (!biometricReady) {
    alternatives.push({
      code: "no_biometric",
      label: "No biometric on file",
      icon: "locked",
      direction,
      payload: { direction },
    });
  }

  // cap at 2 alternatives (principle 3 + acceptance "1 recommended + 2 alt")
  const cappedAlts = alternatives.slice(0, 2);

  // ── Pass availability for the recommended OUT reason ────────────────────
  // OUT scans whose reason requires an approved gate pass (home_out /
  // day_pass / emergency / special_leave) must surface the pass state to the
  // operator. Without this, the engine silently recommended an exit the
  // server would reject with NO_GATE_PASS.
  let passStatus: Recommendation["passStatus"] = "not_required";
  let passNote: string | undefined;
  if (direction === "OUT" && reason && PASS_REQUIRED_REASONS.has(reason)) {
    const now = Date.now();
    if (approvedPassTo && now <= new Date(approvedPassTo).getTime()) {
      passStatus = "available";
      passNote = `Pass approved · valid until ${new Date(approvedPassTo).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`;
    } else if (hasExpiredPass) {
      passStatus = "expired";
      passNote = approvedPassTo
        ? `Approved pass expired ${new Date(approvedPassTo).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} — issue a new one before this exit.`
        : "No valid pass on file.";
    } else {
      passStatus = "missing";
      passNote = `No approved gate pass for "${EXIT_META[reason]?.label ?? reason}" — this exit will be blocked.`;
    }
    // A pass-gated exit the operator cannot actually complete should not be
    // the confident primary CTA — drop it so alternatives surface instead.
    confidence = passStatus === "available" ? confidence : Math.min(confidence, 0.4);
  }

  return {
    direction,
    reason,
    entryType,
    entryButton,
    confidence,
    alternatives: cappedAlts,
    // P0: when campusStatus is null (no scan history or stale > 2h), the
    // direction was guessed. Flag it so the operator UI routes to review.
    reconciliationRequired: campusStatus === null,
    passStatus,
    passNote,
  };
}
