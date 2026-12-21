"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Check,
  Clock,
  Coffee,
  Loader2,
  Lock,
  MessageSquareQuote,
  Moon,
  Pencil,
  RefreshCw,
  Save,
  Sun,
  UtensilsCrossed,
} from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import {
  MEAL_TYPES,
  MEAL_LABEL,
  MEAL_WINDOW,
  SATISFACTION_LEVELS,
  type MealType,
  type Satisfaction,
} from "@/lib/mess-reviews";

/** Coerce a review_date that the API may return as a full timestamp
 *  ("2026-11-20T00:00:00.000Z") to a bare "YYYY-MM-DD" string. The panel's
 *  filters compare review_date === today (a bare date), so a timestamp form
 *  used to silently drop every review from the list — the root cause of
 *  "my review is not showing." */
function toBareDate(v: unknown): string {
  const s = typeof v === "string" ? v : String(v ?? "");
  return s.slice(0, 10);
}

interface ReviewRow {
  id: string;
  review_date: string;
  meal_type: MealType;
  satisfaction: Satisfaction;
  comment: string | null;
  edit_count?: number;
  /** Latest staff correction note (mess in-charge / hostel manager / principal). */
  latest_reply?: string | null;
  latest_replier_role?: string | null;
}

/** Today's date in Asia/Kolkata (the campus operating timezone). */
function istToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** Current IST time as [hour, minute]. */
function istNow(): [number, number] {
  const s = new Date().toLocaleTimeString("en-US", {
    timeZone: "Asia/Kolkata",
    hour12: false,
  });
  const [h, m] = s.split(":").map(Number);
  return [h || 0, m || 0];
}

function toMin([h, m]: [number, number]): number {
  return h * 60 + m;
}

function fmtTime([h, m]: [number, number]): string {
  const suffix = h < 12 ? "AM" : "PM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m.toString().padStart(2, "0")} ${suffix}`;
}

function fmtDuration(mins: number): string {
  if (mins <= 0) return "now";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

type WindowPhase = "open" | "closed" | "upcoming";

function mealPhase(meal: MealType, now: [number, number]): WindowPhase {
  const w = MEAL_WINDOW[meal];
  const cur = toMin(now);
  if (cur < toMin(w.start)) return "upcoming";
  if (cur > toMin(w.end)) return "closed";
  return "open";
}

/** Percent of the serving window already elapsed (0-100). */
function windowProgress(meal: MealType, now: [number, number]): number {
  const w = MEAL_WINDOW[meal];
  const start = toMin(w.start);
  const end = toMin(w.end);
  const cur = toMin(now);
  if (cur <= start) return 0;
  if (cur >= end) return 100;
  return Math.round(((cur - start) / (end - start)) * 100);
}

/** Next meal window that has not opened yet today, if any. */
function nextOpening(now: [number, number]): { meal: MealType; inMin: number } | null {
  for (const meal of MEAL_TYPES) {
    const start = toMin(MEAL_WINDOW[meal].start);
    if (start > toMin(now)) return { meal, inMin: start - toMin(now) };
  }
  return null;
}

const MEAL_META: Record<MealType, { icon: LucideIcon; short: string; hint: string }> = {
  BREAKFAST: { icon: Coffee, short: "Breakfast", hint: "Tiffin & morning tea" },
  LUNCH: { icon: Sun, short: "Lunch", hint: "Afternoon meal" },
  DINNER: { icon: Moon, short: "Dinner", hint: "Evening meal" },
};

const ROLE_LABEL: Record<string, string> = {
  mess_incharge: "Mess in-charge",
  hostel_manager: "Hostel Manager",
  principal: "Principal",
  admin: "Admin",
  sysadmin: "System Admin",
};

function satisfactionOption(value: Satisfaction) {
  return SATISFACTION_LEVELS.find((s) => s.value === value);
}

export function MealReviewPanel() {
  const addToast = useUIStore((s) => s.addToast);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  // 30s tick keeps the countdown and window phases current.
  const [now, setNow] = useState<[number, number]>(istNow());

  const today = istToday();

  // Default the focused meal to whatever is open now, else the next one to
  // open, else dinner (the last meal of the day).
  const [selectedMeal, setSelectedMeal] = useState<MealType>(() => {
    const current = istNow();
    const open = MEAL_TYPES.find((m) => mealPhase(m, current) === "open");
    if (open) return open;
    const next = nextOpening(current);
    return next?.meal ?? "DINNER";
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/mess/reviews?from=${today}&to=${today}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      // ok   -> { success: true, data: { reviews } }
      // fail -> { success: false, error: "CODE", message: "..." }
      if (!res.ok || body?.data == null) {
        throw new Error(body?.message ?? "Failed to load reviews");
      }
      setReviews(
        (body.data.reviews ?? []).map((r: ReviewRow) => ({
          ...r,
          review_date: toBareDate(r.review_date),
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void load();
    const t = setInterval(() => setNow(istNow()), 30_000);
    return () => clearInterval(t);
  }, [load]);

  const reviewMap = useMemo(() => {
    const m = new Map<string, ReviewRow>();
    for (const r of reviews) m.set(`${r.review_date}|${r.meal_type}`, r);
    return m;
  }, [reviews]);

  /**
   * Single save path for both the 1-tap rating and the "Save comment" button.
   * The API upserts on (user, date, meal), so re-saving edits in place.
   */
  const saveReview = useCallback(
    async (meal: MealType, satisfaction: Satisfaction, comment: string) => {
      const key = `${today}|${meal}`;
      setSavingKey(key);
      try {
        const res = await fetch("/api/mess/reviews", {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewDate: today,
            mealType: meal,
            satisfaction,
            comment: comment.trim() ? comment.trim() : null,
          }),
        });
        const body = await res.json().catch(() => null);
        // ok   -> { success: true, data: { review } }
        // fail -> { success: false, error: "CODE", message: "..." }
        if (!res.ok || body?.data == null) {
          throw new Error(body?.message ?? "Save failed");
        }
        const saved = {
          ...(body.data.review as ReviewRow),
          review_date: toBareDate((body.data.review as ReviewRow).review_date),
        };
        setReviews((prev) => {
          const next = prev.filter((r) => !(r.review_date === today && r.meal_type === meal));
          next.push(saved);
          return next;
        });
        setCommentDraft((prev) => ({ ...prev, [key]: saved.comment ?? "" }));
        addToast({ message: "Review saved", variant: "success" });
      } catch (e) {
        addToast({ message: e instanceof Error ? e.message : "Save failed", variant: "error" });
      } finally {
        setSavingKey(null);
      }
    },
    [addToast, today],
  );

  const openMeals = MEAL_TYPES.filter((m) => mealPhase(m, now) === "open");
  const anyOpen = openMeals.length > 0;
  const openMeal = openMeals[0] ?? null;
  const next = nextOpening(now);

  const selectedPhase = mealPhase(selectedMeal, now);
  const selectedKey = `${today}|${selectedMeal}`;
  const selectedReview = reviewMap.get(selectedKey);
  const selectedDraft = commentDraft[selectedKey] ?? selectedReview?.comment ?? "";
  const commentDirty =
    selectedReview != null && selectedDraft !== (selectedReview.comment ?? "");
  const selectedSaving = savingKey === selectedKey;

  const ratedCount = reviews.filter((r) => r.review_date === today).length;

  if (loading) {
    return (
      <WidgetBoundary title="Meal Reviews">
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </WidgetBoundary>
    );
  }

  return (
    <WidgetBoundary title="Meal Reviews">
      <div className="space-y-5">
        {/* ── 1. Live serving-window banner ─────────────────────────────── */}
        <div
          className={`relative overflow-hidden rounded-2xl border p-5 ${
            anyOpen
              ? "border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent"
              : "border-border bg-gradient-to-br from-bg-surface to-transparent"
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className={`grid size-11 shrink-0 place-items-center rounded-xl ${
                  anyOpen
                    ? "bg-emerald-500/15 text-action-success"
                    : "bg-bg-elevated text-text-muted"
                }`}
              >
                {anyOpen ? <Clock className="size-5" /> : <Lock className="size-5" />}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-base font-semibold ${
                    anyOpen ? "text-action-success" : "text-text-primary"
                  }`}
                >
                  {anyOpen && openMeal
                    ? `${MEAL_META[openMeal].short} is being served`
                    : "No meal is being served right now"}
                </p>
                <p className="mt-0.5 text-sm text-text-muted">
                  {anyOpen && openMeal
                    ? `Window closes in ${fmtDuration(
                        toMin(MEAL_WINDOW[openMeal].end) - toMin(now),
                      )} · ${fmtTime(MEAL_WINDOW[openMeal].end)}`
                    : next
                      ? `${MEAL_META[next.meal].short} opens in ${fmtDuration(next.inMin)} · ${fmtTime(
                          MEAL_WINDOW[next.meal].start,
                        )}`
                      : "All meal windows are closed for today — see you at breakfast tomorrow."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh reviews"
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-text-secondary transition hover:bg-bg-elevated"
            >
              <RefreshCw className="size-4" />
            </button>
          </div>

          {anyOpen && openMeal && (
            <div className="mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className="h-full rounded-full bg-action-success transition-all duration-700"
                  style={{ width: `${windowProgress(openMeal, now)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-action-danger">
              <span className="min-w-0 truncate">{error}</span>
              <button type="button" onClick={() => void load()} className="shrink-0 underline">
                Retry
              </button>
            </div>
          )}
        </div>

        {/* ── 2. Meal tabs ─────────────────────────────────────────────── */}
        <div
          role="tablist"
          aria-label="Select a meal to review"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-bg-surface/60 p-1.5"
        >
          {MEAL_TYPES.map((meal) => {
            const meta = MEAL_META[meal];
            const Icon = meta.icon;
            const phase = mealPhase(meal, now);
            const rated = reviewMap.get(`${today}|${meal}`);
            const active = selectedMeal === meal;
            return (
              <button
                key={meal}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setSelectedMeal(meal)}
                className={`relative flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-bg-surface text-text-primary shadow-sm ring-1 ring-border"
                    : "text-text-muted hover:bg-bg-elevated/60"
                }`}
              >
                <Icon className={`size-4 ${active ? "text-action-primary" : ""}`} />
                <span className="truncate">{meta.short}</span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                    phase === "open"
                      ? "text-action-success"
                      : rated
                        ? "text-action-success"
                        : "text-text-muted"
                  }`}
                >
                  {phase === "open" ? (
                    <>
                      <span className="size-1.5 rounded-full bg-action-success" /> Open
                    </>
                  ) : rated ? (
                    <>
                      <Check className="size-3" /> Rated
                    </>
                  ) : phase === "upcoming" ? (
                    `Opens ${fmtTime(MEAL_WINDOW[meal].start)}`
                  ) : (
                    "Closed"
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* ── 3. Focused review form ────────────────────────────────────── */}
        <div className="rounded-2xl border border-border bg-bg-surface p-5 shadow-sm">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-text-primary">
                {(() => {
                  const Icon = MEAL_META[selectedMeal].icon;
                  return <Icon className="size-5 text-action-primary" />;
                })()}
                {MEAL_LABEL[selectedMeal]}
              </h2>
              <p className="mt-0.5 text-sm text-text-muted">
                {selectedPhase === "open"
                  ? `Open until ${fmtTime(MEAL_WINDOW[selectedMeal].end)} — rate what you were served.`
                  : selectedPhase === "upcoming"
                    ? `Serving starts at ${fmtTime(MEAL_WINDOW[selectedMeal].start)}.`
                    : `Window closed at ${fmtTime(MEAL_WINDOW[selectedMeal].end)} — you can still review today's meal.`}
              </p>
            </div>
            {selectedReview && !commentDirty && !selectedSaving && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-action-success">
                <Check className="size-3.5" /> Saved
              </span>
            )}
            {selectedSaving && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-bg-elevated px-2.5 py-1 text-xs font-medium text-text-muted">
                <Loader2 className="size-3.5 animate-spin" /> Saving
              </span>
            )}
          </div>

          {selectedPhase === "upcoming" ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-bg-elevated/40 px-4 py-8 text-center">
              <Lock className="size-6 text-text-muted" />
              <p className="text-sm font-medium text-text-secondary">
                This meal hasn&apos;t been served yet
              </p>
              <p className="max-w-sm text-xs text-text-muted">
                You can rate {MEAL_META[selectedMeal].short.toLowerCase()} once its window opens at{" "}
                {fmtTime(MEAL_WINDOW[selectedMeal].start)}.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Rating selector */}
              <div>
                <p className="mb-2 text-sm font-medium text-text-secondary">
                  How was the food?
                </p>
                <div
                  role="radiogroup"
                  aria-label={`Rate ${MEAL_META[selectedMeal].short}`}
                  className="grid grid-cols-5 gap-2"
                >
                  {SATISFACTION_LEVELS.map((opt) => {
                    const active = selectedReview?.satisfaction === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={opt.label}
                        disabled={selectedSaving}
                        onClick={() => void saveReview(selectedMeal, opt.value, selectedDraft)}
                        className={`group flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? `${opt.tone} scale-[1.02] ring-2 ring-action-primary`
                            : "border-border bg-bg-elevated/40 text-text-muted hover:-translate-y-0.5 hover:border-border-strong hover:bg-bg-elevated"
                        }`}
                      >
                        <span
                          className={`text-2xl transition-transform duration-150 ${
                            active ? "scale-110" : "group-hover:scale-110"
                          }`}
                          aria-hidden
                        >
                          {opt.emoji}
                        </span>
                        <span className="text-center text-[11px] font-semibold leading-tight">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {!selectedReview && (
                  <p className="mt-2 text-xs text-text-muted">
                    Tap a face to rate — it saves instantly. You can add a comment below.
                  </p>
                )}
              </div>

              {/* Comment */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor={`comment-${selectedMeal}`}
                    className="text-sm font-medium text-text-secondary"
                  >
                    Comment <span className="font-normal text-text-muted">(optional)</span>
                  </label>
                  <span
                    className={`text-[11px] tabular-nums ${
                      selectedDraft.length > 260 ? "text-action-warning" : "text-text-muted"
                    }`}
                  >
                    {selectedDraft.length}/280
                  </span>
                </div>
                <textarea
                  id={`comment-${selectedMeal}`}
                  rows={3}
                  maxLength={280}
                  value={selectedDraft}
                  disabled={selectedSaving}
                  onChange={(e) =>
                    setCommentDraft((prev) => ({ ...prev, [selectedKey]: e.target.value }))
                  }
                  placeholder="What worked, what didn't — e.g. rice was undercooked, dal was cold."
                  className="w-full resize-none rounded-xl border border-border bg-bg-base px-3 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary/40 disabled:opacity-60"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-text-muted">
                    {selectedReview
                      ? selectedReview.edit_count
                        ? `Edited ${selectedReview.edit_count}×`
                        : "Saved"
                      : "Pick a rating to save your review."}
                  </p>
                  <button
                    type="button"
                    disabled={!selectedReview || !commentDirty || selectedSaving}
                    onClick={() =>
                      selectedReview &&
                      void saveReview(
                        selectedMeal,
                        selectedReview.satisfaction,
                        selectedDraft,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:pointer-events-none disabled:opacity-40"
                  >
                    {selectedSaving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Save className="size-3.5" />
                    )}
                    Save comment
                  </button>
                </div>
              </div>

              {/* Staff correction / reply */}
              {selectedReview?.latest_reply && (
                <div className="flex gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3">
                  <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-action-info" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-action-info">
                      {ROLE_LABEL[selectedReview.latest_replier_role ?? ""] ?? "Mess staff"} replied
                    </p>
                    <p className="mt-0.5 text-sm text-text-secondary">
                      {selectedReview.latest_reply}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── 4. Today at a glance ─────────────────────────────────────── */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-secondary">Today at a glance</h3>
            <span className="text-xs text-text-muted">
              {ratedCount}/{MEAL_TYPES.length} rated
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {MEAL_TYPES.map((meal) => {
              const r = reviewMap.get(`${today}|${meal}`);
              const opt = r ? satisfactionOption(r.satisfaction) : null;
              const Icon = MEAL_META[meal].icon;
              return (
                <button
                  key={meal}
                  type="button"
                  onClick={() => setSelectedMeal(meal)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition hover:bg-bg-elevated/50 ${
                    selectedMeal === meal
                      ? "border-action-primary/40 bg-action-primary/5"
                      : "border-border bg-bg-surface/40"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="size-4 shrink-0 text-text-muted" />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-text-primary">
                        {MEAL_META[meal].short}
                      </span>
                      <span className="block truncate text-[11px] text-text-muted">
                        {opt ? `${opt.emoji} ${opt.label}` : "Not rated yet"}
                      </span>
                    </span>
                  </span>
                  {r ? (
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${opt?.tone ?? ""}`}>
                      {opt?.score ?? 0}/5
                    </span>
                  ) : (
                    <Pencil className="size-3.5 shrink-0 text-text-muted" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {!error && ratedCount === 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-bg-elevated/30 px-4 py-3 text-xs text-text-muted">
            <UtensilsCrossed className="size-4 shrink-0" />
            No reviews yet today. Rate a meal above as soon as it&apos;s served.
          </div>
        )}

        {/* Screen-reader announcement of save state */}
        <p aria-live="polite" className="sr-only">
          {selectedSaving ? "Saving review" : selectedReview && !commentDirty ? "Review saved" : ""}
        </p>
      </div>
    </WidgetBoundary>
  );
}
