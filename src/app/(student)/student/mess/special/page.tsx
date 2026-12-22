// src/app/(student)/student/mess/special/page.tsx
//
// Mess special items + menu + tokens — the student's single screen for:
//   1. Today's menu per meal window (breakfast/lunch/dinner) — what will
//      actually be served, pulled from /api/mess/menu.
//   2. Special items — pick which event dishes you want before the interest
//      deadline; the kitchen freezes choices and prepares based on the poll.
//      Each item shows the live "N interested" count so the student sees how
//      many others picked it.
//   3. Open interest polls — "yes / maybe / no" votes for the proposed
//      special dish; the mess in-charge decides after the poll closes.
//   4. Active mess tokens — the dynamic QR the student presents at the
//      counter, plus which meals each token covers and its expiry.
//
// Everything is catalog-driven: no hardcoded item labels, deadlines, or
// token expiry. When a poll is closed the UI shows the frozen result, not a
// fake "still open" state.
"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Clock,
  Loader2,
  QrCode,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  effectiveEventStatus,
  MEAL_LABEL,
  MEAL_TYPES,
  type MealType,
  type Satisfaction,
  SATISFACTION_LEVELS,
  type SpecialEvent,
} from "@/lib/mess-reviews";

// ── Types (mirror the API contracts) ───────────────────────────────────────
interface MenuItem {
  id: string;
  code: string;
  label: string;
  isAvailable: boolean;
}
interface MenuResponse {
  data: {
    mealDate: string | null;
    windowOpens: string | null;
    windowCloses: string | null;
    messDayId: string | null;
    items: MenuItem[];
  };
}

interface Poll {
  id: string;
  proposed_item: string;
  meal_type: string;
  closes_at: string;
  status: string;
}

interface Token {
  token_code: string | null;
  meal_date: string;
  meal_type: string;
  primary_item: string;
  sub_item_labels: string[];
  expires_at: string;
  kind: string;
  event_id?: string | null;
  event_title?: string | null;
}
interface MyTokenResponse {
  data: {
    mealTokens: Token[];
    eventTokens: Token[];
    tokens: Token[];
    eligibility: { reason: string; explanation: string | null } | null;
  };
}

// ── Small helpers ────────────────────────────────────────────────────────────
function timeAgoLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ms = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(ms);
  const unit = (n: number, label: string) => `${n} ${label}${n === 1 ? "" : "s"}`;
  if (abs < 60_000) return ms < 0 ? "just now" : `in ${unit(Math.ceil(abs / 1000), "s")}`;
  if (abs < 3_600_000)
    return ms < 0 ? `${unit(Math.ceil(abs / 60_000), "min")} ago` : `in ${unit(Math.floor(abs / 60_000), "min")}`;
  if (abs < 86_400_000)
    return ms < 0
      ? `${unit(Math.floor(abs / 3_600_000), "h")} ago`
      : `in ${unit(Math.floor(abs / 3_600_000), "h")}`;
  return ms < 0 ? `${unit(Math.floor(abs / 86_400_000), "d")} ago` : `in ${unit(Math.floor(abs / 86_400_000), "d")}`;
}

function fmtWindow(open: string | null, close: string | null): string {
  if (!open && !close) return "Serving window not set";
  const t = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
      : "—";
  return `${t(open)} – ${t(close)}`;
}

// ── Section: today's menu ────────────────────────────────────────────────────
function TodayMenu() {
  const { data, loading, error, refresh } = useApiResource<MenuResponse>(
    "/api/mess/menu",
    { ttlMs: 5 * 60_000 },
  );

  if (loading && !data) {
    return (
      <CardContent className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
      </CardContent>
    );
  }
  if (error && !data) {
    return (
      <CardContent className="text-sm text-text-secondary">
        Could not load today&apos;s menu.{" "}
        <button type="button" onClick={() => refresh()} className="text-action-primary underline">
          Retry
        </button>
      </CardContent>
    );
  }

  const items = data?.data?.items ?? [];
  // The menu endpoint returns one day's items; group them by meal_type if
  // present, else render flat. (meal_type is optional on the row.)
  const grouped = new Map<MealType, MenuItem[]>();
  for (const it of items) {
    const key = (it as { meal_type?: MealType }).meal_type ?? "LUNCH";
    const list = grouped.get(key) ?? [];
    list.push(it);
    grouped.set(key, list);
  }

  return (
    <CardContent className="space-y-4">
      <div className="flex items-center justify-between text-xs text-text-muted">
        <span>
          {data?.data?.mealDate
            ? `Menu for ${new Date(data.data.mealDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`
            : "No active menu day"}
        </span>
        <span>Serving {fmtWindow(data?.data?.windowOpens ?? null, data?.data?.windowCloses ?? null)}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-text-muted py-3 text-center">No menu published for today.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {(["BREAKFAST", "LUNCH", "DINNER"] as MealType[]).map((meal) => {
            const list = grouped.get(meal) ?? [];
            return (
              <div key={meal} className="rounded-md border border-border bg-bg-base p-3">
                <p className="text-xs font-semibold text-text-primary mb-2">{MEAL_LABEL[meal]}</p>
                {list.length === 0 ? (
                  <p className="text-xs text-text-muted">Nothing scheduled</p>
                ) : (
                  <ul className="space-y-1">
                    {list.map((it) => (
                      <li key={it.id} className="flex items-center justify-between text-xs">
                        <span className="text-text-secondary">{it.label}</span>
                        {!it.isAvailable && <Badge variant="offline" dot={false}>Sold out</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </CardContent>
  );
}

// ── Section: special items (the "choose before the meal" flow) ─────────────
function SpecialItems() {
  const { data, loading, error, refresh } = useApiResource<{
    data: { events: SpecialEvent[] };
  }>("/api/mess/special-events", { ttlMs: 5 * 60_000 });

  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [savedFor, setSavedFor] = useState<Record<string, number>>({});

  const events = data?.data?.events ?? [];

  const toggle = (ev: SpecialEvent, itemId: string) => {
    setSelected((prev) => {
      const set = new Set(prev[ev.id] ?? ev.myItemIds);
      if (set.has(itemId)) set.delete(itemId);
      else set.add(itemId);
      return { ...prev, [ev.id]: set };
    });
  };

  const save = async (ev: SpecialEvent) => {
    setSaving(ev.id);
    try {
      const itemIds = Array.from(selected[ev.id] ?? ev.myItemIds);
      const res = await fetch(`/api/mess/special-events/${ev.id}/interests`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ itemIds }),
      });
      if (res.ok) {
        setSavedFor((prev) => ({ ...prev, [ev.id]: Date.now() }));
        await refresh();
      }
    } finally {
      setSaving(null);
    }
  };

  if (loading && !data) {
    return (
      <CardContent className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
      </CardContent>
    );
  }
  if (error && !data) {
    return (
      <CardContent className="text-sm text-text-secondary">
        Could not load special items.{" "}
        <button type="button" onClick={() => refresh()} className="text-action-primary underline">
          Retry
        </button>
      </CardContent>
    );
  }
  if (events.length === 0) {
    return (
      <CardContent className="py-8 text-center">
        <Sparkles className="w-7 h-7 text-text-muted mx-auto mb-2" />
        <p className="text-sm text-text-secondary">
          No special items announced yet. Your mess in-charge posts special dishes ahead of
          festive or weekend meals.
        </p>
      </CardContent>
    );
  }

  return (
    <CardContent className="space-y-4">
      {events.map((ev) => {
        const status = effectiveEventStatus(ev);
        const open = status === "OPEN";
        const frozen = status === "CLOSED" || status === "CANCELLED";
        const myItems = selected[ev.id] ?? new Set(ev.myItemIds);
        const justSaved = savedFor[ev.id] && Date.now() - savedFor[ev.id] < 4000;
        return (
          <div
            key={ev.id}
            className={
              "rounded-lg border p-3 space-y-3 " +
              (frozen ? "border-border bg-bg-base opacity-70" : "border-border bg-bg-base")
            }
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-action-primary" />
                  <h3 className="text-sm font-semibold text-text-primary">{ev.title}</h3>
                  <Badge variant={frozen ? "offline" : open ? "entry" : "leave"} dot={false}>
                    {frozen ? "Frozen" : open ? "Open" : "Upcoming"}
                  </Badge>
                </div>
                <p className="text-xs text-text-muted mt-0.5">
                  {MEAL_LABEL[ev.mealType as MealType] ?? ev.mealType} ·{" "}
                  {new Date(ev.eventDate).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                  })}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-text-primary">
                  {open
                    ? `Voting ends ${timeAgoLabel(ev.interestDeadline)}`
                    : frozen
                      ? `Closed ${timeAgoLabel(ev.interestDeadline)}`
                      : `Opens ${timeAgoLabel(ev.announcementAt)}`}
                </p>
                <p className="text-[11px] text-text-muted">
                  Serving {ev.servingStartAt ? new Date(ev.servingStartAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"} –{" "}
                  {ev.servingEndAt ? new Date(ev.servingEndAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"}
                </p>
              </div>
            </div>

            {/* Item pickers */}
            {ev.items.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {ev.items.map((item) => {
                  const isPrimary = Boolean(item.isPrimary);
                  const count = ev.counts?.[item.id] ?? 0;
                  const checked = myItems.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className={
                        "flex items-center gap-2 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors " +
                        (checked
                          ? "border-action-primary bg-action-primary/10"
                          : "border-border bg-bg-base hover:bg-bg-surface")
                      }
                    >
                      <input
                        type="checkbox"
                        className="accent-[var(--action-primary)]"
                        checked={checked}
                        disabled={frozen}
                        onChange={() => toggle(ev, item.id)}
                      />
                      <span className="text-text-primary flex-1">
                        {item.label}
                        {isPrimary && (
                          <span className="ml-1 text-[10px] text-action-primary">(primary)</span>
                        )}
                      </span>
                      <span className="text-text-muted tabular-nums" title={`${count} students interested`}>
                        {count} interested
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Footer: save / frozen notice */}
            <div className="flex items-center justify-between gap-2">
              {frozen ? (
                <p className="text-xs text-text-muted">
                  Choices are locked. The kitchen is preparing based on the final count.
                </p>
              ) : open ? (
                <>
                  <p className="text-xs text-text-muted">
                    You&apos;re picking {myItems.size} item{myItems.size === 1 ? "" : "s"}.
                  </p>
                  <Button
                    variant={justSaved ? "ghost" : "primary"}
                    size="sm"
                    disabled={saving === ev.id}
                    onClick={() => void save(ev)}
                  >
                    {saving === ev.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : justSaved ? (
                      "Saved"
                    ) : (
                      "Save choices"
                    )}
                  </Button>
                </>
              ) : (
                <p className="text-xs text-text-muted">Opens soon — you&apos;ll be able to pick then.</p>
              )}
            </div>
          </div>
        );
      })}
    </CardContent>
  );
}

// ── Section: open interest polls ("should we cook X?" yes/maybe/no) ──────
function OpenPolls() {
  const { data, loading, error, refresh } = useApiResource<{
    data: { polls: Poll[] };
  }>("/api/mess/interest-polls?status=open", { ttlMs: 5 * 60_000 });

  const [votes, setVotes] = useState<Record<string, "yes" | "maybe" | "no">>({});
  const [voting, setVoting] = useState<string | null>(null);

  const polls = data?.data?.polls ?? [];

  const cast = async (poll: Poll, vote: "yes" | "maybe" | "no") => {
    setVoting(poll.id);
    try {
      const res = await fetch(`/api/mess/interest-polls/${poll.id}/vote`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ vote }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setVotes((prev) => ({ ...prev, [poll.id]: vote }));
      } else if (res.status === 409) {
        // Poll just closed — refresh the list.
        await refresh();
      }
    } finally {
      setVoting(null);
    }
  };

  if (loading && !data) {
    return (
      <CardContent className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
      </CardContent>
    );
  }
  if (error && !data) {
    return (
      <CardContent className="text-sm text-text-secondary">
        Could not load polls.{" "}
        <button type="button" onClick={() => refresh()} className="text-action-primary underline">
          Retry
        </button>
      </CardContent>
    );
  }
  if (polls.length === 0) {
    return (
      <CardContent className="py-8 text-center">
        <p className="text-sm text-text-secondary">No open polls right now.</p>
        <p className="text-xs text-text-muted mt-1">
          When the mess proposes a special dish, you&apos;ll get a yes / maybe / no vote here.
        </p>
      </CardContent>
    );
  }

  return (
    <CardContent className="space-y-3">
      {polls.map((poll) => {
        const myVote = votes[poll.id];
        const closed = poll.status !== "open" || new Date(poll.closes_at).getTime() < Date.now();
        return (
          <div key={poll.id} className="rounded-md border border-border bg-bg-base p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-text-primary">
                  Should we cook: <span className="text-action-primary">{poll.proposed_item}</span>?
                </p>
                <p className="text-xs text-text-muted mt-0.5">
                  {MEAL_LABEL[poll.meal_type as MealType] ?? poll.meal_type} · closes{" "}
                  {timeAgoLabel(poll.closes_at)}
                </p>
              </div>
              {myVote && (
                <Badge variant="entry" dot={false}>
                  You voted {myVote}
                </Badge>
              )}
            </div>
            <div className="mt-2 flex gap-2">
              {(["yes", "maybe", "no"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={closed || voting === poll.id}
                  onClick={() => void cast(poll, v)}
                  className={
                    "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors " +
                    (myVote === v
                      ? "border-action-primary bg-action-primary/15 text-action-primary"
                      : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated") +
                    (closed ? " opacity-50 cursor-not-allowed" : "")
                  }
                >
                  {v === "yes" ? "Yes" : v === "maybe" ? "Maybe" : "No"}
                </button>
              ))}
            </div>
            {closed && (
              <p className="mt-2 text-xs text-text-muted">Poll closed — the decision is with the mess in-charge.</p>
            )}
          </div>
        );
      })}
    </CardContent>
  );
}

// ── Section: active tokens (QR + expiry + which meals) ─────────────────────
function ActiveTokens() {
  const { data, loading, error, refresh } = useApiResource<MyTokenResponse>(
    "/api/mess/my-token",
    { ttlMs: 5 * 60_000 },
  );

  const tokens = data?.data?.tokens ?? [];
  const eligibility = data?.data?.eligibility;

  if (loading && !data) {
    return (
      <CardContent className="flex justify-center py-6">
        <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
      </CardContent>
    );
  }
  if (error && !data) {
    return (
      <CardContent className="text-sm text-text-secondary">
        Could not load your tokens.{" "}
        <button type="button" onClick={() => refresh()} className="text-action-primary underline">
          Retry
        </button>
      </CardContent>
    );
  }

  if (tokens.length === 0) {
    return (
      <CardContent className="py-8 text-center space-y-2">
        <QrCode className="w-8 h-8 text-text-muted mx-auto" />
        <p className="text-sm text-text-secondary">
          {eligibility
            ? eligibility.explanation ?? "No active token right now."
            : "No active mess token. Tokens are issued for your scheduled meals and special events."}
        </p>
        <Link href="/student/mess/token" className="text-xs text-action-primary hover:underline">
          Open the token screen →
        </Link>
      </CardContent>
    );
  }

  return (
    <CardContent className="space-y-3">
      {tokens.map((t, i) => (
        <div
          key={i}
          className="rounded-lg border border-border bg-bg-base p-3 flex items-start justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-action-primary shrink-0" />
              <span className="text-sm font-medium text-text-primary truncate">
                {t.primary_item || MEAL_LABEL[t.meal_type as MealType] || "Meal"}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              {MEAL_LABEL[t.meal_type as MealType] ?? t.meal_type} ·{" "}
              {new Date(t.meal_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
              {t.sub_item_labels?.length ? ` · ${t.sub_item_labels.join(", ")}` : ""}
            </p>
            <p
              className={
                "text-[11px] mt-1 " +
                (new Date(t.expires_at).getTime() < Date.now() ? "text-action-danger" : "text-text-muted")
              }
            >
              {new Date(t.expires_at).getTime() < Date.now()
                ? "Expired"
                : `Expires ${new Date(t.expires_at).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`}
            </p>
          </div>
          <Link
            href={
              t.event_id
                ? `/student/mess/token/${encodeURIComponent(t.event_id)}`
                : "/student/mess/token"
            }
            className="shrink-0 text-xs text-action-primary hover:underline inline-flex items-center gap-0.5"
          >
            {t.event_id ? "View event menu" : "View QR"} <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
      ))}
    </CardContent>
  );
}

// ── Section: meal preference declaration (VEG/NON_VEG + will_be_present) ───
function MealPreferenceCard() {
  const { data, loading, error, refresh } = useApiResource<{
    data: {
      myPreference: {
        messDayId: string;
        primaryItem: string | null;
        willBePresent: boolean | null;
        hostelBlock: string | null;
        subItemIds: string[];
      } | null;
      menuItems: { id: string; code: string; label: string; isAvailable: boolean }[];
    };
  }>("/api/mess/preference", { ttlMs: 5 * 60_000 });

  const [primary, setPrimary] = useState<"VEG" | "NON_VEG">(
    (data?.data?.myPreference?.primaryItem as "VEG" | "NON_VEG") ?? "VEG",
  );
  const [willPresent, setWillPresent] = useState(
    data?.data?.myPreference?.willBePresent ?? true,
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.data?.myPreference) {
      setPrimary((data.data.myPreference.primaryItem as "VEG" | "NON_VEG") ?? "VEG");
      setWillPresent(data.data.myPreference.willBePresent ?? true);
    }
  }, [data]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/mess/preference", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          messDayId: data?.data?.myPreference?.messDayId ?? "md-20261204",
          primaryItem: primary,
          willBePresent: willPresent,
          subItemIds: [],
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
        await refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-medium">My meal preference</CardTitle>
        </CardHeader>
        <CardContent className="flex justify-center py-6">
          <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
        </CardContent>
      </Card>
    );
  }
  if (error && !data) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm font-medium">My meal preference</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-text-secondary">
          Could not load preference.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <UtensilsCrossed className="w-4 h-4 text-action-primary" />
          My meal preference
        </CardTitle>
        <span className="text-xs text-text-muted">VEG / NON-VEG · present or not</span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          {(["VEG", "NON_VEG"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPrimary(p)}
              className={
                "flex-1 rounded-md border px-3 py-2 text-xs font-medium transition-colors " +
                (primary === p
                  ? "border-action-primary bg-action-primary/15 text-action-primary"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated")
              }
            >
              {p === "VEG" ? "Veg" : "Non-Veg"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
          <input
            type="checkbox"
            className="accent-[var(--action-primary)]"
            checked={willPresent}
            onChange={(e) => setWillPresent(e.target.checked)}
          />
          I will be present for this meal
        </label>
        <Button
          variant={saved ? "ghost" : "primary"}
          size="sm"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : saved ? (
            "Saved ✓"
          ) : (
            "Save preference"
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

// ── Section: post-meal rating composer ───────────────────────────────────────
function MealRatingCard() {
  const [mealType, setMealType] = useState<MealType>("LUNCH");
  const [satisfaction, setSatisfaction] = useState<Satisfaction>("GOOD");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const submit = async () => {
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/mess/reviews", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewDate: new Date().toISOString().slice(0, 10),
          mealType,
          satisfaction,
          comment: comment.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body?.success) {
        setResult({ ok: true, message: "Review submitted. Thank you!" });
        setComment("");
      } else {
        setResult({
          ok: false,
          message: body?.error?.message ?? body?.error ?? "Could not submit review.",
        });
      }
    } catch {
      setResult({ ok: false, message: "Network error. Try again." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Clock className="w-4 h-4 text-action-primary" />
          Rate today&apos;s meal
        </CardTitle>
        <span className="text-xs text-text-muted">1–5 satisfaction + comment</span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-1.5">
          {MEAL_TYPES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMealType(m)}
              className={
                "flex-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors " +
                (mealType === m
                  ? "border-action-primary bg-action-primary/15 text-action-primary"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated")
              }
            >
              {MEAL_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {SATISFACTION_LEVELS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setSatisfaction(s.value)}
              className={
                "rounded-md border px-1 py-2 text-center text-xs transition-colors " +
                (satisfaction === s.value ? s.tone : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated")
              }
              title={s.label}
            >
              <span className="block text-base">{s.emoji}</span>
              <span className="block text-[9px]">{s.label}</span>
            </button>
          ))}
        </div>
        <label htmlFor="mess-comment" className="block text-xs font-medium text-text-secondary">
          Additional comment (optional)
        </label>
        <textarea
          id="mess-comment"
          className="w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-action-primary resize-none"
          rows={2}
          maxLength={280}
          placeholder="Areas to improve (optional, max 280 chars)…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-text-muted">{comment.length}/280</span>
          <Button
            variant={result?.ok ? "ghost" : "primary"}
            size="sm"
            disabled={submitting}
            onClick={() => void submit()}
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : result?.ok ? (
              "Submitted ✓"
            ) : (
              "Submit review"
            )}
          </Button>
        </div>
        {result && !result.ok && (
          <p className="text-xs text-action-danger">{result.message}</p>
        )}
        {result?.ok && (
          <p className="text-xs text-action-success">{result.message}</p>
        )}
      </CardContent>
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────
export default function StudentMessSpecialPage() {
  return (
    <SuspenseFallback>
      <div className="px-4 py-6 md:px-6 space-y-6 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Mess — menu, specials &amp; tokens</h1>
            <p className="text-xs text-text-muted mt-0.5">
              Today&apos;s meals, the special dishes you&apos;re helping pick, open votes, and your
              active tokens.
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/student/mess/token"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary hover:bg-bg-elevated"
            >
              <QrCode className="w-3.5 h-3.5" /> Token QR
            </Link>
            <Link
              href="/student/mess/reviews"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary hover:bg-bg-elevated"
            >
              Rate meals
            </Link>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-action-primary" />
                Today&apos;s menu
              </CardTitle>
            </CardHeader>
            <TodayMenu />
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <QrCode className="w-4 h-4 text-action-primary" />
                Your active tokens
              </CardTitle>
              <span className="text-xs text-text-muted">Dynamic QR · expires per meal</span>
            </CardHeader>
            <ActiveTokens />
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-action-primary" />
                Special items — pick before the deadline
              </CardTitle>
              <span className="text-xs text-text-muted">Frozen when the poll closes</span>
            </CardHeader>
            <SpecialItems />
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Clock className="w-4 h-4 text-action-primary" />
                Open votes — should we cook it?
              </CardTitle>
            </CardHeader>
            <OpenPolls />
          </Card>

          <MealPreferenceCard />
          <MealRatingCard />
        </div>
        <DrillDownNav
          links={[
            { href: "/student/mess", label: "Mess overview", desc: "Menu and tokens" },
            { href: "/student/mess/token", label: "Meal token", desc: "Today's QR" },
            { href: "/student/mess/reviews", label: "Reviews", desc: "Rate meals" },
            { href: "/student/mess-bill", label: "Mess bill", desc: "Monthly charges" },
          ]}
        />
      </div>
    </SuspenseFallback>
  );
}

function SuspenseFallback({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}
