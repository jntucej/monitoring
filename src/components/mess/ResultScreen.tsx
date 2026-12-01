"use client";

import { Check, X, AlertTriangle } from "lucide-react";
import { SpecialItemBadge } from "./SpecialItemBadge";
import { titleForResult } from "@/lib/mess/scan-result";

export interface ScanResultData {
  outcome?: string;
  reason?: string;
  student_name?: string;
  roll_no?: string;
  meal_type?: string;
  special_subline?: string | null;
}

/**
 * Full-bleed, single-screen verdict shown at the counter.
 *
 *   green — confirmed + served
 *   red   — already used / wrong / expired / malformed
 *   amber — not registered for today
 *
 * It is intentionally just a colour, an icon, the student, and one line of
 * detail: the operator reads it from a metre away and moves to the next person.
 */
export function ResultScreen({
  tone,
  data,
}: {
  tone: "green" | "red" | "amber";
  data: ScanResultData | null;
}) {
  const bg =
    tone === "green"
      ? "bg-emerald-600"
      : tone === "amber"
        ? "bg-amber-500"
        : "bg-rose-600";

  const title = titleForResult(tone, data?.outcome);
  const student = data?.student_name;
  const roll = data?.roll_no;

  return (
    <div
      className={`flex h-full w-full flex-1 flex-col items-center justify-center px-6 text-center text-white ${bg}`}
      role="status"
      aria-live="assertive"
    >
      <div className="mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-white/20">
        {tone === "green" && <Check className="h-16 w-16 stroke-[3]" />}
        {tone === "red" && <X className="h-16 w-16 stroke-[3]" />}
        {tone === "amber" && <AlertTriangle className="h-16 w-16 stroke-[2.5]" />}
      </div>

      {tone === "green" ? (
        <>
          <div className="text-5xl font-bold tracking-tight sm:text-7xl">
            {student ?? "Student"}
          </div>
          {roll && (
            <div className="mt-2 font-mono text-2xl text-white/90">{roll}</div>
          )}
          <div className="mt-4 text-2xl font-medium capitalize text-white/95">
            {data?.outcome === "manual_override"
              ? "Override logged"
              : `${data?.meal_type ?? "Meal"} — Welcome`}
          </div>
          <SpecialItemBadge subline={data?.special_subline} />
        </>
      ) : (
        <>
          <div className="text-5xl font-bold tracking-tight sm:text-6xl">
            {title}
          </div>
          {(student || roll) && (
            <div className="mt-3 text-xl font-semibold text-white/95">
              {student ?? "Student"}
              {roll ? ` · ${roll}` : ""}
            </div>
          )}
          <div className="mt-3 max-w-md text-xl text-white/90">
            {data?.reason ??
              (tone === "amber"
                ? "Student is not registered for today's meal."
                : "Invalid or already-used mess token.")}
          </div>
          {tone === "amber" && (
            <div className="mt-4 text-sm font-medium text-white/80">
              Use manual override only after the mess office confirms eligibility.
            </div>
          )}
        </>
      )}
    </div>
  );
}
