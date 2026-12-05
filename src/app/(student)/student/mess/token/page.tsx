"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import Link from "next/link";
import { UtensilsCrossed, Info, BookOpen } from "lucide-react";

interface Token {
  token_code?: string | null;
  meal_date: string;
  meal_type: string;
  primary_item: string;
  sub_item_labels: string[];
  expires_at: string;
  kind: string;
  event_id?: string | null;
  event_title?: string | null;
}
interface MyTokenResp {
  data: {
    mealTokens: Token[];
    eventTokens: Token[];
    tokens: Token[];
    eligibility: { reason: string; explanation: string | null } | null;
  };
}

const REASON_LABEL: Record<string, string> = {
  HOSTELLER_ON_LEAVE: "On approved leave",
  HOSTELLER_OPTED_OUT: "You opted out of this meal",
  DAY_SCHOLAR: "Day scholars do not receive mess tokens",
  NO_PREFERENCE: "No preference recorded for this meal",
  SUSPENDED: "Account is not active",
  GRADUATED: "No longer a student",
};

function StudentMessTokenInner() {
  const { data, error, loading, refresh } = useApiResource<MyTokenResp>("/api/mess/my-token", {
    ttlMs: 300_000,
  });
  // Today's menu is a separate record node: what's actually being served.
  // The token page is where a hosteller decides whether to eat, so the menu
  // belongs here — and each item links out to the bill / reviews records.
  const menu = useApiResource<{ data: { mealDate: string; items: Array<{ id: string; code: string; label: string; isAvailable: boolean }> } }>(
    "/api/mess/menu",
    { ttlMs: 300_000 },
  );
  const menuItems = menu.data?.data?.items ?? [];
  const mealTokens = data?.data?.mealTokens ?? [];
  const eventTokens = data?.data?.eventTokens ?? [];
  const eligibility = data?.data?.eligibility;
  const hasToken = mealTokens.length > 0 || eventTokens.length > 0;

  // Bar status is data-driven (AC-001/002/003). Only statusPill /
  // statusSummary / severity are reactive; roleLabel, purpose, why, and the
  // action links stay literal (AC-006).
  const barSeverity = loading ? "info" : hasToken ? "ok" : "info";
  const totalTokens = mealTokens.length + eventTokens.length;
  const barPill = loading
    ? "Loading…"
    : hasToken
      ? `${totalTokens} active token${totalTokens === 1 ? "" : "s"}`
      : "No active token";
  const barSummary = loading
    ? "Loading your dining token…"
    : hasToken
      ? "Your active meal token is ready. Present the numeric code or QR at the dining service line."
      : eligibility
        ? `${REASON_LABEL[eligibility.reason] ?? "No token for this meal"}`
        : "No active meal token issued for today. Review eligibility status or opt-outs.";

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <WidgetBoundary name="StudentMessToken" title="Mess Meal Token" capability="mess.view">
          <PageLoading />
        </WidgetBoundary>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="flex items-center gap-2">
        <UtensilsCrossed className="size-5 text-action-primary" />
        <h1 className="text-lg font-semibold">Mess Meal Token</h1>
      </div>

      <ContextSituationBar
        roleLabel="Student"
        purpose="Present daily QR meal token and redemption code at dining hall counters"
        contextLabel="Daily Dining Token"
        severity={barSeverity}
        statusPill={barPill}
        statusSummary={barSummary}
        why="Tokens verify your meal plan allocation for each dining window. Present the token at the scanner counter before meal cutoff times."
        primaryAction={{ label: "Rate Meals", href: "/student/mess/reviews" }}
        secondaryAction={{ label: "Mess Bill", href: "/student/mess-bill" }}
      />

      <WidgetBoundary name="StudentMessToken" title="Mess Meal Token" capability="mess.view">
        {error ? (
          <div className="surface-card bg-bg-surface p-4 text-sm text-text-muted">
            Token unavailable{error ? `: ${String(error)}` : ""}.
            <button type="button" onClick={() => refresh?.()} className="ml-2 text-action-primary underline">retry</button>
          </div>
        ) : mealTokens.length === 0 ? (
          <div className="surface-card bg-bg-surface p-4 space-y-2">
            {eligibility ? (
              <>
                <div className="flex items-center gap-1.5 text-sm font-medium text-text-primary">
                  <Info className="h-4 w-4 text-action-primary" />
                  {REASON_LABEL[eligibility.reason] ?? "No token for this meal"}
                </div>
                <p className="text-xs text-text-muted">{eligibility.explanation}</p>
              </>
            ) : (
              <p className="text-sm text-text-muted">
                No mess token issued for you today. If you expected one, check your meal
                selection or contact the mess in-charge.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {mealTokens.map((t, i) => (
              <div key={t.token_code ?? i} className="surface-card bg-bg-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-text-primary">
                    {t.meal_type} · {new Date(t.meal_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                  </span>
                  <span className="text-xs text-text-muted">{t.primary_item}</span>
                </div>
                {t.token_code ? (
                  <div className="font-mono text-lg tracking-widest text-action-primary">{t.token_code}</div>
                ) : (
                  <div className="text-xs text-text-muted">No code issued yet.</div>
                )}
                {t.sub_item_labels && t.sub_item_labels.length > 0 && (
                  <div className="text-xs text-text-muted">{t.sub_item_labels.join(" · ")}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </WidgetBoundary>

      {/* Event tokens: deep-link to the per-event menu node so the student can
          see the special meal's menu before the serving window. */}
      {eventTokens.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Special meal tokens
          </p>
          {eventTokens.map((t, i) => {
            const hasEventId = !!t.event_id;
            return (
              <div key={t.event_id ?? i} className="surface-card bg-bg-surface p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-text-primary">
                    {t.event_title ?? "Special event"}
                  </span>
                  <span className="text-xs text-text-muted">{t.meal_type}</span>
                </div>
                <p className="text-xs text-text-muted">
                  {t.primary_item} · {new Date(t.meal_date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                </p>
                {t.token_code ? (
                  <div className="font-mono text-lg tracking-widest text-action-primary">{t.token_code}</div>
                ) : (
                  <div className="text-xs text-text-muted">Code issued when the event window opens.</div>
                )}
                {hasEventId && (
                  <Link
                    href={`/student/mess/token/${encodeURIComponent(t.event_id!)}`}
                    className="inline-flex items-center gap-1 text-xs text-action-primary hover:underline"
                  >
                    View event menu →
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Today's menu: what's actually being served, as a record node. Each
          item links out to the bill (if it's a billed meal) or to the
          reviews composer so the student can rate it. */}
      {menuItems.length > 0 && (
        <div className="surface-card bg-bg-surface p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
            <BookOpen className="h-3.5 w-3.5" /> Today&apos;s menu
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary">{item.label}</p>
                  <p className="text-xs text-text-muted">
                    {item.code} · {item.isAvailable ? "Available" : "Unavailable"}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs shrink-0">
                  <Link href="/student/mess-bill" className="text-text-secondary hover:text-action-primary hover:underline">
                    Bill
                  </Link>
                  <Link href="/student/mess/reviews" className="text-text-secondary hover:text-action-primary hover:underline">
                    Rate
                  </Link>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-text-muted">
            Menu is set per mess day. Unavailable items are still shown so you can see the full
            list — only <span className="text-text-primary">Available</span> items are being served today.
          </p>
        </div>
      )}
    </div>
  );
}

export default function StudentMessTokenPage() {
  return <StudentMessTokenInner />;
}
