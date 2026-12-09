"use client";

/**
 * StudentSpotlightStrip — an auto-rotating "On Watch" carousel that surfaces
 * at-risk students (from GET /api/admin/presence → atRisk) on home
 * dashboards. Each card shows the student's name, branch, and reason
 * (hostel-not-in-class / out-no-checkin) with a color-coded flag and a
 * deep link to that role's per-student detail page (which renders the
 * full infographic).
 *
 * Interactive: hover pauses the rotation; click opens the detail page.
 * Degrades to a single "no one on watch" state when atRisk is empty.
 */

import { useEffect, useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { AlertTriangle, EyeOff, Home, LogOut, ChevronRight } from "lucide-react";

interface AtRiskRow {
  id: string;
  name: string;
  unique_id: string | null;
  branch: string;
  hostel_block: string | null;
}
interface PresenceResponse {
  success: boolean;
  data: {
    atRisk?: {
      in_hostel_not_in_class?: AtRiskRow[];
      out_no_checkin?: AtRiskRow[];
    };
  };
}

type Spotlight = AtRiskRow & { reason: "IN_HOSTEL_NOT_IN_CLASS" | "OUT_NO_CHECKIN" };

export function StudentSpotlightStrip({
  detailHrefPrefix,
  limit = 4,
}: {
  /** Deep link prefix, e.g. "/hod/students/" — the student id is appended. */
  detailHrefPrefix: string;
  limit?: number;
}) {
  const { data, loading } = useApiResource<PresenceResponse>("/api/admin/presence", {
    ttlMs: 60_000,
    enabled: !!detailHrefPrefix,
  });
  const [idx, setIdx] = useState(0);
  const [hovered, setHovered] = useState(false);

  const spotlights: Spotlight[] = useMemo(() => {
    const a = data?.data?.atRisk;
    const merged: Spotlight[] = [
      ...(a?.in_hostel_not_in_class ?? []).map((p) => ({ ...p, reason: "IN_HOSTEL_NOT_IN_CLASS" as const })),
      ...(a?.out_no_checkin ?? []).map((p) => ({ ...p, reason: "OUT_NO_CHECKIN" as const })),
    ];
    // Dedupe by id (a student can be in both lists across refreshes).
    const seen = new Set<string>();
    return merged
      .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
      .slice(0, limit);
  }, [data, limit]);

  // Auto-rotate unless hovered or only one card.
  useEffect(() => {
    if (hovered || spotlights.length <= 1) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % spotlights.length), 4000);
    return () => clearInterval(t);
  }, [hovered, spotlights.length]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-3">
        <div className="h-3 w-32 animate-pulse rounded bg-bg-elevated/60" />
      </div>
    );
  }

  if (spotlights.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-700">
        <EyeOff className="w-4 h-4" />
        No students on watch — all hostel residents are in class or accounted for.
      </div>
    );
  }

  const s = spotlights[idx % spotlights.length];
  const isHostelFlag = s.reason === "IN_HOSTEL_NOT_IN_CLASS";

  return (
    <div
      className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className={`w-4 h-4 shrink-0 ${isHostelFlag ? "text-amber-600" : "text-rose-600"}`} />
          <div className="min-w-0">
            <div className="text-sm font-bold text-text-primary truncate">{s.name}</div>
            <div className="text-[11px] text-text-muted truncate">
              {s.branch ? `${s.branch} · ` : ""}
              {isHostelFlag
                ? `Hostel (block ${s.hostel_block ?? "?"}) — not in class today`
                : "Off campus — no check-in recorded"}
            </div>
          </div>
        </div>

        <a
          href={`${detailHrefPrefix}${s.id}`}
          className="inline-flex items-center gap-1 shrink-0 rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-background hover:opacity-90"
        >
          View record
          <ChevronRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Rotation dots (only when >1) */}
      {spotlights.length > 1 && (
        <div className="mt-2.5 flex items-center gap-1.5">
          {spotlights.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Student ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === idx % spotlights.length ? "w-4 bg-amber-500" : "w-1.5 bg-border"
              }`}
            />
          ))}
          <span className="ml-auto text-[10px] text-text-muted">
            {idx % spotlights.length + 1} of {spotlights.length}
          </span>
        </div>
      )}
    </div>
  );
}
